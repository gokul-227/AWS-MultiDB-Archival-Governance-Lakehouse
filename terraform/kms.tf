# -----------------------------------------------
# KMS Key for encrypting database passwords
# -----------------------------------------------

resource "aws_kms_key" "main" {
  description             = "ArchiveLake encryption key"
  deletion_window_in_days = 7
  enable_key_rotation     = true
}

resource "aws_kms_alias" "main" {
  name          = "alias/${local.prefix}-key"
  target_key_id = aws_kms_key.main.key_id
}
