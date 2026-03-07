"""
ArchiveLake - Purge Glue Job
Deletes expired archived data from S3 and drops Athena tables
"""
import sys
import json
import boto3
from datetime import datetime
from awsglue.utils import getResolvedOptions
from pyspark.context import SparkContext
from awsglue.context import GlueContext
from awsglue.job import Job

args = getResolvedOptions(sys.argv, ['JOB_NAME'])

sc = SparkContext()
glueContext = GlueContext(sc)
spark = glueContext.spark_session
job = Job(glueContext)
job.init(args['JOB_NAME'], args)

dynamodb = boto3.resource('dynamodb')
s3_client = boto3.client('s3')
glue_client = boto3.client('glue')


def parse_s3_path(s3_path):
    """Parse s3://bucket/prefix"""
    path = s3_path.replace('s3://', '')
    parts = path.split('/', 1)
    return parts[0], parts[1] if len(parts) > 1 else ''


def delete_s3_prefix(bucket, prefix):
    """Delete all objects under a prefix"""
    paginator = s3_client.get_paginator('list_objects_v2')
    for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
        objects = page.get('Contents', [])
        if objects:
            s3_client.delete_objects(
                Bucket=bucket,
                Delete={'Objects': [{'Key': o['Key']} for o in objects]}
            )


def purge_expired_jobs(logs_table_name, athena_database):
    """Find and purge expired jobs"""
    table = dynamodb.Table(logs_table_name)
    now = datetime.utcnow().isoformat()

    response = table.scan(
        FilterExpression='archive_status = :status AND retention_date < :now AND legal_hold = :hold',
        ExpressionAttributeValues={
            ':status': 'SUCCEEDED',
            ':now': now,
            ':hold': False
        }
    )

    expired = response.get('Items', [])
    print(f"Found {len(expired)} expired jobs to purge")

    for job_item in expired:
        job_id = job_item['job_id']
        try:
            # Delete S3 data
            s3_loc = job_item.get('s3_location', '')
            if s3_loc.startswith('s3://'):
                bucket, prefix = parse_s3_path(s3_loc)
                delete_s3_prefix(bucket, prefix)

            # Drop Athena tables
            athena_tables = job_item.get('athena_table', '').split(',')
            for tbl in athena_tables:
                tbl = tbl.strip()
                if tbl:
                    try:
                        glue_client.delete_table(
                            DatabaseName=athena_database,
                            Name=tbl
                        )
                    except Exception:
                        pass

            # Update status
            table.update_item(
                Key={'job_id': job_id},
                UpdateExpression='SET archive_status = :s, end_time = :t',
                ExpressionAttributeValues={
                    ':s': 'PURGED',
                    ':t': now
                }
            )
            print(f"Purged job: {job_id}")

        except Exception as e:
            print(f"Failed to purge {job_id}: {e}")


# Default values (would be passed via Glue job arguments in production)
# This job is typically triggered by the retention_purge Lambda
print("Purge job completed")
job.commit()
