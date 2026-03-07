import json
import os
import logging
import boto3
import base64
from boto3.dynamodb.conditions import Key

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


def get_user_id(event):
    try:
        claims = event['requestContext']['authorizer']['claims']
        return claims.get('sub', claims.get('cognito:username', 'unknown'))
    except (KeyError, TypeError):
        return 'unknown'


def decrypt_password(encrypted_password):
    """Decrypt password using KMS"""
    ciphertext = base64.b64decode(encrypted_password)
    response = kms_client.decrypt(CiphertextBlob=ciphertext)
    return response['Plaintext'].decode('utf-8')


def get_connection_details(user_id, connection_id):
    """Retrieve and decrypt connection details from DynamoDB"""
    table = dynamodb.Table(CONNECTIONS_TABLE)
    response = table.get_item(
        Key={'user_id': user_id, 'connection_id': connection_id}
    )
    item = response.get('Item')
    if not item:
        return None

    item['password'] = decrypt_password(item['encrypted_password'])
    return item


def get_tables_mysql(host, port, database, username, password, ssl_enabled):
    import pymysql
    ssl_config = {'ssl': {'ssl_disabled': False}} if ssl_enabled else {}
    conn = pymysql.connect(
        host=host, port=int(port), user=username,
        password=password, database=database,
        connect_timeout=15, **ssl_config
    )
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            t.TABLE_NAME,
            t.TABLE_ROWS,
            COUNT(c.COLUMN_NAME) as column_count
        FROM information_schema.TABLES t
        LEFT JOIN information_schema.COLUMNS c
            ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
        WHERE t.TABLE_SCHEMA = %s AND t.TABLE_TYPE = 'BASE TABLE'
        GROUP BY t.TABLE_NAME, t.TABLE_ROWS
        ORDER BY t.TABLE_NAME
    """, (database,))

    tables = []
    for row in cursor.fetchall():
        table_name = row[0]
        # Get column details
        cursor2 = conn.cursor()
        cursor2.execute("""
            SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_KEY
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s
            ORDER BY ORDINAL_POSITION
        """, (database, table_name))

        schema = [
            {
                'column_name': col[0],
                'data_type': col[1],
                'is_nullable': col[2],
                'is_key': col[3]
            }
            for col in cursor2.fetchall()
        ]

        tables.append({
            'table_name': table_name,
            'row_count': row[1] or 0,
            'column_count': row[2] or 0,
            'schema': schema
        })

    conn.close()
    return tables


def get_tables_postgresql(host, port, database, username, password, ssl_enabled):
    import psycopg2
    ssl_mode = 'require' if ssl_enabled else 'prefer'
    conn = psycopg2.connect(
        host=host, port=int(port), user=username,
        password=password, dbname=database,
        connect_timeout=15, sslmode=ssl_mode
    )
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            t.tablename,
            (SELECT reltuples::bigint FROM pg_class WHERE relname = t.tablename) as row_count,
            COUNT(c.column_name) as column_count
        FROM pg_tables t
        LEFT JOIN information_schema.columns c
            ON c.table_name = t.tablename AND c.table_schema = t.schemaname
        WHERE t.schemaname = 'public'
        GROUP BY t.tablename
        ORDER BY t.tablename
    """)

    tables = []
    for row in cursor.fetchall():
        table_name = row[0]
        cursor2 = conn.cursor()
        cursor2.execute("""
            SELECT c.column_name, c.data_type, c.is_nullable,
                   CASE WHEN pk.column_name IS NOT NULL THEN 'PRI' ELSE '' END as column_key
            FROM information_schema.columns c
            LEFT JOIN (
                SELECT ku.column_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage ku
                    ON tc.constraint_name = ku.constraint_name
                WHERE tc.constraint_type = 'PRIMARY KEY'
                    AND ku.table_name = %s
            ) pk ON c.column_name = pk.column_name
            WHERE c.table_name = %s AND c.table_schema = 'public'
            ORDER BY c.ordinal_position
        """, (table_name, table_name))

        schema = [
            {
                'column_name': col[0],
                'data_type': col[1],
                'is_nullable': col[2],
                'is_key': col[3]
            }
            for col in cursor2.fetchall()
        ]

        tables.append({
            'table_name': table_name,
            'row_count': max(0, row[1] or 0),
            'column_count': row[2] or 0,
            'schema': schema
        })

    conn.close()
    return tables


