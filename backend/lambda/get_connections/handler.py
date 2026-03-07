import json
import os
import logging
import boto3
from boto3.dynamodb.conditions import Key

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource('dynamodb')
CONNECTIONS_TABLE = os.environ.get('CONNECTIONS_TABLE')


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
    """Extract user ID from Cognito authorizer"""
    try:
        claims = event['requestContext']['authorizer']['claims']
        return claims.get('sub', claims.get('cognito:username', 'unknown'))
    except (KeyError, TypeError):
        return 'unknown'


def lambda_handler(event, context):
    """Get all database connections for the authenticated user"""
    try:
        user_id = get_user_id(event)

        table = dynamodb.Table(CONNECTIONS_TABLE)
        response = table.query(
            KeyConditionExpression=Key('user_id').eq(user_id)
        )

        connections = response.get('Items', [])

        # Remove encrypted passwords from response
        safe_connections = []
        for conn in connections:
            safe_conn = {k: v for k, v in conn.items() if k != 'encrypted_password'}
            # Convert Decimal types to int/float for JSON serialization
            for key, value in safe_conn.items():
                if hasattr(value, 'as_integer_ratio'):
                    safe_conn[key] = int(value)
            safe_connections.append(safe_conn)

        logger.info(f"Retrieved {len(safe_connections)} connections for user: {user_id}")

        return build_response(200, {
            'success': True,
            'connections': safe_connections,
            'count': len(safe_connections)
        })

    except Exception as e:
        logger.error(f"Error getting connections: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })
