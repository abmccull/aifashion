# Multi-Region Infrastructure for Nano-Banana App
# Global deployment with cross-region replication and failover

# Define regions
locals {
  regions = {
    primary = {
      name     = "us-east-1"
      priority = 1
      enabled  = true
    }
    secondary = {
      name     = "us-west-2"
      priority = 2
      enabled  = true
    }
    tertiary = {
      name     = "eu-west-1"
      priority = 3
      enabled  = var.enable_tertiary_region
    }
    asia = {
      name     = "ap-southeast-1"
      priority = 4
      enabled  = var.enable_asia_region
    }
  }
  
  enabled_regions = {
    for k, v in local.regions : k => v if v.enabled
  }
}

# Route 53 Hosted Zone for global DNS
resource "aws_route53_zone" "main" {
  name = var.domain_name
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-dns-zone"
    Type = "global"
  })
}

# Health checks for each region
resource "aws_route53_health_check" "region_health" {
  for_each = local.enabled_regions
  
  fqdn                            = "${each.key}.${var.domain_name}"
  port                           = 443
  type                           = "HTTPS"
  resource_path                  = "/health"
  failure_threshold              = 3
  request_interval               = 30
  cloudwatch_alarm_region        = each.value.name
  cloudwatch_alarm_name          = "HealthCheck-${each.key}"
  insufficient_data_health_status = "Failure"
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-health-check-${each.key}"
    Region = each.value.name
  })
}

# Primary DNS records with health check routing
resource "aws_route53_record" "primary" {
  zone_id = aws_route53_zone.main.zone_id
  name    = var.domain_name
  type    = "A"
  
  set_identifier = "primary"
  
  failover_routing_policy {
    type = "PRIMARY"
  }
  
  health_check_id = aws_route53_health_check.region_health["primary"].id
  ttl             = 60
  
  records = [aws_eip.global_lb["primary"].public_ip]
}

# Secondary DNS records with failover routing
resource "aws_route53_record" "secondary" {
  for_each = {
    for k, v in local.enabled_regions : k => v if k != "primary"
  }
  
  zone_id = aws_route53_zone.main.zone_id
  name    = var.domain_name
  type    = "A"
  
  set_identifier = each.key
  
  failover_routing_policy {
    type = "SECONDARY"
  }
  
  health_check_id = aws_route53_health_check.region_health[each.key].id
  ttl             = 60
  
  records = [aws_eip.global_lb[each.key].public_ip]
}

# Regional DNS records for direct access
resource "aws_route53_record" "regional" {
  for_each = local.enabled_regions
  
  zone_id = aws_route53_zone.main.zone_id
  name    = "${each.key}.${var.domain_name}"
  type    = "A"
  ttl     = 300
  
  records = [aws_eip.global_lb[each.key].public_ip]
}

# Global load balancer (Application Load Balancer) for each region
resource "aws_lb" "global" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  name               = "${local.name_prefix}-global-alb-${each.key}"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.global_alb[each.key].id]
  subnets           = aws_subnet.public[each.key][*].id
  
  enable_deletion_protection     = true
  enable_cross_zone_load_balancing = true
  enable_http2                   = true
  enable_waf_fail_open          = false
  
  access_logs {
    bucket  = aws_s3_bucket.alb_logs[each.key].bucket
    prefix  = "global-alb"
    enabled = true
  }
  
  tags = merge(local.common_tags, {
    Name   = "${local.name_prefix}-global-alb-${each.key}"
    Region = each.value.name
    Type   = "global-load-balancer"
  })
}

# Elastic IPs for consistent global endpoints
resource "aws_eip" "global_lb" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  domain = "vpc"
  
  tags = merge(local.common_tags, {
    Name   = "${local.name_prefix}-global-eip-${each.key}"
    Region = each.value.name
  })
}

# WAF for global security
resource "aws_wafv2_web_acl" "global" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  name  = "${local.name_prefix}-global-waf-${each.key}"
  scope = "REGIONAL"
  
  default_action {
    allow {}
  }
  
  # Rate limiting rule
  rule {
    name     = "RateLimitRule"
    priority = 1
    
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
      metric_name                = "RateLimitRule"
      sampled_requests_enabled   = true
    }
  }
  
  # Geo-blocking rule (if needed)
  rule {
    name     = "GeoBlockRule"
    priority = 2
    
    action {
      block {}
    }
    
    statement {
      geo_match_statement {
        country_codes = var.blocked_countries
      }
    }
    
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "GeoBlockRule"
      sampled_requests_enabled   = true
    }
  }
  
  # AWS Managed Rules
  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 10
    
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
      metric_name                = "AWSManagedRulesCommonRuleSetMetric"
      sampled_requests_enabled   = true
    }
  }
  
  rule {
    name     = "AWSManagedRulesKnownBadInputsRuleSet"
    priority = 11
    
    override_action {
      none {}
    }
    
    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesKnownBadInputsRuleSet"
        vendor_name = "AWS"
      }
    }
    
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "AWSManagedRulesKnownBadInputsRuleSetMetric"
      sampled_requests_enabled   = true
    }
  }
  
  tags = merge(local.common_tags, {
    Name   = "${local.name_prefix}-global-waf-${each.key}"
    Region = each.value.name
  })
  
  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${local.name_prefix}GlobalWAF${each.key}"
    sampled_requests_enabled   = true
  }
}

# Associate WAF with ALB
resource "aws_wafv2_web_acl_association" "global" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  resource_arn = aws_lb.global[each.key].arn
  web_acl_arn  = aws_wafv2_web_acl.global[each.key].arn
}

# Global CloudFront distribution for edge caching
resource "aws_cloudfront_distribution" "global" {
  comment = "Global CDN for Nano-Banana App"
  
  # Multiple origins for multi-region failover
  dynamic "origin" {
    for_each = local.enabled_regions
    content {
      domain_name = aws_lb.global[origin.key].dns_name
      origin_id   = "ALB-${origin.key}"
      
      custom_origin_config {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "https-only"
        origin_ssl_protocols   = ["TLSv1.2"]
      }
      
      # Health check for origin
      origin_shield {
        enabled              = true
        origin_shield_region = origin.value.name
      }
    }
  }
  
  # Origin groups for automatic failover
  origin_group {
    origin_id = "primary-group"
    
    failover_criteria {
      status_codes = [403, 404, 500, 502, 503, 504]
    }
    
    dynamic "member" {
      for_each = local.enabled_regions
      content {
        origin_id = "ALB-${member.key}"
      }
    }
  }
  
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"
  
  # Global distribution
  aliases = [var.domain_name, "www.${var.domain_name}"]
  
  default_cache_behavior {
    allowed_methods        = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods         = ["GET", "HEAD", "OPTIONS"]
    target_origin_id       = "primary-group"
    compress               = true
    viewer_protocol_policy = "redirect-to-https"
    
    forwarded_values {
      query_string = true
      headers      = ["Authorization", "CloudFront-Forwarded-Proto", "Host"]
      
      cookies {
        forward = "all"
      }
    }
    
    min_ttl     = 0
    default_ttl = 300
    max_ttl     = 86400
  }
  
  # Cache behavior for API endpoints
  ordered_cache_behavior {
    path_pattern     = "/api/*"
    allowed_methods  = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods   = ["GET", "HEAD", "OPTIONS"]
    target_origin_id = "primary-group"
    compress         = true
    
    viewer_protocol_policy = "https-only"
    
    forwarded_values {
      query_string = true
      headers      = ["*"]
      
      cookies {
        forward = "all"
      }
    }
    
    min_ttl     = 0
    default_ttl = 0
    max_ttl     = 0
  }
  
  # Cache behavior for static assets
  ordered_cache_behavior {
    path_pattern     = "/assets/*"
    allowed_methods  = ["GET", "HEAD", "OPTIONS"]
    cached_methods   = ["GET", "HEAD", "OPTIONS"]
    target_origin_id = "primary-group"
    compress         = true
    
    viewer_protocol_policy = "redirect-to-https"
    
    forwarded_values {
      query_string = false
      
      cookies {
        forward = "none"
      }
    }
    
    min_ttl     = 86400
    default_ttl = 2592000  # 30 days
    max_ttl     = 31536000 # 1 year
  }
  
  price_class = "PriceClass_All"  # Global distribution
  
  restrictions {
    geo_restriction {
      restriction_type = "blacklist"
      locations        = var.blocked_countries
    }
  }
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-global-cdn"
    Type = "global-distribution"
  })
  
  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate.global.arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
  
  # Custom error pages
  custom_error_response {
    error_code         = 404
    response_code      = 200
    response_page_path = "/index.html"
  }
  
  custom_error_response {
    error_code         = 403
    response_code      = 200
    response_page_path = "/index.html"
  }
  
  # Logging
  logging_config {
    bucket          = aws_s3_bucket.cloudfront_logs.bucket_domain_name
    prefix          = "cloudfront-logs/"
    include_cookies = false
  }
  
  # Real-time logs for monitoring
  realtime_log_config_arn = aws_cloudfront_realtime_log_config.main.arn
  
  depends_on = [
    aws_acm_certificate_validation.global,
  ]
}

