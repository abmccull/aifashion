const swaggerJSDoc = require('swagger-jsdoc');
const config = require('./environment');

/**
 * Comprehensive OpenAPI 3.0 Configuration for Nano-Banana AI Try-On API
 * Enterprise-grade API documentation with interactive testing
 */
const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Nano-Banana AI Try-On API',
    version: '1.0.0',
    description: `
      # Enterprise-grade AI Fashion Try-On Platform API
      
      A high-performance virtual fitting room platform that enables users to try on garments using AI technology.
      
      ## Features
      - **<100ms API Response Time**: Optimized for lightning-fast performance
      - **10K+ Requests/Second**: Horizontally scalable architecture
      - **99.9% Uptime**: Enterprise-grade reliability
      - **Real-time Try-On**: Advanced AI processing with <2s generation times
      - **Smart Caching**: Redis-powered intelligent caching system
      - **Audit Logging**: Comprehensive activity tracking
      - **Rate Limiting**: Tiered limits based on subscription level
      
      ## Authentication
      All protected endpoints require a valid JWT token in the Authorization header:
      \`Authorization: Bearer <your-token>\`
      
      ## Rate Limits
      - **Free Tier**: 1000 requests/hour
      - **Pro Tier**: 10,000 requests/hour  
      - **Enterprise Tier**: Unlimited with custom SLA
      
      ## Error Handling
      The API uses conventional HTTP response codes and returns detailed error messages in JSON format.
    `,
    contact: {
      name: 'Nano-Banana API Support',
      email: 'api-support@nano-banana.com',
      url: 'https://docs.nano-banana.com'
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT'
    },
    termsOfService: 'https://nano-banana.com/terms'
  },
  servers: [
    {
      url: config.NODE_ENV === 'production' ? 'https://api.nano-banana.com' : `http://localhost:${config.PORT}`,
      description: config.NODE_ENV === 'production' ? 'Production Server' : 'Development Server'
    },
    {
      url: 'https://staging-api.nano-banana.com',
      description: 'Staging Server'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT token for authenticated requests'
      },
      apiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
        description: 'API key for service-to-service authentication'
      }
    },
    parameters: {
      userIdParam: {
        name: 'userId',
        in: 'path',
        required: true,
        schema: {
          type: 'string',
          format: 'uuid'
        },
        description: 'Unique user identifier'
      },
      paginationLimit: {
        name: 'limit',
        in: 'query',
        schema: {
          type: 'integer',
          minimum: 1,
          maximum: 100,
          default: 20
        },
        description: 'Number of items to return (1-100)'
      },
      paginationOffset: {
        name: 'offset',
        in: 'query',
        schema: {
          type: 'integer',
          minimum: 0,
          default: 0
        },
        description: 'Number of items to skip'
      },
      sortParam: {
        name: 'sort',
        in: 'query',
        schema: {
          type: 'string',
          enum: ['created_at', '-created_at', 'name', '-name', 'popularity', '-popularity']
        },
        description: 'Sort field and direction (prefix with - for descending)'
      }
    },
    responses: {
      UnauthorizedError: {
        description: 'Authentication required',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: {
                  type: 'string',
                  example: 'Unauthorized'
                },
                message: {
                  type: 'string',
                  example: 'Valid JWT token required'
                },
                code: {
                  type: 'string',
                  example: 'AUTH_REQUIRED'
                }
              }
            }
          }
        }
      },
      ForbiddenError: {
        description: 'Insufficient permissions',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: {
                  type: 'string',
                  example: 'Forbidden'
                },
                message: {
                  type: 'string',
                  example: 'Insufficient permissions for this resource'
                },
                code: {
                  type: 'string',
                  example: 'INSUFFICIENT_PERMISSIONS'
                }
              }
            }
          }
        }
      },
      NotFoundError: {
        description: 'Resource not found',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: {
                  type: 'string',
                  example: 'Not Found'
                },
                message: {
                  type: 'string',
                  example: 'The requested resource was not found'
                },
                code: {
                  type: 'string',
                  example: 'RESOURCE_NOT_FOUND'
                }
              }
            }
          }
        }
      },
      ValidationError: {
        description: 'Validation error',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: {
                  type: 'string',
                  example: 'Validation Error'
                },
                message: {
                  type: 'string',
                  example: 'Request validation failed'
                },
                details: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: {
                        type: 'string',
                        example: 'email'
                      },
                      message: {
                        type: 'string',
                        example: 'Valid email address required'
                      }
                    }
                  }
                },
                code: {
                  type: 'string',
                  example: 'VALIDATION_FAILED'
                }
              }
            }
          }
        }
      },
      RateLimitError: {
        description: 'Rate limit exceeded',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: {
                  type: 'string',
                  example: 'Rate Limit Exceeded'
                },
                message: {
                  type: 'string',
                  example: 'API rate limit exceeded. Please try again later.'
                },
                retryAfter: {
                  type: 'integer',
                  example: 3600,
                  description: 'Seconds until rate limit resets'
                },
                limit: {
                  type: 'integer',
                  example: 1000,
                  description: 'Current rate limit'
                },
                remaining: {
                  type: 'integer',
                  example: 0,
                  description: 'Remaining requests in current window'
                },
                code: {
                  type: 'string',
                  example: 'RATE_LIMIT_EXCEEDED'
                }
              }
            }
          }
        }
      },
      ServerError: {
        description: 'Internal server error',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                error: {
                  type: 'string',
                  example: 'Internal Server Error'
                },
                message: {
                  type: 'string',
                  example: 'An unexpected error occurred'
                },
                requestId: {
                  type: 'string',
                  format: 'uuid',
                  example: '123e4567-e89b-12d3-a456-426614174000',
                  description: 'Unique request identifier for debugging'
                },
                code: {
                  type: 'string',
                  example: 'INTERNAL_ERROR'
                }
              }
            }
          }
        }
      }
    },
    schemas: {
      User: {
        type: 'object',
        required: ['id', 'email', 'created_at'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique user identifier'
          },
          email: {
            type: 'string',
            format: 'email',
            description: 'User email address'
          },
          name: {
            type: 'string',
            description: 'User display name'
          },
          profile_image: {
            type: 'string',
            format: 'uri',
            description: 'URL to user profile image'
          },
          subscription_tier: {
            type: 'string',
            enum: ['free', 'pro', 'enterprise'],
            description: 'User subscription level'
          },
          created_at: {
            type: 'string',
            format: 'date-time',
            description: 'Account creation timestamp'
          },
          updated_at: {
            type: 'string',
            format: 'date-time',
            description: 'Last update timestamp'
          }
        }
      },
      Garment: {
        type: 'object',
        required: ['id', 'name', 'category', 'image_url'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique garment identifier'
          },
          name: {
            type: 'string',
            description: 'Garment name'
          },
          description: {
            type: 'string',
            description: 'Detailed garment description'
          },
          category: {
            type: 'string',
            enum: ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessories'],
            description: 'Garment category'
          },
          subcategory: {
            type: 'string',
            description: 'Specific garment type within category'
          },
          brand: {
            type: 'string',
            description: 'Brand name'
          },
          price: {
            type: 'number',
            format: 'float',
            minimum: 0,
            description: 'Price in USD'
          },
          currency: {
            type: 'string',
            enum: ['USD', 'EUR', 'GBP'],
            default: 'USD'
          },
          sizes: {
            type: 'array',
            items: {
              type: 'string',
              enum: ['XS', 'S', 'M', 'L', 'XL', 'XXL']
            },
            description: 'Available sizes'
          },
          colors: {
            type: 'array',
            items: {
              type: 'string'
            },
            description: 'Available colors'
          },
          image_url: {
            type: 'string',
            format: 'uri',
            description: 'Primary garment image URL'
          },
          additional_images: {
            type: 'array',
            items: {
              type: 'string',
              format: 'uri'
            },
            description: 'Additional garment images'
          },
          tags: {
            type: 'array',
            items: {
              type: 'string'
            },
            description: 'Search tags'
          },
          material: {
            type: 'string',
            description: 'Fabric material'
          },
          care_instructions: {
            type: 'string',
            description: 'Care and washing instructions'
          },
          is_active: {
            type: 'boolean',
            default: true,
            description: 'Whether garment is available for try-on'
          },
          created_at: {
            type: 'string',
            format: 'date-time'
          },
          updated_at: {
            type: 'string',
            format: 'date-time'
          }
        }
      },
      TryOnRequest: {
        type: 'object',
        required: ['user_image', 'garment_id'],
        properties: {
          user_image: {
            type: 'string',
            format: 'binary',
            description: 'User photo for try-on (multipart/form-data)'
          },
          garment_id: {
            type: 'string',
            format: 'uuid',
            description: 'ID of garment to try on'
          },
          options: {
            type: 'object',
            properties: {
              fit_preference: {
                type: 'string',
                enum: ['tight', 'regular', 'loose'],
                default: 'regular'
              },
              pose_adjustment: {
                type: 'boolean',
                default: true,
                description: 'Whether to adjust pose for better fit'
              },
              background_removal: {
                type: 'boolean',
                default: true,
                description: 'Remove original background'
              },
              lighting_adjustment: {
                type: 'boolean',
                default: true,
                description: 'Adjust lighting to match garment'
              }
            }
          }
        }
      },
      TryOnResult: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique result identifier'
          },
          status: {
            type: 'string',
            enum: ['pending', 'processing', 'completed', 'failed'],
            description: 'Processing status'
          },
          result_url: {
            type: 'string',
            format: 'uri',
            description: 'URL to generated try-on image'
          },
          thumbnail_url: {
            type: 'string',
            format: 'uri',
            description: 'URL to result thumbnail'
          },
          processing_time: {
            type: 'number',
            description: 'Processing time in milliseconds'
          },
          confidence_score: {
            type: 'number',
            minimum: 0,
            maximum: 1,
            description: 'AI confidence in result quality'
          },
          metadata: {
            type: 'object',
            properties: {
              user_id: {
                type: 'string',
                format: 'uuid'
              },
              garment_id: {
                type: 'string',
                format: 'uuid'
              },
              original_image_url: {
                type: 'string',
                format: 'uri'
              },
              options_used: {
                type: 'object'
              }
            }
          },
          created_at: {
            type: 'string',
            format: 'date-time'
          },
          completed_at: {
            type: 'string',
            format: 'date-time'
          }
        }
      },
      HealthCheck: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['healthy', 'degraded', 'unhealthy']
          },
          timestamp: {
            type: 'string',
            format: 'date-time'
          },
          uptime: {
            type: 'number',
            description: 'Server uptime in seconds'
          },
          version: {
            type: 'string',
            example: '1.0.0'
          },
          environment: {
            type: 'string',
            enum: ['development', 'staging', 'production']
          },
          services: {
            type: 'object',
            properties: {
              database: {
                type: 'object',
                properties: {
                  status: { type: 'string' },
                  responseTime: { type: 'number' }
                }
              },
              cache: {
                type: 'object',
                properties: {
                  status: { type: 'string' },
                  responseTime: { type: 'number' },
                  hitRate: { type: 'string' }
                }
              },
              queue: {
                type: 'object',
                properties: {
                  status: { type: 'string' },
                  activeJobs: { type: 'number' },
                  waitingJobs: { type: 'number' }
                }
              },
              ai_service: {
                type: 'object',
                properties: {
                  status: { type: 'string' },
                  responseTime: { type: 'number' }
                }
              }
            }
          }
        }
      },
      MetricsResponse: {
        type: 'object',
        properties: {
          timestamp: {
            type: 'string',
            format: 'date-time'
          },
          performance: {
            type: 'object',
            properties: {
              averageResponseTime: { type: 'number' },
              p95ResponseTime: { type: 'number' },
              p99ResponseTime: { type: 'number' },
              requestsPerSecond: { type: 'number' },
              errorRate: { type: 'number' }
            }
          },
          cache: {
            type: 'object',
            properties: {
              hitRate: { type: 'number' },
              totalRequests: { type: 'number' }
            }
          },
          system: {
            type: 'object',
            properties: {
              cpuUsage: { type: 'number' },
              memoryUsage: { type: 'number' },
              diskUsage: { type: 'number' }
            }
          }
        }
      }
    }
  },
  tags: [
    {
      name: 'Authentication',
      description: 'User authentication and authorization endpoints'
    },
    {
      name: 'Users',
      description: 'User profile management'
    },
    {
      name: 'Wardrobe',
      description: 'User wardrobe and garment management'
    },
    {
      name: 'Try-On',
      description: 'AI-powered virtual try-on functionality'
    },
    {
      name: 'Renders',
      description: 'Try-on result management and history'
    },
    {
      name: 'Images',
      description: 'Image upload and processing'
    },
    {
      name: 'Health',
      description: 'System health and monitoring endpoints'
    },
    {
      name: 'Analytics',
      description: 'Performance metrics and analytics'
    }
  ]
};

