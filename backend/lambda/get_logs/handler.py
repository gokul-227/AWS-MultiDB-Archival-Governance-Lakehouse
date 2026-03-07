import json
import os
import logging
import boto3
from decimal import Decimal

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource('dynamodb')
ARCHIVE_LOGS_TABLE = os.environ.get('ARCHIVE_LOGS_TABLE')


def build_response(status_code, body):
    return {
        'statusCode': status_code,
        'headers': {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
        },
        'body': json.dumps(body, default=decimal_default)
    }


def decimal_default(obj):
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    raise TypeError


def get_user_id(event):
    try:
        claims = event['requestContext']['authorizer']['claims']
        return claims.get('sub', claims.get('cognito:username', 'unknown'))
    except (KeyError, TypeError):
        return 'unknown'


def lambda_handler(event, context):
    """Get archive job logs with optional status filter"""
    try:
        user_id = get_user_id(event)
        params = event.get('queryStringParameters') or {}
        status_filter = params.get('status')
        limit = int(params.get('limit', 50))

        table = dynamodb.Table(ARCHIVE_LOGS_TABLE)

        if status_filter:
            # Query by status using GSI
            response = table.query(
                IndexName='status-index',
                KeyConditionExpression=boto3.dynamodb.conditions.Key('archive_status').eq(status_filter),
                Limit=limit,
                ScanIndexForward=False
            )
        else:
            # Query by user using GSI
            response = table.query(
                IndexName='user-index',
                KeyConditionExpression=boto3.dynamodb.conditions.Key('user_id').eq(user_id),
                Limit=limit,
                ScanIndexForward=False
            )

        logs = response.get('Items', [])

        logger.info(f"Retrieved {len(logs)} logs for user: {user_id}, filter: {status_filter}")

        return build_response(200, {
            'success': True,
            'logs': logs,
            'count': len(logs)
        })

    except Exception as e:
        logger.error(f"Error getting logs: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })
