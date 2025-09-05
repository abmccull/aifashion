# Multi-Region Provider Configuration for Nano-Banana App
# Configures AWS providers for each region with proper aliases

# Primary region provider (us-east-1)
provider "aws" {
  alias  = "primary"
  region = "us-east-1"
  
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Region      = "us-east-1"
      Priority    = "primary"
    }
  }
}

# Secondary region provider (us-west-2)
provider "aws" {
  alias  = "secondary"
  region = "us-west-2"
  
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Region      = "us-west-2"
      Priority    = "secondary"
    }
  }
}

# Tertiary region provider (eu-west-1)
provider "aws" {
  alias  = "tertiary"
  region = "eu-west-1"
  
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Region      = "eu-west-1"
      Priority    = "tertiary"
    }
  }
}

# Asia region provider (ap-southeast-1)
provider "aws" {
  alias  = "asia"
  region = "ap-southeast-1"
  
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Region      = "ap-southeast-1"
      Priority    = "quaternary"
    }
  }
}

# US East 1 provider for CloudFront (required)
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Region      = "us-east-1"
      Purpose     = "cloudfront-certificates"
    }
  }
}

# Dynamic providers for each enabled region
provider "aws" {
  for_each = local.enabled_regions
  alias    = "region_${each.key}"
  region   = each.value.name
  
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
      Region      = each.value.name
      Priority    = each.value.priority
    }
  }
}

# Terraform configuration with required providers
terraform {
  required_version = ">= 1.5"
  
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      version               = "~> 5.0"
      configuration_aliases = [
        aws.primary,
        aws.secondary,
        aws.tertiary,
        aws.asia,
        aws.us_east_1,
      ]
    }
    
    random = {
      source  = "hashicorp/random"
      version = "~> 3.1"
    }
    
    time = {
      source  = "hashicorp/time"
      version = "~> 0.9"
    }
  }
  
  # Backend configuration for state management
  backend "s3" {
    bucket         = "nano-banana-terraform-state-global"
    key            = "global/terraform.tfstate"
    region         = "us-east-1"
    encrypt        = true
    dynamodb_table = "nano-banana-terraform-locks-global"
    
    # Cross-region replication for state backup
    versioning = true
  }
}

# Additional variables for multi-region configuration
variable "enable_tertiary_region" {
  description = "Enable tertiary region (eu-west-1)"
  type        = bool
  default     = true
}

variable "enable_asia_region" {
  description = "Enable Asia region (ap-southeast-1)"
  type        = bool
  default     = false
}

variable "enable_global_database" {
  description = "Enable Aurora Global Database"
  type        = bool
  default     = true
}

variable "enable_global_cache" {
  description = "Enable ElastiCache Global Replication"
  type        = bool
  default     = true
}

variable "blocked_countries" {
  description = "List of country codes to block"
  type        = list(string)
  default     = []
}

variable "db_username" {
  description = "Database master username"
  type        = string
  default     = "nano_banana_admin"
}

variable "redis_auth_token" {
  description = "Redis authentication token"
  type        = string
  sensitive   = true
  default     = null
}

# Regional data sources
data "aws_region" "primary" {
  provider = aws.primary
}

data "aws_region" "secondary" {
  provider = aws.secondary
}

data "aws_region" "tertiary" {
  provider = aws.tertiary
}

data "aws_region" "asia" {
  provider = aws.asia
}

data "aws_caller_identity" "primary" {
  provider = aws.primary
}

data "aws_caller_identity" "secondary" {
  provider = aws.secondary
}

data "aws_caller_identity" "tertiary" {
  provider = aws.tertiary
}

data "aws_caller_identity" "asia" {
  provider = aws.asia
}

# Availability zones for each region
data "aws_availability_zones" "primary" {
  provider = aws.primary
  state    = "available"
}

data "aws_availability_zones" "secondary" {
  provider = aws.secondary
  state    = "available"
}

data "aws_availability_zones" "tertiary" {
  provider = aws.tertiary
  state    = "available"
}

data "aws_availability_zones" "asia" {
  provider = aws.asia
  state    = "available"
}

# Regional networking configuration
locals {
  regional_configs = {
    primary = {
      vpc_cidr = "10.0.0.0/16"
      public_subnets = [
        "10.0.1.0/24",
        "10.0.2.0/24",
        "10.0.3.0/24"
      ]
      private_subnets = [
        "10.0.11.0/24",
        "10.0.12.0/24",
        "10.0.13.0/24"
      ]
      database_subnets = [
        "10.0.21.0/24",
        "10.0.22.0/24",
        "10.0.23.0/24"
      ]
    }
    
    secondary = {
      vpc_cidr = "10.1.0.0/16"
      public_subnets = [
        "10.1.1.0/24",
        "10.1.2.0/24",
        "10.1.3.0/24"
      ]
      private_subnets = [
        "10.1.11.0/24",
        "10.1.12.0/24",
        "10.1.13.0/24"
      ]
      database_subnets = [
        "10.1.21.0/24",
        "10.1.22.0/24",
        "10.1.23.0/24"
      ]
    }
    
    tertiary = {
      vpc_cidr = "10.2.0.0/16"
      public_subnets = [
        "10.2.1.0/24",
        "10.2.2.0/24",
        "10.2.3.0/24"
      ]
      private_subnets = [
        "10.2.11.0/24",
        "10.2.12.0/24",
        "10.2.13.0/24"
      ]
      database_subnets = [
        "10.2.21.0/24",
        "10.2.22.0/24",
        "10.2.23.0/24"
      ]
    }
    
    asia = {
      vpc_cidr = "10.3.0.0/16"
      public_subnets = [
        "10.3.1.0/24",
        "10.3.2.0/24",
        "10.3.3.0/24"
      ]
      private_subnets = [
        "10.3.11.0/24",
        "10.3.12.0/24",
        "10.3.13.0/24"
      ]
      database_subnets = [
        "10.3.21.0/24",
        "10.3.22.0/24",
        "10.3.23.0/24"
      ]
    }
  }
  
  # Get configuration for enabled regions only
  enabled_regional_configs = {
    for k, v in local.regional_configs : k => v 
    if lookup(local.enabled_regions, k, null) != null
  }
}

# Output the regional configurations
output "regional_configurations" {
  description = "Configuration for each enabled region"
  value = {
    for k, v in local.enabled_regions : k => {
      region_name = v.name
      priority    = v.priority
      vpc_cidr    = local.enabled_regional_configs[k].vpc_cidr
      azs         = length(data.aws_availability_zones.primary.names) # This would need to be dynamic per region
    }
  }
}

# Global outputs
output "global_domain" {
  description = "Global domain name"
  value       = var.domain_name
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID"
  value       = aws_cloudfront_distribution.global.id
}

output "cloudfront_distribution_domain" {
  description = "CloudFront distribution domain name"
  value       = aws_cloudfront_distribution.global.domain_name
}

output "regional_endpoints" {
  description = "Regional API endpoints"
  value = {
    for k, v in local.enabled_regions : k => "https://${k}.${var.domain_name}"
  }
}

output "route53_zone_id" {
  description = "Route 53 hosted zone ID"
  value       = aws_route53_zone.main.zone_id
}

output "route53_name_servers" {
  description = "Route 53 name servers"
  value       = aws_route53_zone.main.name_servers
}