const options = {
  definition: swaggerDefinition,
  apis: [
    './src/routes/*.js',
    './src/middleware/*.js',
    './src/models/*.js'
  ]
};

const swaggerSpec = swaggerJSDoc(options);

module.exports = {
  swaggerSpec,
  swaggerDefinition,
  swaggerUIOptions: {
    customCss: `
      .swagger-ui .topbar { display: none; }
      .swagger-ui .info { margin: 20px 0; }
      .swagger-ui .scheme-container { background: #f8f9fa; padding: 20px; margin: 20px 0; border-radius: 8px; }
      .swagger-ui .info .title { color: #2c3e50; font-size: 36px; margin: 0 0 10px 0; }
      .swagger-ui .info .description { font-size: 14px; line-height: 1.6; }
      .swagger-ui .operation-summary { font-weight: 600; }
      .swagger-ui .opblock.opblock-get .opblock-summary { background: rgba(97, 175, 254, .1); }
      .swagger-ui .opblock.opblock-post .opblock-summary { background: rgba(73, 204, 144, .1); }
      .swagger-ui .opblock.opblock-put .opblock-summary { background: rgba(252, 161, 48, .1); }
      .swagger-ui .opblock.opblock-delete .opblock-summary { background: rgba(249, 62, 62, .1); }
    `,
    customSiteTitle: 'Nano-Banana AI Try-On API Documentation',
    customfavIcon: '/api/favicon.ico',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'none',
      filter: true,
      showRequestHeaders: true,
      tryItOutEnabled: true,
      requestInterceptor: (req) => {
        // Add request tracing headers
        req.headers['X-Request-ID'] = Math.random().toString(36).substring(7);
        req.headers['X-Trace-ID'] = Math.random().toString(36).substring(7);
        return req;
      }
    }
  }
};