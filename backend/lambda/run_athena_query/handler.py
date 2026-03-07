import json
import os
import time
import csv
import io
import logging
import boto3

logger = logging.getLogger()
logger.setLevel(logging.INFO)

athena_client = boto3.client('athena')
s3_client = boto3.client('s3')

ATHENA_DATABASE = os.environ.get('ATHENA_DATABASE')
ATHENA_WORKGROUP = os.environ.get('ATHENA_WORKGROUP')
ATHENA_RESULTS_BUCKET = os.environ.get('ATHENA_RESULTS_BUCKET')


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
    """Execute an Athena SQL query and return results"""
    try:
        body = json.loads(event.get('body', '{}'))
        sql_query = body.get('query', '').strip()

        if not sql_query:
            return build_response(400, {
                'success': False,
                'message': 'Missing SQL query'
            })

        # Security: basic SQL injection prevention
        dangerous_keywords = ['DROP ', 'DELETE ', 'TRUNCATE ', 'ALTER ', 'INSERT ', 'UPDATE ', 'CREATE ']
        query_upper = sql_query.upper()
        for keyword in dangerous_keywords:
            if keyword in query_upper and not query_upper.startswith('CREATE'):
                return build_response(400, {
                    'success': False,
                    'message': f'Query contains restricted keyword: {keyword.strip()}'
                })

        # Start Athena query
        response = athena_client.start_query_execution(
            QueryString=sql_query,
            QueryExecutionContext={
                'Database': ATHENA_DATABASE
            },
            ResultConfiguration={
                'OutputLocation': f"s3://{ATHENA_RESULTS_BUCKET}/"
            },
            WorkGroup=ATHENA_WORKGROUP
        )

        query_execution_id = response['QueryExecutionId']

        # Poll for query completion (up to 90 seconds)
        max_wait = 90
        wait_time = 0
        status = 'RUNNING'

        while wait_time < max_wait and status in ['RUNNING', 'QUEUED']:
            time.sleep(2)
            wait_time += 2

            result = athena_client.get_query_execution(
                QueryExecutionId=query_execution_id
            )
            status = result['QueryExecution']['Status']['State']

        if status == 'SUCCEEDED':
            # Get query results
            results = athena_client.get_query_results(
                QueryExecutionId=query_execution_id,
                MaxResults=1000
            )

            # Parse results
            columns = []
            rows = []

            if results['ResultSet']['Rows']:
                # First row is headers
                header_row = results['ResultSet']['Rows'][0]
                columns = [col.get('VarCharValue', '') for col in header_row['Data']]

                # Data rows
                for row in results['ResultSet']['Rows'][1:]:
                    row_data = {}
                    for i, cell in enumerate(row['Data']):
                        col_name = columns[i] if i < len(columns) else f'col_{i}'
                        row_data[col_name] = cell.get('VarCharValue', '')
                    rows.append(row_data)

            # Get result file location for CSV download
            output_location = result['QueryExecution']['ResultConfiguration']['OutputLocation']

            return build_response(200, {
                'success': True,
                'query_execution_id': query_execution_id,
                'status': status,
                'columns': columns,
                'rows': rows,
                'row_count': len(rows),
                'output_location': output_location
            })

        elif status == 'FAILED':
            error_msg = result['QueryExecution']['Status'].get('StateChangeReason', 'Query failed')
            return build_response(400, {
                'success': False,
                'message': f'Query failed: {error_msg}',
                'query_execution_id': query_execution_id,
                'status': status
            })

        else:
            return build_response(408, {
                'success': False,
                'message': f'Query timed out. Status: {status}',
                'query_execution_id': query_execution_id,
                'status': status
            })

    except Exception as e:
        logger.error(f"Error running Athena query: {str(e)}")
        return build_response(500, {
            'success': False,
            'message': f'Internal error: {str(e)}'
        })
