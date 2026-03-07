# -----------------------------------------------
# Lambda Functions
# -----------------------------------------------

# Package Lambda functions
data "archive_file" "db_drivers_layer" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/layers/db_drivers"
  output_path = "${path.module}/packages/db_drivers_layer.zip"
  excludes    = ["build_layer.sh", "requirements.txt"]
}

data "archive_file" "test_connection" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/test_connection"
  output_path = "${path.module}/packages/test_connection.zip"
}

data "archive_file" "save_connection" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/save_connection"
  output_path = "${path.module}/packages/save_connection.zip"
}

data "archive_file" "get_connections" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/get_connections"
  output_path = "${path.module}/packages/get_connections.zip"
}

data "archive_file" "browse_tables" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/browse_tables"
  output_path = "${path.module}/packages/browse_tables.zip"
}

data "archive_file" "start_archive" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/start_archive"
  output_path = "${path.module}/packages/start_archive.zip"
}

data "archive_file" "get_logs" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/get_logs"
  output_path = "${path.module}/packages/get_logs.zip"
}

data "archive_file" "run_athena_query" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/run_athena_query"
  output_path = "${path.module}/packages/run_athena_query.zip"
}

data "archive_file" "retention_purge" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda/retention_purge"
  output_path = "${path.module}/packages/retention_purge.zip"
}

# Common environment variables
locals {
  lambda_env = {
    CONNECTIONS_TABLE    = aws_dynamodb_table.connections.name
    ARCHIVE_LOGS_TABLE   = aws_dynamodb_table.archive_logs.name
    KMS_KEY_ID           = aws_kms_key.main.key_id
    DATA_LAKE_BUCKET     = aws_s3_bucket.data_lake.id
    REPORTS_BUCKET       = aws_s3_bucket.reports.id
    SNS_TOPIC_ARN        = aws_sns_topic.notifications.arn
    STATE_MACHINE_ARN    = aws_sfn_state_machine.archival_workflow.arn
    ATHENA_DATABASE      = aws_athena_database.main.name
    ATHENA_WORKGROUP     = aws_athena_workgroup.main.name
    ATHENA_RESULTS_BUCKET = aws_s3_bucket.athena_results.id
    ENVIRONMENT          = var.environment
    PROJECT_NAME         = var.project_name
  }
}

# --- Shared Layer ---
resource "aws_lambda_layer_version" "db_drivers" {
  filename            = data.archive_file.db_drivers_layer.output_path
  layer_name          = "${local.prefix}-db-drivers"
  source_code_hash    = data.archive_file.db_drivers_layer.output_base64sha256
  compatible_runtimes = [var.lambda_runtime]
  description         = "Database driver dependencies for test_connection and browse_tables"
}

# --- test_connection ---
resource "aws_lambda_function" "test_connection" {
  function_name    = "${local.prefix}-test-connection"
  filename         = data.archive_file.test_connection.output_path
  source_code_hash = data.archive_file.test_connection.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = var.lambda_timeout
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn
  layers           = [aws_lambda_layer_version.db_drivers.arn]

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "test_connection" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.test_connection.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- save_connection ---
resource "aws_lambda_function" "save_connection" {
  function_name    = "${local.prefix}-save-connection"
  filename         = data.archive_file.save_connection.output_path
  source_code_hash = data.archive_file.save_connection.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = var.lambda_timeout
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "save_connection" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.save_connection.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- get_connections ---
resource "aws_lambda_function" "get_connections" {
  function_name    = "${local.prefix}-get-connections"
  filename         = data.archive_file.get_connections.output_path
  source_code_hash = data.archive_file.get_connections.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = var.lambda_timeout
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "get_connections" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_connections.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- browse_tables ---
resource "aws_lambda_function" "browse_tables" {
  function_name    = "${local.prefix}-browse-tables"
  filename         = data.archive_file.browse_tables.output_path
  source_code_hash = data.archive_file.browse_tables.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = 120
  memory_size      = 512
  role             = aws_iam_role.lambda_role.arn
  layers           = [aws_lambda_layer_version.db_drivers.arn]

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "browse_tables" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.browse_tables.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- start_archive ---
resource "aws_lambda_function" "start_archive" {
  function_name    = "${local.prefix}-start-archive"
  filename         = data.archive_file.start_archive.output_path
  source_code_hash = data.archive_file.start_archive.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = var.lambda_timeout
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "start_archive" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.start_archive.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- get_logs ---
resource "aws_lambda_function" "get_logs" {
  function_name    = "${local.prefix}-get-logs"
  filename         = data.archive_file.get_logs.output_path
  source_code_hash = data.archive_file.get_logs.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = var.lambda_timeout
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "get_logs" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_logs.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- run_athena_query ---
resource "aws_lambda_function" "run_athena_query" {
  function_name    = "${local.prefix}-run-athena-query"
  filename         = data.archive_file.run_athena_query.output_path
  source_code_hash = data.archive_file.run_athena_query.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = 120
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "run_athena_query" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.run_athena_query.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.main.execution_arn}/*"
}

# --- retention_purge (scheduled) ---
resource "aws_lambda_function" "retention_purge" {
  function_name    = "${local.prefix}-retention-purge"
  filename         = data.archive_file.retention_purge.output_path
  source_code_hash = data.archive_file.retention_purge.output_base64sha256
  handler          = "handler.lambda_handler"
  runtime          = var.lambda_runtime
  timeout          = 300
  memory_size      = 256
  role             = aws_iam_role.lambda_role.arn

  environment {
    variables = local.lambda_env
  }
}

resource "aws_lambda_permission" "retention_purge" {
  statement_id  = "AllowEventBridge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.retention_purge.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.retention_purge.arn
}
