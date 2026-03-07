# -----------------------------------------------
# Step Functions State Machine
# -----------------------------------------------

resource "aws_sfn_state_machine" "archival_workflow" {
  name     = "${local.prefix}-archival-workflow"
  role_arn = aws_iam_role.step_function_role.arn

  definition = jsonencode({
    Comment = "ArchiveLake - Data Archival Pipeline"
    StartAt = "UpdateStatusRunning"
    States = {
      UpdateStatusRunning = {
        Type     = "Task"
        Resource = "arn:aws:states:::dynamodb:updateItem"
        Parameters = {
          TableName = aws_dynamodb_table.archive_logs.name
          Key = {
            job_id = { "S.$" = "$.job_id" }
          }
          UpdateExpression      = "SET archive_status = :status, start_time = :start_time"
          ExpressionAttributeValues = {
            ":status"     = { S = "RUNNING" }
            ":start_time" = { "S.$" = "$$.State.EnteredTime" }
          }
        }
        ResultPath = "$.updateResult"
        Next       = "SendStartNotification"
      }

      SendStartNotification = {
        Type     = "Task"
        Resource = "arn:aws:states:::sns:publish"
        Parameters = {
          TopicArn  = aws_sns_topic.notifications.arn
          "Subject" = "ArchiveLake - Job Started"
          "Message.$" = "States.Format('Job {} has started for database {} - tables: {}', $.job_id, $.database_name, $.table_names)"
        }
        ResultPath = "$.snsResult"
        Next       = "StartArchivalJob"
      }

      StartArchivalJob = {
        Type     = "Task"
        Resource = "arn:aws:states:::glue:startJobRun.sync"
        Parameters = {
          JobName = "${local.prefix}-archival-job"
          Arguments = {
            "--job_id.$"          = "$.job_id"
            "--connection_id.$"   = "$.connection_id"
            "--user_id.$"         = "$.user_id"
            "--database_type.$"   = "$.database_type"
            "--database_name.$"   = "$.database_name"
            "--table_names.$"     = "$.table_names"
            "--s3_bucket"         = aws_s3_bucket.data_lake.id
            "--athena_database"   = aws_athena_database.main.name
            "--connections_table" = aws_dynamodb_table.connections.name
            "--logs_table"        = aws_dynamodb_table.archive_logs.name
            "--kms_key_id"        = aws_kms_key.main.key_id
          }
        }
        ResultPath = "$.archivalResult"
        Next       = "StartValidationJob"
        Catch = [
          {
            ErrorEquals = ["States.ALL"]
            Next        = "HandleFailure"
            ResultPath  = "$.error"
          }
        ]
      }

      StartValidationJob = {
        Type     = "Task"
        Resource = "arn:aws:states:::glue:startJobRun.sync"
        Parameters = {
          JobName = "${local.prefix}-validation-job"
          Arguments = {
            "--job_id.$"          = "$.job_id"
            "--connection_id.$"   = "$.connection_id"
            "--user_id.$"         = "$.user_id"
            "--database_type.$"   = "$.database_type"
            "--database_name.$"   = "$.database_name"
            "--table_names.$"     = "$.table_names"
            "--s3_bucket"         = aws_s3_bucket.data_lake.id
            "--athena_database"   = aws_athena_database.main.name
            "--connections_table" = aws_dynamodb_table.connections.name
            "--logs_table"        = aws_dynamodb_table.archive_logs.name
            "--kms_key_id"        = aws_kms_key.main.key_id
          }
        }
        ResultPath = "$.validationResult"
        Next       = "UpdateStatusSucceeded"
        Catch = [
          {
            ErrorEquals = ["States.ALL"]
            Next        = "HandleFailure"
            ResultPath  = "$.error"
          }
        ]
      }

      UpdateStatusSucceeded = {
        Type     = "Task"
        Resource = "arn:aws:states:::dynamodb:updateItem"
        Parameters = {
          TableName = aws_dynamodb_table.archive_logs.name
          Key = {
            job_id = { "S.$" = "$.job_id" }
          }
          UpdateExpression      = "SET archive_status = :status, end_time = :end_time"
          ExpressionAttributeValues = {
            ":status"   = { S = "SUCCEEDED" }
            ":end_time" = { "S.$" = "$$.State.EnteredTime" }
          }
        }
        ResultPath = "$.updateResult"
        Next       = "SendSuccessNotification"
      }

      SendSuccessNotification = {
        Type     = "Task"
        Resource = "arn:aws:states:::sns:publish"
        Parameters = {
          TopicArn  = aws_sns_topic.notifications.arn
          "Subject" = "ArchiveLake - Job Succeeded"
          "Message.$" = "States.Format('Job {} has completed successfully for database {} - tables: {}', $.job_id, $.database_name, $.table_names)"
        }
        End = true
      }

      HandleFailure = {
        Type     = "Task"
        Resource = "arn:aws:states:::dynamodb:updateItem"
        Parameters = {
          TableName = aws_dynamodb_table.archive_logs.name
          Key = {
            job_id = { "S.$" = "$.job_id" }
          }
          UpdateExpression      = "SET archive_status = :status, end_time = :end_time, error_message = :error"
          ExpressionAttributeValues = {
            ":status"   = { S = "FAILED" }
            ":end_time" = { "S.$" = "$$.State.EnteredTime" }
            ":error"    = { "S.$" = "States.JsonToString($.error)" }
          }
        }
        ResultPath = "$.updateResult"
        Next       = "SendFailureNotification"
      }

      SendFailureNotification = {
        Type     = "Task"
        Resource = "arn:aws:states:::sns:publish"
        Parameters = {
          TopicArn  = aws_sns_topic.notifications.arn
          "Subject" = "ArchiveLake - Job Failed"
          "Message.$" = "States.Format('Job {} has FAILED for database {} - Error: {}', $.job_id, $.database_name, States.JsonToString($.error))"
        }
        End = true
      }
    }
  })

  logging_configuration {
    log_destination        = "${aws_cloudwatch_log_group.step_functions.arn}:*"
    include_execution_data = true
    level                  = "ALL"
  }
}
