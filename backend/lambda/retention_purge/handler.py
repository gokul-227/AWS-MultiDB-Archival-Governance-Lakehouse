import json
import os
import logging
import boto3
from datetime import datetime
from decimal import Decimal

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource('dynamodb')
s3_client = boto3.client('s3')
athena_client = boto3.client('athena')
glue_client = boto3.client('glue')
sns_client = boto3.client('sns')

ARCHIVE_LOGS_TABLE = os.environ.get('ARCHIVE_LOGS_TABLE')
DATA_LAKE_BUCKET = os.environ.get('DATA_LAKE_BUCKET')
ATHENA_DATABASE = os.environ.get('ATHENA_DATABASE')
SNS_TOPIC_ARN = os.environ.get('SNS_TOPIC_ARN')
ATHENA_WORKGROUP = os.environ.get('ATHENA_WORKGROUP')


def lambda_handler(event, context):
    """Daily retention purge - deletes expired archived data"""
    try:
        table = dynamodb.Table(ARCHIVE_LOGS_TABLE)
        now = datetime.utcnow().isoformat()

        # Scan for completed jobs past retention date
        response = table.scan(
            FilterExpression='archive_status = :status AND retention_date < :now AND legal_hold = :hold',
            ExpressionAttributeValues={
                ':status': 'SUCCEEDED',
                ':now': now,
                ':hold': False
            }
        )

        expired_jobs = response.get('Items', [])
        purged_count = 0
        failed_count = 0

        logger.info(f"Found {len(expired_jobs)} expired jobs to purge")

        for job in expired_jobs:
            try:
                job_id = job['job_id']
                s3_location = job.get('s3_location', '')

                # 1. Delete S3 data
                if s3_location.startswith('s3://'):
                    bucket, prefix = parse_s3_path(s3_location)
                    delete_s3_prefix(bucket, prefix)
                    logger.info(f"Deleted S3 data for job {job_id}")

                # 2. Drop Athena/Glue table if exists
                athena_table = job.get('athena_table', '')
                if athena_table:
                    try:
                        glue_client.delete_table(
                            DatabaseName=ATHENA_DATABASE,
                            Name=athena_table
                        )
                        logger.info(f"Dropped Athena table {athena_table}")
                    except glue_client.exceptions.EntityNotFoundException:
                        pass

                # 3. Update job status
                table.update_item(
                    Key={'job_id': job_id},
                    UpdateExpression='SET archive_status = :status, end_time = :time',
                    ExpressionAttributeValues={
                        ':status': 'PURGED',
                        ':time': now
                    }
                )

                purged_count += 1
                logger.info(f"Purged job {job_id}")

            except Exception as e:
                failed_count += 1
                logger.error(f"Failed to purge job {job.get('job_id')}: {str(e)}")

        # Send notification summary
        if purged_count > 0 or failed_count > 0:
            try:
                sns_client.publish(
                    TopicArn=SNS_TOPIC_ARN,
                    Subject='ArchiveLake - Retention Purge Complete',
                    Message=f'Retention purge completed.\n\n'
                            f'Purged: {purged_count}\n'
                            f'Failed: {failed_count}\n'
                            f'Time: {now}'
                )
            except Exception:
                pass

        return {
            'statusCode': 200,
            'body': json.dumps({
                'purged': purged_count,
                'failed': failed_count,
                'total_expired': len(expired_jobs)
            })
        }

    except Exception as e:
        logger.error(f"Retention purge error: {str(e)}")
        raise


def parse_s3_path(s3_path):
    """Parse s3://bucket/prefix into components"""
    path = s3_path.replace('s3://', '')
    parts = path.split('/', 1)
    bucket = parts[0]
    prefix = parts[1] if len(parts) > 1 else ''
    return bucket, prefix


def delete_s3_prefix(bucket, prefix):
    """Delete all objects under an S3 prefix"""
    paginator = s3_client.get_paginator('list_objects_v2')
    pages = paginator.paginate(Bucket=bucket, Prefix=prefix)

    for page in pages:
        objects = page.get('Contents', [])
        if objects:
            delete_keys = [{'Key': obj['Key']} for obj in objects]
            s3_client.delete_objects(
                Bucket=bucket,
                Delete={'Objects': delete_keys}
            )
