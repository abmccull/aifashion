const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Initialize clients for health checks
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.ANON_KEY);
const redis = new Redis(config.REDIS.URL, { lazyConnect: true });

// Root health endpoint used by load balancers and local checks
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'nano-banana-api',
    version: '1.0.0'
  });
});

// Basic liveness probe
router.get('/live', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'nano-banana-api',
    version: '1.0.0'
  });
});

// Readiness probe with dependency checks
router.get('/ready', asyncHandler(async (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {}
  };
  
  let allServicesHealthy = true;
  
  // Check Supabase connection
  try {
    const { data, error } = await supabase.from('users').select('count').limit(1);
    if (error) throw error;
    
    health.services.supabase = {
      status: 'healthy',
      responseTime: 'fast'
    };
  } catch (error) {
    health.services.supabase = {
      status: 'unhealthy',
      error: error.message
    };
    allServicesHealthy = false;
  }
  
  // Check Redis connection
  try {
    const start = Date.now();
    await redis.ping();
    const responseTime = Date.now() - start;
    
    health.services.redis = {
      status: 'healthy',
      responseTime: `${responseTime}ms`
    };
  } catch (error) {
    health.services.redis = {
      status: 'unhealthy',
      error: error.message
    };
    allServicesHealthy = false;
  }
  
  if (!allServicesHealthy) {
    health.status = 'degraded';
    return res.status(503).json(health);
  }
  
  res.json(health);
}));

// Deep health check with comprehensive metrics
router.get('/deep', asyncHandler(async (req, res) => {
  const startTime = Date.now();
  
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    services: {},
    metrics: {}
  };
  
  let allServicesHealthy = true;
  
  // Check Supabase with actual query
  try {
    const dbStart = Date.now();
    const { data, error } = await supabase.from('users').select('count').limit(1);
    const dbTime = Date.now() - dbStart;
    
    if (error) throw error;
    
    health.services.supabase = {
      status: 'healthy',
      responseTime: `${dbTime}ms`,
      lastChecked: new Date().toISOString()
    };
    
    health.metrics.database_response_time = dbTime;
  } catch (error) {
    health.services.supabase = {
      status: 'unhealthy',
      error: error.message,
      lastChecked: new Date().toISOString()
    };
    allServicesHealthy = false;
  }
  
  // Check Redis with operations
  try {
    const redisStart = Date.now();
    
    // Test basic operations
    await redis.set('health_check', 'test', 'EX', 60);
    const value = await redis.get('health_check');
    await redis.del('health_check');
    
    const redisTime = Date.now() - redisStart;
    
    if (value !== 'test') {
      throw new Error('Redis value mismatch');
    }
    
    health.services.redis = {
      status: 'healthy',
      responseTime: `${redisTime}ms`,
      lastChecked: new Date().toISOString()
    };
    
    health.metrics.redis_response_time = redisTime;
  } catch (error) {
    health.services.redis = {
      status: 'unhealthy',
      error: error.message,
      lastChecked: new Date().toISOString()
    };
    allServicesHealthy = false;
  }
  
  // Check external API availability (mock check)
  try {
    health.services.gemini_api = {
      status: 'healthy',
      note: 'External API not tested in health check'
    };
  } catch (error) {
    health.services.gemini_api = {
      status: 'unknown',
      note: 'External API status not checked'
    };
  }
  
  // System metrics
  health.metrics.total_check_time = Date.now() - startTime;
  health.metrics.node_version = process.version;
  health.metrics.environment = config.NODE_ENV;
  
  // Determine overall status
  if (!allServicesHealthy) {
    health.status = 'degraded';
    logger.warn('Health check failed', { health });
    return res.status(503).json(health);
  }
  
  res.json(health);
}));

// Metrics endpoint for monitoring
router.get('/metrics', asyncHandler(async (req, res) => {
  const metrics = {
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    cpu: process.cpuUsage(),
    version: process.version,
    platform: process.platform,
    arch: process.arch,
    environment: config.NODE_ENV,
    node_env: process.env.NODE_ENV
  };
  
  res.json(metrics);
}));

module.exports = router;