# Real-time logging configuration
resource "aws_cloudfront_realtime_log_config" "main" {
  name          = "${var.project_name}-realtime-logs"
  endpoint_type = "Kinesis"
  
  fields = [
    "timestamp",
    "c-ip",
    "sc-status",
    "cs-method",
    "cs-uri-stem",
    "cs-bytes",
    "sc-bytes",
    "time-taken",
    "cs-user-agent",
    "cs-referer",
    "x-forwarded-for",
    "x-edge-location",
    "x-edge-request-id",
  ]
  
  kinesis_stream_config {
    role_arn   = aws_iam_role.cloudfront_realtime_logs.arn
    stream_arn = aws_kinesis_stream.cloudfront_logs.arn
  }
}

# Kinesis stream for real-time logs
resource "aws_kinesis_stream" "cloudfront_logs" {
  name             = "${var.project_name}-cloudfront-logs"
  shard_count      = 2
  retention_period = 24
  
  shard_level_metrics = [
    "IncomingRecords",
    "OutgoingRecords",
  ]
  
  stream_mode_details {
    stream_mode = "PROVISIONED"
  }
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-cloudfront-logs"
  })
}

# Global SSL certificate
resource "aws_acm_certificate" "global" {
  provider = aws.us_east_1  # CloudFront requires certificates in us-east-1
  
  domain_name               = var.domain_name
  subject_alternative_names = ["*.${var.domain_name}"]
  validation_method         = "DNS"
  
  lifecycle {
    create_before_destroy = true
  }
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-global-cert"
  })
}

# Certificate validation
resource "aws_route53_record" "cert_validation" {
  provider = aws.us_east_1
  
  for_each = {
    for dvo in aws_acm_certificate.global.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  }
  
  allow_overwrite = true
  name            = each.value.name
  records         = [each.value.record]
  ttl             = 60
  type            = each.value.type
  zone_id         = aws_route53_zone.main.zone_id
}

resource "aws_acm_certificate_validation" "global" {
  provider = aws.us_east_1
  
  certificate_arn         = aws_acm_certificate.global.arn
  validation_record_fqdns = [for record in aws_route53_record.cert_validation : record.fqdn]
  
  timeouts {
    create = "5m"
  }
}

# Regional SSL certificates
resource "aws_acm_certificate" "regional" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  domain_name               = "${each.key}.${var.domain_name}"
  subject_alternative_names = ["*.${each.key}.${var.domain_name}"]
  validation_method         = "DNS"
  
  lifecycle {
    create_before_destroy = true
  }
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-regional-cert-${each.key}"
    Region = each.value.name
  })
}

