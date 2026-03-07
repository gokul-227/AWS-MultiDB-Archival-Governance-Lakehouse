"""
ArchiveLake - Archival Glue Job
Extracts data from source RDBMS, writes to S3 as Iceberg table
"""
import sys
import json
import hashlib
import boto3
import base64
from datetime import datetime
from awsglue.transforms import *
from awsglue.utils import getResolvedOptions
from pyspark.context import SparkContext
from awsglue.context import GlueContext
from awsglue.job import Job
from pyspark.sql import SparkSession

# Get job arguments
args = getResolvedOptions(sys.argv, [
    'JOB_NAME', 'job_id', 'connection_id', 'user_id',
    'database_type', 'database_name', 'table_names',
    's3_bucket', 'athena_database', 'connections_table',
    'logs_table', 'kms_key_id'
])

sc = SparkContext()
glueContext = GlueContext(sc)
spark = glueContext.spark_session
job = Job(glueContext)
job.init(args['JOB_NAME'], args)

dynamodb = boto3.resource('dynamodb')
kms_client = boto3.client('kms')
connections_table = dynamodb.Table(args['connections_table'])
logs_table = dynamodb.Table(args['logs_table'])


def configure_spark_catalog(warehouse: str):
    """Configure Spark session for Iceberg with Glue Catalog"""
    confs = {
        "spark.sql.catalog.glue_catalog": "org.apache.iceberg.spark.SparkCatalog",
        "spark.sql.catalog.glue_catalog.catalog-impl": "org.apache.iceberg.aws.glue.GlueCatalog",
        "spark.sql.catalog.glue_catalog.io-impl": "org.apache.iceberg.aws.s3.S3FileIO",
        "spark.sql.catalog.glue_catalog.warehouse": warehouse,
        "fs.s3a.endpoint": f"s3.{boto3.session.Session().region_name}.amazonaws.com",
        "fs.s3a.path.style.access": "false",
        "fs.s3a.impl": "org.apache.hadoop.fs.s3a.S3AFileSystem"
    }
    for key, value in confs.items():
        spark.conf.set(key, value)


def decrypt_password(encrypted_password):
    """Decrypt password using KMS"""
    ciphertext = base64.b64decode(encrypted_password)
    response = kms_client.decrypt(CiphertextBlob=ciphertext)
    return response['Plaintext'].decode('utf-8')


def get_connection_details():
    """Retrieve connection details from DynamoDB"""
    response = connections_table.get_item(
        Key={'user_id': args['user_id'], 'connection_id': args['connection_id']}
    )
    item = response.get('Item')
    if not item:
        raise Exception(f"Connection {args['connection_id']} not found")
    item['password'] = decrypt_password(item['encrypted_password'])
    return item


def get_jdbc_url(conn):
    """Build JDBC URL from connection details"""
    db_type = conn['database_type']
    host = conn['host']
    port = int(conn['port'])
    database = conn['database_name']

    if db_type == 'mysql':
        return f"jdbc:mysql://{host}:{port}/{database}", "com.mysql.cj.jdbc.Driver"
    elif db_type == 'postgresql':
        return f"jdbc:postgresql://{host}:{port}/{database}", "org.postgresql.Driver"
    elif db_type == 'sqlserver':
        return f"jdbc:sqlserver://{host}:{port};databaseName={database}", "com.microsoft.sqlserver.jdbc.SQLServerDriver"
    elif db_type == 'oracle':
        return f"jdbc:oracle:thin:@{host}:{port}/{database}", "oracle.jdbc.OracleDriver"
    else:
        raise Exception(f"Unsupported database type for JDBC: {db_type}")


def update_log(updates):
    """Update job log in DynamoDB"""
    update_expr_parts = []
    expr_values = {}
    for key, value in updates.items():
        update_expr_parts.append(f"{key} = :{key.replace('-', '_')}")
        expr_values[f":{key.replace('-', '_')}"] = value

    logs_table.update_item(
        Key={'job_id': args['job_id']},
        UpdateExpression='SET ' + ', '.join(update_expr_parts),
        ExpressionAttributeValues=expr_values
    )


def archive_table(conn, table_name, s3_path, athena_db):
    """Archive a single table to S3 as Iceberg"""
    jdbc_url, driver = get_jdbc_url(conn)

    # Read from source database via JDBC
    df = spark.read.format("jdbc") \
        .option("url", jdbc_url) \
        .option("dbtable", table_name) \
        .option("user", conn['username']) \
        .option("password", conn['password']) \
        .option("driver", driver) \
        .load()

    row_count = df.count()
    col_count = len(df.columns)

    # Write to S3 and create Athena Iceberg table via SparkCatalog
    iceberg_table_name = f"{conn['database_name']}_{table_name}".replace('-', '_').lower()
    full_table_path = f"glue_catalog.{athena_db}.{iceberg_table_name}"
    
    table_s3_path = f"{s3_path}{table_name}/"

    try:
        print(f"Writing {table_name} to {full_table_path}")
        df.write.format("iceberg").mode("overwrite").saveAsTable(full_table_path)
    except Exception as e:
        print(f"Warning: Could not create Iceberg table: {e}")

    return {
        'table_name': table_name,
        'row_count': row_count,
        'column_count': col_count,
        's3_path': table_s3_path,
        'athena_table': iceberg_table_name
    }


def spark_to_athena_type(spark_type):
    """Map Spark data types to Athena/Hive types"""
    type_map = {
        'string': 'string',
        'int': 'int',
        'integer': 'int',
        'bigint': 'bigint',
        'long': 'bigint',
        'double': 'double',
        'float': 'float',
        'boolean': 'boolean',
        'date': 'date',
        'timestamp': 'timestamp',
        'binary': 'binary',
        'decimal': 'decimal(38,10)',
        'short': 'smallint',
        'byte': 'tinyint',
    }
    base_type = spark_type.lower().split('(')[0]
    return type_map.get(base_type, 'string')


try:
    # Get connection details
    conn = get_connection_details()
    table_names = args['table_names'].split(',')
    
    # Configure Iceberg
    s3_path = f"s3://{args['s3_bucket']}/{conn['database_name']}/{args['job_id']}/"
    configure_spark_catalog(s3_path)

    total_rows = 0
    total_cols = 0
    athena_tables = []

    for table_name in table_names:
        table_name = table_name.strip()
        print(f"Archiving table: {table_name}")

        result = archive_table(conn, table_name, s3_path, args['athena_database'])
        total_rows += result['row_count']
        total_cols += result['column_count']
        athena_tables.append(result['athena_table'])

        print(f"Archived {table_name}: {result['row_count']} rows, {result['column_count']} columns")

    # Update logs with archival results
    update_log({
        'row_count': total_rows,
        'column_count': total_cols,
        's3_location': s3_path,
        'athena_table': ','.join(athena_tables),
        'archive_status': 'ARCHIVAL_COMPLETE'
    })

    print(f"Archival complete: {len(table_names)} tables, {total_rows} total rows")

except Exception as e:
    print(f"Archival failed: {str(e)}")
    update_log({
        'archive_status': 'FAILED',
        'error_message': str(e),
        'end_time': datetime.utcnow().isoformat()
    })
    raise

job.commit()
