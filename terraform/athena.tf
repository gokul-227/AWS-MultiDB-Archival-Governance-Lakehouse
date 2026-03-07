# -----------------------------------------------
# Athena Database & Workgroup
# -----------------------------------------------

resource "aws_athena_database" "main" {
  name   = "${replace(local.prefix, "-", "_")}_db"
  bucket = aws_s3_bucket.athena_results.id

  force_destroy = true
}

resource "aws_athena_workgroup" "main" {
  name          = "${local.prefix}-workgroup"
  force_destroy = true

  configuration {
    enforce_workgroup_configuration    = true
    publish_cloudwatch_metrics_enabled = true

    result_configuration {
      output_location = "s3://${aws_s3_bucket.athena_results.id}/results/"
    }
  }
}
