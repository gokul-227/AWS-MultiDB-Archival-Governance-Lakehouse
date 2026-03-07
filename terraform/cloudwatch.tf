# -----------------------------------------------
# CloudWatch Log Groups and EventBridge Rules
# -----------------------------------------------

# Lambda Log Groups
resource "aws_cloudwatch_log_group" "lambda_test_connection" {
  name              = "/aws/lambda/${local.prefix}-test-connection"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_save_connection" {
  name              = "/aws/lambda/${local.prefix}-save-connection"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_get_connections" {
  name              = "/aws/lambda/${local.prefix}-get-connections"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_browse_tables" {
  name              = "/aws/lambda/${local.prefix}-browse-tables"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_start_archive" {
  name              = "/aws/lambda/${local.prefix}-start-archive"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_get_logs" {
  name              = "/aws/lambda/${local.prefix}-get-logs"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_run_athena_query" {
  name              = "/aws/lambda/${local.prefix}-run-athena-query"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "lambda_retention_purge" {
  name              = "/aws/lambda/${local.prefix}-retention-purge"
  retention_in_days = 14
}

# Step Functions Log Group
resource "aws_cloudwatch_log_group" "step_functions" {
  name              = "/aws/states/${local.prefix}-archival-workflow"
  retention_in_days = 14
}

# Glue Log Groups
resource "aws_cloudwatch_log_group" "glue_archival" {
  name              = "/aws/glue/${local.prefix}-archival-job"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "glue_validation" {
  name              = "/aws/glue/${local.prefix}-validation-job"
  retention_in_days = 14
}

resource "aws_cloudwatch_log_group" "glue_purge" {
  name              = "/aws/glue/${local.prefix}-purge-job"
  retention_in_days = 14
}

# EventBridge Rule - Daily Retention Purge
resource "aws_cloudwatch_event_rule" "retention_purge" {
  name                = "${local.prefix}-daily-retention-purge"
  description         = "Trigger retention purge Lambda daily at midnight UTC"
  schedule_expression = "cron(0 0 * * ? *)"
}

resource "aws_cloudwatch_event_target" "retention_purge" {
  rule      = aws_cloudwatch_event_rule.retention_purge.name
  target_id = "RetentionPurgeLambda"
  arn       = aws_lambda_function.retention_purge.arn
}