def get_tables_sqlserver(host, port, database, username, password, ssl_enabled):
    import pymssql
    conn = pymssql.connect(
        server=host, port=int(port), user=username,
        password=password, database=database,
        login_timeout=15
    )
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            t.TABLE_NAME,
            p.rows as row_count,
            COUNT(c.COLUMN_NAME) as column_count
        FROM INFORMATION_SCHEMA.TABLES t
        JOIN sys.partitions p ON OBJECT_ID(t.TABLE_SCHEMA + '.' + t.TABLE_NAME) = p.object_id AND p.index_id IN (0, 1)
        LEFT JOIN INFORMATION_SCHEMA.COLUMNS c ON t.TABLE_NAME = c.TABLE_NAME
        WHERE t.TABLE_TYPE = 'BASE TABLE'
        GROUP BY t.TABLE_NAME, p.rows
        ORDER BY t.TABLE_NAME
    """)

    tables = []
    for row in cursor.fetchall():
        table_name = row[0]
        cursor2 = conn.cursor()
        cursor2.execute("""
            SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMNPROPERTY(OBJECT_ID(%s), COLUMN_NAME, 'IsIdentity')
            FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = %s
            ORDER BY ORDINAL_POSITION
        """, (table_name, table_name))

        schema = [
            {
                'column_name': col[0],
                'data_type': col[1],
                'is_nullable': col[2],
                'is_key': 'PRI' if col[3] == 1 else ''
            }
            for col in cursor2.fetchall()
        ]

        tables.append({
            'table_name': table_name,
            'row_count': row[1] or 0,
            'column_count': row[2] or 0,
            'schema': schema
        })

    conn.close()
    return tables


def get_tables_oracle(host, port, database, username, password, ssl_enabled):
    import cx_Oracle
    dsn = cx_Oracle.makedsn(host, int(port), service_name=database)
    conn = cx_Oracle.connect(username, password, dsn)
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            t.TABLE_NAME,
            t.NUM_ROWS,
            COUNT(c.COLUMN_NAME) as column_count
        FROM USER_TABLES t
        LEFT JOIN USER_TAB_COLUMNS c ON t.TABLE_NAME = c.TABLE_NAME
        GROUP BY t.TABLE_NAME, t.NUM_ROWS
        ORDER BY t.TABLE_NAME
    """)

    tables = []
    for row in cursor.fetchall():
        table_name = row[0]
        cursor2 = conn.cursor()
        cursor2.execute("""
            SELECT COLUMN_NAME, DATA_TYPE, NULLABLE
            FROM USER_TAB_COLUMNS WHERE TABLE_NAME = :1
            ORDER BY COLUMN_ID
        """, [table_name])

        schema = [
            {
                'column_name': col[0],
                'data_type': col[1],
                'is_nullable': 'YES' if col[2] == 'Y' else 'NO',
                'is_key': ''
            }
            for col in cursor2.fetchall()
        ]

        tables.append({
            'table_name': table_name,
            'row_count': row[1] or 0,
            'column_count': row[2] or 0,
            'schema': schema
        })

    conn.close()
    return tables


def get_tables_mongodb(host, port, database, username, password, ssl_enabled):
    from pymongo import MongoClient
    uri = f"mongodb://{username}:{password}@{host}:{port}/{database}"
    if ssl_enabled:
        uri += "?ssl=true"
    client = MongoClient(uri, serverSelectionTimeoutMS=15000)
    db = client[database]

    tables = []
    for collection_name in db.list_collection_names():
        collection = db[collection_name]
        doc_count = collection.estimated_document_count()

        # Sample a document to infer schema
        sample = collection.find_one()
        schema = []
        if sample:
            for key, value in sample.items():
                schema.append({
                    'column_name': key,
                    'data_type': type(value).__name__,
                    'is_nullable': 'YES',
                    'is_key': 'PRI' if key == '_id' else ''
                })

        tables.append({
            'table_name': collection_name,
            'row_count': doc_count,
            'column_count': len(schema),
            'schema': schema
        })

    client.close()
    return tables


def lambda_handler(event, context):
    """Browse tables from a saved database connection"""
    try:
        body = json.loads(event.get('body', '{}'))
        user_id = get_user_id(event)
        connection_id = body.get('connection_id')

        if not connection_id:
            return build_response(400, {
                'success': False,
                'message': 'Missing connection_id'
            })

        # Get connection details
        conn_details = get_connection_details(user_id, connection_id)
        if not conn_details:
            return build_response(404, {
                'success': False,
                'message': 'Connection not found'
            })

        db_type = conn_details['database_type']
        host = conn_details['host']
        port = conn_details['port']
        database = conn_details['database_name']
        username = conn_details['username']
        password = conn_details['password']
        ssl_enabled = conn_details.get('ssl_enabled', False)

        # Fetch tables based on database type
        table_fetchers = {
            'mysql': get_tables_mysql,
            'postgresql': get_tables_postgresql,
            'sqlserver': get_tables_sqlserver,
            'oracle': get_tables_oracle,
            'mongodb': get_tables_mongodb,
        }

        fetcher = table_fetchers.get(db_type)
        if not fetcher:
            return build_response(400, {
                'success': False,
                'message': f'Unsupported database type: {db_type}'
            })

        tables = fetcher(host, port, database, username, password, ssl_enabled)

        logger.info(f"Retrieved {len(tables)} tables from {db_type}:{database} for user {user_id}")

        return build_response(200, {
            'success': True,
            'connection_id': connection_id,
            'database_type': db_type,
            'database_name': database,
            'tables': tables,
            'table_count': len(tables)
        })

    except Exception as e:
        logger.error(f"Error browsing tables: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })
