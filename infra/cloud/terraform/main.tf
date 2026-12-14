terraform {
  required_version = ">= 1.8.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
}

variable "environment" {
  type    = string
  default = "production"
}

variable "aws_region" {
  type    = string
  default = "ap-south-1" # Mumbai (India DPDP data residency)
}

variable "vpc_cidr" {
  type    = string
  default = "10.36.0.0/16"
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Product     = "FACILITY360"
      Owner       = "Facility360 Technologies Private Limited"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}

# 1. Customer-Managed KMS Key for Encryption at Rest (RDS, S3, EKS Secrets, Redis)
resource "aws_kms_key" "facility360_data" {
  description             = "FACILITY360 ${var.environment} data encryption key"
  deletion_window_in_days = 30
  enable_key_rotation     = true
}

# 2. 3-Tier Multi-AZ VPC (Public Edge | Private App | Isolated Data)
resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags                 = { Name = "facility360-${var.environment}-vpc" }
}

resource "aws_subnet" "public" {
  count                   = 3
  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, count.index)
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = false
  tags                    = { Name = "f360-public-${count.index}" }
}

resource "aws_subnet" "private_app" {
  count             = 3
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, count.index + 3)
  availability_zone = data.aws_availability_zones.available.names[count.index]
  tags              = { Name = "f360-private-app-${count.index}" }
}

resource "aws_subnet" "private_data" {
  count             = 3
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 4, count.index + 6)
  availability_zone = data.aws_availability_zones.available.names[count.index]
  tags              = { Name = "f360-private-data-${count.index}" }
}

# 3. Private KMS-Encrypted S3 Bucket (Documents, Evidence, Exports)
resource "aws_s3_bucket" "documents" {
  bucket = "facility360-${var.environment}-documents-${var.aws_region}"
}

resource "aws_s3_bucket_public_access_block" "documents" {
  bucket                  = aws_s3_bucket.documents.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "documents" {
  bucket = aws_s3_bucket.documents.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "documents" {
  bucket = aws_s3_bucket.documents.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.facility360_data.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

# 4. RDS PostgreSQL 17 Multi-AZ Primary + Read Replica (Heavy Dashboards / Reports)
resource "aws_db_subnet_group" "postgres" {
  name       = "facility360-${var.environment}-pg-subnets"
  subnet_ids = aws_subnet.private_data[*].id
}

resource "aws_db_instance" "postgres_primary" {
  identifier                  = "facility360-${var.environment}-pg-primary"
  engine                      = "postgres"
  engine_version              = "17"
  instance_class              = "db.r7g.large"
  allocated_storage           = 200
  max_allocated_storage       = 2000
  storage_type                = "gp3"
  storage_encrypted           = true
  kms_key_id                  = aws_kms_key.facility360_data.arn
  db_name                     = "facility360"
  username                    = "facility360_admin"
  manage_master_user_password = true # Rotated via AWS Secrets Manager
  multi_az                    = true
  db_subnet_group_name        = aws_db_subnet_group.postgres.name
  backup_retention_period     = 35
  deletion_protection         = true
  skip_final_snapshot         = false
  final_snapshot_identifier   = "facility360-${var.environment}-final"
}

resource "aws_db_instance" "postgres_replica" {
  identifier          = "facility360-${var.environment}-pg-replica"
  replicate_source_db = aws_db_instance.postgres_primary.identifier
  instance_class      = "db.r7g.large"
  storage_encrypted   = true
  kms_key_id          = aws_kms_key.facility360_data.arn
  skip_final_snapshot = true
}

# 5. ElastiCache Redis 7 Multi-AZ (Queues, Locks, Rate Limits, Realtime PubSub)
resource "aws_elasticache_subnet_group" "redis" {
  name       = "facility360-${var.environment}-redis-subnets"
  subnet_ids = aws_subnet.private_data[*].id
}

resource "aws_elasticache_replication_group" "redis" {
  replication_group_id       = "facility360-${var.environment}-redis"
  description                = "FACILITY360 Multi-AZ Redis"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = "cache.r7g.large"
  num_cache_clusters         = 2
  automatic_failover_enabled = true
  multi_az_enabled           = true
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  kms_key_id                 = aws_kms_key.facility360_data.arn
  subnet_group_name          = aws_elasticache_subnet_group.redis.name
}

# 6. AWS WAF v2 (OWASP Core, SQLi, Rate Limit)
resource "aws_wafv2_web_acl" "edge" {
  name  = "facility360-${var.environment}-waf"
  scope = "REGIONAL"

  default_action {
    allow {}
  }

  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "CommonRules"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "AWSManagedRulesSQLiRuleSet"
    priority = 2
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesSQLiRuleSet"
        vendor_name = "AWS"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "SQLiRules"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "RateLimitPerIP"
    priority = 3
    action {
      block {}
    }
    statement {
      rate_based_statement {
        limit              = 2000
        aggregate_key_type = "IP"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "RateLimitPerIP"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "Facility360WAF"
    sampled_requests_enabled   = true
  }
}

# 7. Managed Secrets Container (values populated out-of-band, never in Git)
resource "aws_secretsmanager_secret" "app_runtime" {
  name       = "facility360/${var.environment}/runtime"
  kms_key_id = aws_kms_key.facility360_data.arn
}