# S3 buckets for logs (per region)
resource "aws_s3_bucket" "alb_logs" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  bucket = "${var.project_name}-alb-logs-${each.key}-${random_id.bucket_suffix.hex}"
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-alb-logs-${each.key}"
    Region = each.value.name
  })
}

resource "aws_s3_bucket" "cloudfront_logs" {
  bucket = "${var.project_name}-cloudfront-logs-${random_id.bucket_suffix.hex}"
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-cloudfront-logs"
    Type = "global-logs"
  })
}

# Random suffix for bucket names
resource "random_id" "bucket_suffix" {
  byte_length = 4
}

# S3 bucket policies for ALB logs
resource "aws_s3_bucket_policy" "alb_logs" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  bucket = aws_s3_bucket.alb_logs[each.key].id
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Principal = {
          AWS = data.aws_elb_service_account.main[each.key].arn
        }
        Action   = "s3:PutObject"
        Resource = "${aws_s3_bucket.alb_logs[each.key].arn}/*"
      },
      {
        Effect = "Allow"
        Principal = {
          Service = "delivery.logs.amazonaws.com"
        }
        Action   = "s3:PutObject"
        Resource = "${aws_s3_bucket.alb_logs[each.key].arn}/*"
      }
    ]
  })
}

# Data sources for ELB service accounts
data "aws_elb_service_account" "main" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
}

# Cross-region replication for databases
resource "aws_rds_cluster" "global" {
  count = var.enable_global_database ? 1 : 0
  
  global_cluster_identifier = "${var.project_name}-global-cluster"
  engine                    = "aurora-postgresql"
  engine_mode               = "global"
  engine_version            = "13.7"
  database_name             = var.project_name
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-global-database"
    Type = "global-database"
  })
}

# Regional database clusters
resource "aws_rds_cluster" "regional" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  cluster_identifier      = "${var.project_name}-${each.key}-cluster"
  engine                  = "aurora-postgresql"
  engine_version          = "13.7"
  database_name           = var.project_name
  master_username         = var.db_username
  manage_master_user_password = true
  
  global_cluster_identifier = var.enable_global_database ? aws_rds_cluster.global[0].global_cluster_identifier : null
  
  db_subnet_group_name   = aws_db_subnet_group.main[each.key].name
  vpc_security_group_ids = [aws_security_group.database[each.key].id]
  
  backup_retention_period = 35
  preferred_backup_window = "03:00-04:00"
  preferred_maintenance_window = "sun:04:00-sun:05:00"
  
  enabled_cloudwatch_logs_exports = ["postgresql"]
  
  deletion_protection = true
  skip_final_snapshot = false
  final_snapshot_identifier = "${var.project_name}-${each.key}-final-snapshot-${formatdate("YYYY-MM-DD-hhmm", timestamp())}"
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-database-${each.key}"
    Region = each.value.name
    Type   = "regional-database"
  })
}

# Regional database instances
resource "aws_rds_cluster_instance" "regional" {
  for_each = {
    for pair in setproduct(keys(local.enabled_regions), range(2)) : 
    "${pair[0]}-${pair[1]}" => {
      region = pair[0]
      index  = pair[1]
    }
  }
  
  provider = aws.region[each.value.region]
  
  identifier         = "${var.project_name}-${each.value.region}-${each.value.index}"
  cluster_identifier = aws_rds_cluster.regional[each.value.region].id
  instance_class     = var.db_instance_class
  engine             = aws_rds_cluster.regional[each.value.region].engine
  engine_version     = aws_rds_cluster.regional[each.value.region].engine_version
  
  performance_insights_enabled = true
  monitoring_interval         = 60
  monitoring_role_arn        = aws_iam_role.rds_enhanced_monitoring[each.value.region].arn
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-db-instance-${each.value.region}-${each.value.index}"
    Region = local.enabled_regions[each.value.region].name
  })
}

# Cross-region Redis replication
resource "aws_elasticache_global_replication_group" "main" {
  count = var.enable_global_cache ? 1 : 0
  
  global_replication_group_id_suffix = var.project_name
  primary_replication_group_id       = aws_elasticache_replication_group.primary[0].id
  
  global_replication_group_description = "Global Redis for ${var.project_name}"
}

resource "aws_elasticache_replication_group" "primary" {
  count = var.enable_global_cache ? 1 : 0
  
  provider = aws.primary
  
  replication_group_id       = "${var.project_name}-redis-primary"
  description                = "Primary Redis cluster"
  
  node_type            = var.redis_node_type
  port                 = 6379
  parameter_group_name = "default.redis7"
  
  num_cache_clusters = 2
  
  subnet_group_name  = aws_elasticache_subnet_group.main["primary"].name
  security_group_ids = [aws_security_group.redis["primary"].id]
  
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  auth_token                 = var.redis_auth_token
  
  log_delivery_configuration {
    destination      = aws_cloudwatch_log_group.redis["primary"].name
    destination_type = "cloudwatch-logs"
    log_format       = "text"
    log_type         = "slow-log"
  }
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-redis-primary"
    Region = local.regions.primary.name
    Type   = "primary-cache"
  })
}

# Regional Redis clusters
resource "aws_elasticache_replication_group" "regional" {
  for_each = {
    for k, v in local.enabled_regions : k => v if k != "primary" && var.enable_global_cache
  }
  
  provider = aws.region[each.key]
  
  replication_group_id       = "${var.project_name}-redis-${each.key}"
  description                = "Regional Redis cluster for ${each.key}"
  
  node_type            = var.redis_node_type
  port                 = 6379
  parameter_group_name = "default.redis7"
  
  num_cache_clusters = 1
  
  global_replication_group_id = var.enable_global_cache ? aws_elasticache_global_replication_group.main[0].global_replication_group_id : null
  
  subnet_group_name  = aws_elasticache_subnet_group.main[each.key].name
  security_group_ids = [aws_security_group.redis[each.key].id]
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-redis-${each.key}"
    Region = each.value.name
    Type   = "regional-cache"
  })
}

# Global monitoring and alerting
resource "aws_cloudwatch_composite_alarm" "global_health" {
  alarm_name        = "${var.project_name}-global-health"
  alarm_description = "Global health check for all regions"
  
  alarm_rule = join(" OR ", [
    for k, v in local.enabled_regions :
    "ALARM(${aws_cloudwatch_metric_alarm.region_health[k].alarm_name})"
  ])
  
  actions_enabled = true
  alarm_actions   = [aws_sns_topic.global_alerts.arn]
  ok_actions      = [aws_sns_topic.global_alerts.arn]
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-global-health-alarm"
    Type = "global-monitoring"
  })
}

# Regional health alarms
resource "aws_cloudwatch_metric_alarm" "region_health" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  alarm_name          = "${var.project_name}-${each.key}-health"
  comparison_operator = "LessThanThreshold"
  evaluation_periods  = "2"
  metric_name         = "HealthyHostCount"
  namespace           = "AWS/ApplicationELB"
  period              = "60"
  statistic           = "Average"
  threshold           = "1"
  alarm_description   = "This metric monitors healthy hosts in ${each.key}"
  alarm_actions       = [aws_sns_topic.regional_alerts[each.key].arn]
  
  dimensions = {
    LoadBalancer = aws_lb.global[each.key].arn_suffix
  }
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-${each.key}-health-alarm"
    Region = each.value.name
  })
}

# SNS topics for global alerts
resource "aws_sns_topic" "global_alerts" {
  name = "${var.project_name}-global-alerts"
  
  tags = merge(local.common_tags, {
    Name = "${var.project_name}-global-alerts"
    Type = "global-monitoring"
  })
}

resource "aws_sns_topic" "regional_alerts" {
  for_each = local.enabled_regions
  
  provider = aws.region[each.key]
  
  name = "${var.project_name}-${each.key}-alerts"
  
  tags = merge(local.common_tags, {
    Name   = "${var.project_name}-${each.key}-alerts"
    Region = each.value.name
  })
}