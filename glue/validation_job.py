"""
ArchiveLake - Validation Glue Job
Performs row count, schema, and checksum validation between source and archived data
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
from pyspark.sql import functions as F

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
    ciphertext = base64.b64decode(encrypted_password)
    response = kms_client.decrypt(CiphertextBlob=ciphertext)
    return response['Plaintext'].decode('utf-8')


def get_connection_details():
    response = connections_table.get_item(
        Key={'user_id': args['user_id'], 'connection_id': args['connection_id']}
    )
    item = response.get('Item')
    if not item:
        raise Exception(f"Connection {args['connection_id']} not found")
    item['password'] = decrypt_password(item['encrypted_password'])
    return item


def get_jdbc_url(conn):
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
        raise Exception(f"Unsupported database type: {db_type}")


def update_log(updates):
    update_expr_parts = []
    expr_values = {}
    for key, value in updates.items():
        safe_key = key.replace('-', '_').replace('.', '_')
        update_expr_parts.append(f"{key} = :{safe_key}")
        expr_values[f":{safe_key}"] = value

    logs_table.update_item(
        Key={'job_id': args['job_id']},
        UpdateExpression='SET ' + ', '.join(update_expr_parts),
        ExpressionAttributeValues=expr_values
    )


def validate_row_count(source_df, target_df, table_name):
    """Validate row counts match between source and target"""
    source_count = source_df.count()
    target_count = target_df.count()

    result = {
        'table': table_name,
        'check': 'row_count',
        'source_count': source_count,
        'target_count': target_count,
        'status': 'PASSED' if source_count == target_count else 'FAILED',
        'message': f'Source: {source_count}, Target: {target_count}'
    }

    print(f"Row count validation for {table_name}: {result['status']}")
    return result


def validate_schema(source_df, target_df, table_name):
    """Validate schemas match between source and target"""
    source_cols = set(source_df.columns)
    target_cols = set(target_df.columns)

    missing_in_target = source_cols - target_cols
    extra_in_target = target_cols - source_cols

    status = 'PASSED' if not missing_in_target else 'FAILED'
    message = f'Source cols: {len(source_cols)}, Target cols: {len(target_cols)}'
    if missing_in_target:
        message += f', Missing: {missing_in_target}'
    if extra_in_target:
        message += f', Extra: {extra_in_target}'

    result = {
        'table': table_name,
        'check': 'schema',
        'source_columns': len(source_cols),
        'target_columns': len(target_cols),
        'status': status,
        'message': message
    }

    print(f"Schema validation for {table_name}: {result['status']}")
    return result


def validate_checksum(source_df, target_df, table_name):
    """Validate data integrity via checksum comparison"""
    try:
        # Use common columns for checksum
        common_cols = sorted(list(set(source_df.columns) & set(target_df.columns)))

        if not common_cols:
            return {
                'table': table_name,
                'check': 'checksum',
                'status': 'SKIPPED',
                'message': 'No common columns for checksum'
            }

        # Compute hash of concatenated columns on a sample
        source_sample = source_df.select(common_cols).limit(10000)
        target_sample = target_df.select(common_cols).limit(10000)

        source_hash = source_sample.select(
            F.md5(F.concat_ws('|', *[F.col(c).cast('string') for c in common_cols])).alias('hash_val')
        ).agg(F.collect_list('hash_val').alias('hashes'))

        target_hash = target_sample.select(
            F.md5(F.concat_ws('|', *[F.col(c).cast('string') for c in common_cols])).alias('hash_val')
        ).agg(F.collect_list('hash_val').alias('hashes'))

        source_hashes = set(source_hash.collect()[0]['hashes'])
        target_hashes = set(target_hash.collect()[0]['hashes'])

        match_pct = len(source_hashes & target_hashes) / max(len(source_hashes), 1) * 100
        status = 'PASSED' if match_pct >= 95 else 'FAILED'

        result = {
            'table': table_name,
            'check': 'checksum',
            'match_percentage': round(match_pct, 2),
            'status': status,
            'message': f'Checksum match: {match_pct:.2f}%'
        }

        print(f"Checksum validation for {table_name}: {result['status']}")
        return result

    except Exception as e:
        return {
            'table': table_name,
            'check': 'checksum',
            'status': 'FAILED',
            'message': f'Checksum error: {str(e)}'
        }


try:
    conn = get_connection_details()
    table_names = args['table_names'].split(',')
    
    # Configure Iceberg
    s3_path = f"s3://{args['s3_bucket']}/{conn['database_name']}/{args['job_id']}/"
    configure_spark_catalog(s3_path)

    all_results = []
    overall_status = 'PASSED'

    for table_name in table_names:
        table_name = table_name.strip()
        print(f"\n=== Validating table: {table_name} ===")

        # Read source data
        jdbc_url, driver = get_jdbc_url(conn)
        source_df = spark.read.format("jdbc") \
            .option("url", jdbc_url) \
            .option("dbtable", table_name) \
            .option("user", conn['username']) \
            .option("password", conn['password']) \
            .option("driver", driver) \
            .load()

        # Read target data from Iceberg
        iceberg_table_name = f"{conn['database_name']}_{table_name}".replace('-', '_').lower()
        full_table_path = f"glue_catalog.{args['athena_database']}.{iceberg_table_name}"
        print(f"Reading {full_table_path} for validation")
        
        try:
            target_df = spark.table(full_table_path)
            
            # Run validations
            row_result = validate_row_count(source_df, target_df, table_name)
            schema_result = validate_schema(source_df, target_df, table_name)
            checksum_result = validate_checksum(source_df, target_df, table_name)
        except Exception as e:
            print(f"Error reading or validating table {table_name}: {e}")
            row_result = {'table': table_name, 'check': 'read', 'status': 'FAILED', 'message': f'Error: {str(e)}'}
            schema_result = checksum_result = row_result

        all_results.extend([row_result, schema_result, checksum_result])

        # Check for any failures
        for r in [row_result, schema_result, checksum_result]:
            if r['status'] == 'FAILED':
                overall_status = 'FAILED'

    # Update logs with validation results
    update_log({
        'validation_status': overall_status,
        'validation_details': json.dumps(all_results)
    })

    print(f"\nValidation complete. Overall status: {overall_status}")

    if overall_status == 'FAILED':
        print("WARNING: One or more validations failed!")

except Exception as e:
    print(f"Validation failed: {str(e)}")
    update_log({
        'validation_status': 'FAILED',
        'error_message': str(e),
        'end_time': datetime.utcnow().isoformat()
    })
    raise

job.commit()
