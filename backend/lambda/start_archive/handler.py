import json
import os
import uuid
import logging
import boto3
from datetime import datetime, timedelta

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource('dynamodb')
sfn_client = boto3.client('stepfunctions')
sns_client = boto3.client('sns')

ARCHIVE_LOGS_TABLE = os.environ.get('ARCHIVE_LOGS_TABLE')
CONNECTIONS_TABLE = os.environ.get('CONNECTIONS_TABLE')
STATE_MACHINE_ARN = os.environ.get('STATE_MACHINE_ARN')
SNS_TOPIC_ARN = os.environ.get('SNS_TOPIC_ARN')
DATA_LAKE_BUCKET = os.environ.get('DATA_LAKE_BUCKET')
ATHENA_DATABASE = os.environ.get('ATHENA_DATABASE')


def build_response(status_code, body):
    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
        },
        'body': json.dumps(body)
    }


def get_user_id(event):
    try:
        claims = event['requestContext']['authorizer']['claims']
        return claims.get('sub', claims.get('cognito:username', 'unknown'))
    except (KeyError, TypeError):
        return 'unknown'


def get_user_email(event):
    try:
        claims = event['requestContext']['authorizer']['claims']
        return claims.get('email', 'unknown')
    except (KeyError, TypeError):
        return 'unknown'


def lambda_handler(event, context):
    """Start an archival workflow for selected tables"""
    try:
        body = json.loads(event.get('body', '{}'))
        user_id = get_user_id(event)
        user_email = get_user_email(event)

        connection_id = body.get('connection_id')
        table_names = body.get('table_names', [])
        retention_days = body.get('retention_days', 365)
        retention_date = body.get('retention_date')
        archive_reason = body.get('archive_reason', '')
        legal_hold = body.get('legal_hold', False)

        if not connection_id or not table_names:
            return build_response(400, {
                'success': False,
                'message': 'Missing connection_id or table_names'
            })

        # Get connection details to include in job metadata
        conn_table = dynamodb.Table(CONNECTIONS_TABLE)
        conn_response = conn_table.get_item(
            Key={'user_id': user_id, 'connection_id': connection_id}
        )
        connection = conn_response.get('Item')
        if not connection:
            return build_response(404, {
                'success': False,
                'message': 'Connection not found'
            })

        # Calculate retention date
        if not retention_date:
            retention_date = (datetime.utcnow() + timedelta(days=int(retention_days))).isoformat()

        job_id = str(uuid.uuid4())
        table_names_str = ','.join(table_names) if isinstance(table_names, list) else table_names
        now = datetime.utcnow().isoformat()

        # Create job log entry
        logs_table = dynamodb.Table(ARCHIVE_LOGS_TABLE)
        log_item = {
            'job_id': job_id,
            'user_id': user_id,
            'user_email': user_email,
            'connection_id': connection_id,
            'database_type': connection['database_type'],
            'database_name': connection['database_name'],
            'table_names': table_names_str,
            'row_count': 0,
            'column_count': 0,
            'archive_status': 'SUBMITTED',
            'validation_status': 'PENDING',
            'start_time': now,
            'end_time': '',
            'retention_date': retention_date,
            'retention_days': int(retention_days),
            'archive_reason': archive_reason,
            'legal_hold': legal_hold,
            's3_location': f's3://{DATA_LAKE_BUCKET}/{connection["database_name"]}/{job_id}/',
            'athena_table': '',
            'error_message': '',
            'created_at': now
        }

        logs_table.put_item(Item=log_item)

        # Start Step Functions execution
        sfn_input = {
            'job_id': job_id,
            'user_id': user_id,
            'user_email': user_email,
            'connection_id': connection_id,
            'database_type': connection['database_type'],
            'database_name': connection['database_name'],
            'table_names': table_names_str,
            'retention_date': retention_date,
            'legal_hold': legal_hold,
            'archive_reason': archive_reason
        }

        execution = sfn_client.start_execution(
            stateMachineArn=STATE_MACHINE_ARN,
            name=f"archive-{job_id}",
            input=json.dumps(sfn_input)
        )

        logger.info(f"Started archival workflow: job_id={job_id}, execution_arn={execution['executionArn']}")

        return build_response(200, {
            'success': True,
            'message': 'Archival job started successfully',
            'job_id': job_id,
            'execution_arn': execution['executionArn'],
            'status': 'SUBMITTED'
        })

    except Exception as e:
        logger.error(f"Error starting archive: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })
