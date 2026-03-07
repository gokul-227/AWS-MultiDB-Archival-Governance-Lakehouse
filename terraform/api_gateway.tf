# -----------------------------------------------
# API Gateway
# -----------------------------------------------

resource "aws_api_gateway_rest_api" "main" {
  name        = "${local.prefix}-api"
  description = "ArchiveLake API"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

# Cognito Authorizer
resource "aws_api_gateway_authorizer" "cognito" {
  name            = "${local.prefix}-cognito-authorizer"
  rest_api_id     = aws_api_gateway_rest_api.main.id
  type            = "COGNITO_USER_POOLS"
  provider_arns   = [aws_cognito_user_pool.main.arn]
  identity_source = "method.request.header.Authorization"
}

# ---- /connections ----
resource "aws_api_gateway_resource" "connections" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "connections"
}

resource "aws_api_gateway_method" "connections_get" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.connections.id
  http_method   = "GET"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "connections_get" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.connections.id
  http_method             = aws_api_gateway_method.connections_get.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.get_connections.invoke_arn
}

resource "aws_api_gateway_method" "connections_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.connections.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "connections_post" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.connections.id
  http_method             = aws_api_gateway_method.connections_post.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.save_connection.invoke_arn
}

# ---- /connections/test ----
resource "aws_api_gateway_resource" "connections_test" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.connections.id
  path_part   = "test"
}

resource "aws_api_gateway_method" "connections_test_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.connections_test.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "connections_test_post" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.connections_test.id
  http_method             = aws_api_gateway_method.connections_test_post.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.test_connection.invoke_arn
}

# ---- /tables ----
resource "aws_api_gateway_resource" "tables" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "tables"
}

resource "aws_api_gateway_method" "tables_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.tables.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "tables_post" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.tables.id
  http_method             = aws_api_gateway_method.tables_post.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.browse_tables.invoke_arn
}

# ---- /archive ----
resource "aws_api_gateway_resource" "archive" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "archive"
}

resource "aws_api_gateway_method" "archive_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.archive.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "archive_post" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.archive.id
  http_method             = aws_api_gateway_method.archive_post.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.start_archive.invoke_arn
}

# ---- /logs ----
resource "aws_api_gateway_resource" "logs" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "logs"
}

resource "aws_api_gateway_method" "logs_get" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.logs.id
  http_method   = "GET"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "logs_get" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.logs.id
  http_method             = aws_api_gateway_method.logs_get.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.get_logs.invoke_arn
}

# ---- /athena ----
resource "aws_api_gateway_resource" "athena" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "athena"
}

resource "aws_api_gateway_resource" "athena_query" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.athena.id
  path_part   = "query"
}

resource "aws_api_gateway_method" "athena_query_post" {
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.athena_query.id
  http_method   = "POST"
  authorization = "COGNITO_USER_POOLS"
  authorizer_id = aws_api_gateway_authorizer.cognito.id
}

resource "aws_api_gateway_integration" "athena_query_post" {
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.athena_query.id
  http_method             = aws_api_gateway_method.athena_query_post.http_method
  type                    = "AWS_PROXY"
  integration_http_method = "POST"
  uri                     = aws_lambda_function.run_athena_query.invoke_arn
}

# ---- CORS Support ----
# Enable CORS on all resources via OPTIONS method

module "cors_connections" {
  source      = "./modules/cors"
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.connections.id
}

module "cors_connections_test" {
  source      = "./modules/cors"
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.connections_test.id
}

module "cors_tables" {
  source      = "./modules/cors"
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.tables.id
}

module "cors_archive" {
  source      = "./modules/cors"
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.archive.id
}

module "cors_logs" {
  source      = "./modules/cors"
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.logs.id
}

module "cors_athena_query" {
  source      = "./modules/cors"
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.athena_query.id
}

# ---- Deployment ----
resource "aws_api_gateway_deployment" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id

  triggers = {
    redeployment = sha1(jsonencode([
      aws_api_gateway_resource.connections,
      aws_api_gateway_resource.connections_test,
      aws_api_gateway_resource.tables,
      aws_api_gateway_resource.archive,
      aws_api_gateway_resource.logs,
      aws_api_gateway_resource.athena_query,
      aws_api_gateway_method.connections_get,
      aws_api_gateway_method.connections_post,
      aws_api_gateway_method.connections_test_post,
      aws_api_gateway_method.tables_post,
      aws_api_gateway_method.archive_post,
      aws_api_gateway_method.logs_get,
      aws_api_gateway_method.athena_query_post,
      aws_api_gateway_integration.connections_get,
      aws_api_gateway_integration.connections_post,
      aws_api_gateway_integration.connections_test_post,
      aws_api_gateway_integration.tables_post,
      aws_api_gateway_integration.archive_post,
      aws_api_gateway_integration.logs_get,
      aws_api_gateway_integration.athena_query_post,
    ]))
  }

  depends_on = [
    aws_api_gateway_integration.connections_get,
    aws_api_gateway_integration.connections_post,
    aws_api_gateway_integration.connections_test_post,
    aws_api_gateway_integration.tables_post,
    aws_api_gateway_integration.archive_post,
    aws_api_gateway_integration.logs_get,
    aws_api_gateway_integration.athena_query_post,
    module.cors_connections,
    module.cors_connections_test,
    module.cors_tables,
    module.cors_archive,
    module.cors_logs,
    module.cors_athena_query,
  ]

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_api_gateway_stage" "main" {
  deployment_id = aws_api_gateway_deployment.main.id
  rest_api_id   = aws_api_gateway_rest_api.main.id
  stage_name    = var.environment
}
