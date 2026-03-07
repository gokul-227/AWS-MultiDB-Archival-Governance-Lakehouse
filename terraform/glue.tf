# -----------------------------------------------
# Glue Jobs
# -----------------------------------------------

# Upload Glue scripts to S3
resource "aws_s3_object" "archival_script" {
  bucket = aws_s3_bucket.glue_scripts.id
  key    = "scripts/archival_job.py"
  source = "${path.module}/../glue/archival_job.py"
  etag   = filemd5("${path.module}/../glue/archival_job.py")
}

resource "aws_s3_object" "validation_script" {
  bucket = aws_s3_bucket.glue_scripts.id
  key    = "scripts/validation_job.py"
  source = "${path.module}/../glue/validation_job.py"
  etag   = filemd5("${path.module}/../glue/validation_job.py")
}

resource "aws_s3_object" "purge_script" {
  bucket = aws_s3_bucket.glue_scripts.id
  key    = "scripts/purge_job.py"
  source = "${path.module}/../glue/purge_job.py"
  etag   = filemd5("${path.module}/../glue/purge_job.py")
}

# Archival Glue Job
resource "aws_glue_job" "archival" {
  name     = "${local.prefix}-archival-job"
  role_arn = aws_iam_role.glue_role.arn

  command {
    script_location = "s3://${aws_s3_bucket.glue_scripts.id}/scripts/archival_job.py"
    python_version  = "3"
    name            = "glueetl"
  }

  glue_version      = var.glue_version
  worker_type       = var.glue_worker_type
  number_of_workers = var.glue_number_of_workers
  timeout           = 120

  default_arguments = {
    "--enable-metrics"                = "true"
    "--enable-continuous-cloudwatch-log" = "true"
    "--enable-spark-ui"               = "true"
    "--spark-event-logs-path"         = "s3://${aws_s3_bucket.glue_scripts.id}/spark-logs/"
    "--TempDir"                       = "s3://${aws_s3_bucket.glue_scripts.id}/temp/"
    "--job-language"                  = "python"
    "--datalake-formats"              = "iceberg"
  }

  depends_on = [aws_s3_object.archival_script]
}

# Validation Glue Job
resource "aws_glue_job" "validation" {
  name     = "${local.prefix}-validation-job"
  role_arn = aws_iam_role.glue_role.arn

  command {
    script_location = "s3://${aws_s3_bucket.glue_scripts.id}/scripts/validation_job.py"
    python_version  = "3"
    name            = "glueetl"
  }

  glue_version      = var.glue_version
  worker_type       = var.glue_worker_type
  number_of_workers = var.glue_number_of_workers
  timeout           = 60

  default_arguments = {
    "--enable-metrics"                = "true"
    "--enable-continuous-cloudwatch-log" = "true"
    "--job-language"                  = "python"
    "--datalake-formats"              = "iceberg"
  }

  depends_on = [aws_s3_object.validation_script]
}

# Purge Glue Job
resource "aws_glue_job" "purge" {
  name     = "${local.prefix}-purge-job"
  role_arn = aws_iam_role.glue_role.arn

  command {
    script_location = "s3://${aws_s3_bucket.glue_scripts.id}/scripts/purge_job.py"
    python_version  = "3"
    name            = "glueetl"
  }

  glue_version      = var.glue_version
  worker_type       = var.glue_worker_type
  number_of_workers = var.glue_number_of_workers
  timeout           = 60

  default_arguments = {
    "--enable-metrics"                = "true"
    "--enable-continuous-cloudwatch-log" = "true"
    "--job-language"                  = "python"
    "--datalake-formats"              = "iceberg"
  }

  depends_on = [aws_s3_object.purge_script]
}
