import json
import os
import uuid
import logging
import boto3
import base64
from datetime import datetime

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource('dynamodb')
kms_client = boto3.client('kms')

CONNECTIONS_TABLE = os.environ.get('CONNECTIONS_TABLE')
KMS_KEY_ID = os.environ.get('KMS_KEY_ID')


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


def encrypt_password(password):
    """Encrypt password using KMS"""
    response = kms_client.encrypt(
        KeyId=KMS_KEY_ID,
        Plaintext=password.encode('utf-8')
    )
    return base64.b64encode(response['CiphertextBlob']).decode('utf-8')


def get_user_id(event):
    """Extract user ID from Cognito authorizer"""
    try:
        claims = event['requestContext']['authorizer']['claims']
        return claims.get('sub', claims.get('cognito:username', 'unknown'))
    except (KeyError, TypeError):
        return 'unknown'


def lambda_handler(event, context):
    """Save database connection metadata to DynamoDB"""
    try:
        body = json.loads(event.get('body', '{}'))
        user_id = get_user_id(event)

        required_fields = ['connection_name', 'database_type', 'host', 'port',
                           'database_name', 'username', 'password']

        for field in required_fields:
            if not body.get(field):
                return build_response(400, {
                    'success': False,
                    'message': f'Missing required field: {field}'
                })

        connection_id = str(uuid.uuid4())

        # Encrypt the password
        encrypted_password = encrypt_password(body['password'])

        # Store connection in DynamoDB
        table = dynamodb.Table(CONNECTIONS_TABLE)
        item = {
            'user_id': user_id,
            'connection_id': connection_id,
            'connection_name': body['connection_name'],
            'database_type': body['database_type'].lower(),
            'host': body['host'],
            'port': int(body['port']),
            'database_name': body['database_name'],
            'username': body['username'],
            'encrypted_password': encrypted_password,
            'ssl_enabled': body.get('ssl_enabled', False),
            'created_at': datetime.utcnow().isoformat(),
            'updated_at': datetime.utcnow().isoformat()
        }

        table.put_item(Item=item)

        logger.info(f"Connection saved: {connection_id} for user: {user_id}")

        # Return without the encrypted password
        response_item = {k: v for k, v in item.items() if k != 'encrypted_password'}

        return build_response(201, {
            'success': True,
            'message': 'Connection saved successfully',
            'connection': response_item
        })

    except Exception as e:
        logger.error(f"Error saving connection: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })
