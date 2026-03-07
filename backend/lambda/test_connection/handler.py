import json
import os
import logging

logger = logging.getLogger()
logger.setLevel(logging.INFO)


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


def lambda_handler(event, context):
    """Test database connection"""
    try:
        body = json.loads(event.get('body', '{}'))

        database_type = body.get('database_type', '').lower()
        host = body.get('host')
        port = int(body.get('port', 0))
        database_name = body.get('database_name')
        username = body.get('username')
        password = body.get('password')
        ssl_enabled = body.get('ssl_enabled', False)

        if not all([database_type, host, port, database_name, username, password]):
            return build_response(400, {
                'success': False,
                'message': 'Missing required connection parameters'
            })

        # Test connection based on database type
        connection_result = test_db_connection(
            database_type, host, port, database_name, username, password, ssl_enabled
        )

        if connection_result['success']:
            return build_response(200, {
                'success': True,
                'message': f'Successfully connected to {database_type} database: {database_name}',
                'details': connection_result.get('details', {})
            })
        else:
            return build_response(400, {
                'success': False,
                'message': connection_result.get('message', 'Connection failed')
            })

    except Exception as e:
        logger.error(f"Error testing connection: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })


def test_db_connection(db_type, host, port, database, username, password, ssl_enabled):
    """Attempt to connect to the database and return result"""
    try:
        if db_type == 'mysql':
            import pymysql
            ssl_config = {'ssl': {'ssl_disabled': False}} if ssl_enabled else {}
            conn = pymysql.connect(
                host=host, port=port, user=username,
                password=password, database=database,
                connect_timeout=10, **ssl_config
            )
            cursor = conn.cursor()
            cursor.execute("SELECT VERSION()")
            version = cursor.fetchone()[0]
            conn.close()
            return {'success': True, 'details': {'version': version}}

        elif db_type == 'postgresql':
            import psycopg2
            ssl_mode = 'require' if ssl_enabled else 'prefer'
            conn = psycopg2.connect(
                host=host, port=port, user=username,
                password=password, dbname=database,
                connect_timeout=10, sslmode=ssl_mode
            )
            cursor = conn.cursor()
            cursor.execute("SELECT version()")
            version = cursor.fetchone()[0]
            conn.close()
            return {'success': True, 'details': {'version': version}}

        elif db_type == 'sqlserver':
            import pymssql
            conn = pymssql.connect(
                server=host, port=port, user=username,
                password=password, database=database,
                login_timeout=10
            )
            cursor = conn.cursor()
            cursor.execute("SELECT @@VERSION")
            version = cursor.fetchone()[0]
            conn.close()
            return {'success': True, 'details': {'version': version}}

        elif db_type == 'oracle':
            import cx_Oracle
            dsn = cx_Oracle.makedsn(host, port, service_name=database)
            conn = cx_Oracle.connect(username, password, dsn)
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM v$version WHERE ROWNUM = 1")
            version = cursor.fetchone()[0]
            conn.close()
            return {'success': True, 'details': {'version': version}}

        elif db_type == 'mongodb':
            from pymongo import MongoClient
            uri = f"mongodb://{username}:{password}@{host}:{port}/{database}"
            if ssl_enabled:
                uri += "?ssl=true"
            client = MongoClient(uri, serverSelectionTimeoutMS=10000)
            info = client.server_info()
            client.close()
            return {'success': True, 'details': {'version': info.get('version', 'unknown')}}

        else:
            return {'success': False, 'message': f'Unsupported database type: {db_type}'}

    except Exception as e:
        logger.error(f"Connection test failed: {str(e)}")
        return {'success': False, 'message': str(e)}
