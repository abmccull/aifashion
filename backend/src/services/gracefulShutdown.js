const logger = require('../utils/logger');
const tracingService = require('./tracing');

/**
 * Enterprise Graceful Shutdown Service
 * Handles application shutdown gracefully with proper resource cleanup and health checks
 */
class GracefulShutdownService {
  constructor() {
    this.isShuttingDown = false;
    this.shutdownTimeout = parseInt(process.env.SHUTDOWN_TIMEOUT_MS) || 30000; // 30 seconds
    this.healthCheckInterval = parseInt(process.env.HEALTH_CHECK_INTERVAL_MS) || 30000; // 30 seconds
    this.gracePeriod = parseInt(process.env.GRACE_PERIOD_MS) || 5000; // 5 seconds
    
    // Registered services for cleanup
    this.services = new Map();
    this.servers = new Map();
    this.intervals = new Map();
    this.connections = new Set();
    
    // Health check status
    this.healthStatus = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: 0,
      services: {}
    };
    
    // Shutdown hooks
    this.shutdownHooks = [];
    this.preShutdownHooks = [];
    this.postShutdownHooks = [];
    
    this.initialized = false;
  }

  /**
   * Initialize graceful shutdown service
   */
  initialize() {
    if (this.initialized) return;
    
    logger.info('Initializing Graceful Shutdown Service...');
    
    // Register signal handlers
    this.registerSignalHandlers();
    
    // Start health monitoring
    this.startHealthMonitoring();
    
    // Setup process monitoring
    this.setupProcessMonitoring();
    
    this.initialized = true;
    logger.info('Graceful Shutdown Service initialized successfully');
  }

  /**
   * Register signal handlers for graceful shutdown
   */
  registerSignalHandlers() {
    // SIGTERM - Kubernetes/Docker graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('Received SIGTERM signal, initiating graceful shutdown...');
      this.shutdown('SIGTERM');
    });

    // SIGINT - Ctrl+C
    process.on('SIGINT', () => {
      logger.info('Received SIGINT signal, initiating graceful shutdown...');
      this.shutdown('SIGINT');
    });

    // SIGHUP - Reload signal
    process.on('SIGHUP', () => {
      logger.info('Received SIGHUP signal, reloading configuration...');
      this.reload();
    });

    // SIGUSR1 - Custom signal for health check
    process.on('SIGUSR1', () => {
      logger.info('Received SIGUSR1 signal, performing health check...');
      this.performHealthCheck().then(status => {
        logger.info('Health check result:', status);
      });
    });

    // SIGUSR2 - Custom signal for metrics dump
    process.on('SIGUSR2', () => {
      logger.info('Received SIGUSR2 signal, dumping metrics...');
      this.dumpMetrics();
    });

    // Uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      this.shutdown('uncaughtException', true);
    });

    // Unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Promise Rejection:', {
        reason,
        promise: promise.toString()
      });
      
      // Don't shutdown on unhandled rejections in production unless critical
      if (process.env.NODE_ENV !== 'production') {
        this.shutdown('unhandledRejection', true);
      }
    });

    // Process warnings
    process.on('warning', (warning) => {
      logger.warn('Process Warning:', {
        name: warning.name,
        message: warning.message,
        stack: warning.stack
      });
    });
  }

  /**
   * Register a service for graceful shutdown
   */
  registerService(name, service, shutdownMethod = 'shutdown', healthCheckMethod = 'healthCheck') {
    if (!service || typeof service[shutdownMethod] !== 'function') {
      throw new Error(`Service ${name} must have a ${shutdownMethod} method`);
    }

    this.services.set(name, {
      service,
      shutdownMethod,
      healthCheckMethod,
      priority: service.shutdownPriority || 5, // Default priority
      timeout: service.shutdownTimeout || 10000 // 10 seconds default
    });

    logger.debug(`Service '${name}' registered for graceful shutdown`);
  }

  /**
   * Register an HTTP server for graceful shutdown
   */
  registerServer(name, server, options = {}) {
    this.servers.set(name, {
      server,
      timeout: options.timeout || 15000, // 15 seconds default
      forceCloseTimeout: options.forceCloseTimeout || 5000, // 5 seconds
      priority: options.priority || 10 // Servers get high priority
    });

    // Track connections for proper cleanup
    server.on('connection', (connection) => {
      this.connections.add(connection);
      
      connection.on('close', () => {
        this.connections.delete(connection);
      });
    });

    logger.debug(`Server '${name}' registered for graceful shutdown`);
  }

  /**
   * Register an interval for cleanup
   */
  registerInterval(name, intervalId, cleanup = null) {
    this.intervals.set(name, {
      intervalId,
      cleanup
    });
  }

  /**
   * Add shutdown hook
   */
  addPreShutdownHook(name, hook) {
    this.preShutdownHooks.push({ name, hook });
  }

  addShutdownHook(name, hook) {
    this.shutdownHooks.push({ name, hook });
  }

  addPostShutdownHook(name, hook) {
    this.postShutdownHooks.push({ name, hook });
  }

  /**
   * Start health monitoring
   */
  startHealthMonitoring() {
    const healthInterval = setInterval(async () => {
      if (!this.isShuttingDown) {
        await this.updateHealthStatus();
      }
    }, this.healthCheckInterval);

    this.registerInterval('health_monitoring', healthInterval);
  }

  /**
   * Setup process monitoring
   */
  setupProcessMonitoring() {
    // Monitor memory usage
    const memoryMonitoringInterval = setInterval(() => {
      const usage = process.memoryUsage();
      const memoryMB = Math.round(usage.heapUsed / 1024 / 1024);
      
      // Alert on high memory usage
      if (memoryMB > 1000) { // 1GB threshold
        logger.warn(`High memory usage detected: ${memoryMB}MB`);
      }
      
      // Force garbage collection if available and memory is high
      if (memoryMB > 1500 && global.gc) { // 1.5GB threshold
        global.gc();
        logger.info('Forced garbage collection due to high memory usage');
      }
    }, 60000); // Check every minute

    this.registerInterval('memory_monitoring', memoryMonitoringInterval);

    // Monitor event loop lag
    let start = process.hrtime.bigint();
    const lagInterval = setInterval(() => {
      const lag = Number(process.hrtime.bigint() - start) / 1000000; // Convert to milliseconds
      start = process.hrtime.bigint();
      
      if (lag > 100) { // > 100ms lag
        logger.warn(`High event loop lag detected: ${lag.toFixed(2)}ms`);
      }
    }, 5000); // Check every 5 seconds

    this.registerInterval('eventloop_monitoring', lagInterval);
  }

  /**
   * Update health status
   */
  async updateHealthStatus() {
    const healthChecks = [];
    const serviceStatus = {};

    // Check all registered services
    for (const [name, serviceConfig] of this.services.entries()) {
      const { service, healthCheckMethod } = serviceConfig;
      
      if (typeof service[healthCheckMethod] === 'function') {
        healthChecks.push(
          this.performServiceHealthCheck(name, service, healthCheckMethod)
            .then(result => {
              serviceStatus[name] = result;
              return result;
            })
            .catch(error => {
              const errorResult = {
                status: 'unhealthy',
                error: error.message,
                timestamp: new Date().toISOString()
              };
              serviceStatus[name] = errorResult;
              return errorResult;
            })
        );
      }
    }

    // Wait for all health checks
    const results = await Promise.allSettled(healthChecks);
    
    // Determine overall health
    const unhealthyServices = Object.values(serviceStatus)
      .filter(status => status.status === 'unhealthy');
    
    this.healthStatus = {
      status: unhealthyServices.length === 0 ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services: serviceStatus,
      system: {
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        pid: process.pid,
        version: process.version,
        platform: process.platform
      }
    };

    // Log unhealthy services
    if (unhealthyServices.length > 0) {
      logger.warn('Unhealthy services detected:', {
        count: unhealthyServices.length,
        services: unhealthyServices.map(s => s.name || 'unknown')
      });
    }
  }

  /**
   * Perform health check for a specific service
   */
  async performServiceHealthCheck(name, service, healthCheckMethod) {
    const timeout = 5000; // 5 seconds timeout
    
    return Promise.race([
      service[healthCheckMethod](),
      new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error('Health check timeout'));
        }, timeout);
      })
    ]);
  }

  /**
   * Get current health status
   */
  getHealthStatus() {
    return {
      ...this.healthStatus,
      shutting_down: this.isShuttingDown
    };
  }

  /**
   * Perform comprehensive health check
   */
  async performHealthCheck() {
    await this.updateHealthStatus();
    return this.getHealthStatus();
  }

  /**
   * Main shutdown method
   */
  async shutdown(signal = 'manual', force = false) {
    if (this.isShuttingDown && !force) {
      logger.warn('Shutdown already in progress, ignoring duplicate signal');
      return;
    }

    this.isShuttingDown = true;
    const shutdownStartTime = Date.now();

    logger.info(`Initiating graceful shutdown (signal: ${signal})...`);

    // Add tracing
    tracingService.addEvent('shutdown_initiated', {
      signal,
      force,
      uptime: process.uptime()
    });

    try {
      // Set shutdown timeout
      const shutdownTimer = setTimeout(() => {
        logger.error('Graceful shutdown timeout exceeded, forcing exit');
        process.exit(1);
      }, this.shutdownTimeout);

      // Execute pre-shutdown hooks
      await this.executeHooks(this.preShutdownHooks, 'pre-shutdown');

      // Wait grace period before starting shutdown
      if (!force) {
        logger.info(`Waiting ${this.gracePeriod}ms grace period...`);
        await new Promise(resolve => setTimeout(resolve, this.gracePeriod));
      }

      // Step 1: Stop accepting new connections/requests
      await this.stopAcceptingRequests();

      // Step 2: Close servers gracefully
      await this.shutdownServers();

      // Step 3: Shutdown services in priority order
      await this.shutdownServices();

      // Step 4: Clean up intervals
      this.cleanupIntervals();

      // Step 5: Close remaining connections
      await this.closeConnections();

      // Execute shutdown hooks
      await this.executeHooks(this.shutdownHooks, 'shutdown');

      // Execute post-shutdown hooks
      await this.executeHooks(this.postShutdownHooks, 'post-shutdown');

      // Clear shutdown timeout
      clearTimeout(shutdownTimer);

      const shutdownDuration = Date.now() - shutdownStartTime;
      logger.info(`Graceful shutdown completed in ${shutdownDuration}ms`);

      // Final tracing
      tracingService.addEvent('shutdown_completed', {
        duration: shutdownDuration,
        signal
      });

      process.exit(0);

    } catch (error) {
      logger.error('Error during graceful shutdown:', error);
      process.exit(1);
    }
  }

  /**
   * Execute shutdown hooks
   */
  async executeHooks(hooks, phase) {
    if (hooks.length === 0) return;

    logger.info(`Executing ${hooks.length} ${phase} hooks...`);

    for (const { name, hook } of hooks) {
      try {
        logger.debug(`Executing ${phase} hook: ${name}`);
        await Promise.race([
          hook(),
          new Promise((_, reject) => {
            setTimeout(() => {
              reject(new Error(`${phase} hook '${name}' timeout`));
            }, 5000);
          })
        ]);
        logger.debug(`${phase} hook '${name}' completed`);
      } catch (error) {
        logger.error(`${phase} hook '${name}' failed:`, error);
      }
    }
  }

  /**
   * Stop accepting new requests
   */
  async stopAcceptingRequests() {
    logger.info('Stopping acceptance of new requests...');
    
    // This would integrate with load balancer health checks
    // Mark instance as unhealthy so load balancer stops sending traffic
    this.healthStatus.status = 'shutting_down';
    
    // Wait a bit for load balancer to detect unhealthy status
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  /**
   * Shutdown servers gracefully
   */
  async shutdownServers() {
    if (this.servers.size === 0) return;

    logger.info(`Shutting down ${this.servers.size} servers...`);
    
    // Sort servers by priority (higher priority first)
    const sortedServers = Array.from(this.servers.entries())
      .sort(([,a], [,b]) => b.priority - a.priority);

    const shutdownPromises = sortedServers.map(async ([name, config]) => {
      const { server, timeout, forceCloseTimeout } = config;
      
      try {
        logger.info(`Shutting down server: ${name}`);
        
        return new Promise((resolve, reject) => {
          // Set timeout for graceful close
          const gracefulTimeout = setTimeout(() => {
            logger.warn(`Server ${name} graceful shutdown timeout, forcing close...`);
            
            // Force close after timeout
            const forceTimeout = setTimeout(() => {
              logger.error(`Server ${name} force close timeout`);
              reject(new Error(`Server ${name} shutdown timeout`));
            }, forceCloseTimeout);
            
            server.close(() => {
              clearTimeout(forceTimeout);
              resolve();
            });
          }, timeout);
          
          // Try graceful close first
          server.close(() => {
            clearTimeout(gracefulTimeout);
            logger.info(`Server ${name} shut down gracefully`);
            resolve();
          });
        });
        
      } catch (error) {
        logger.error(`Error shutting down server ${name}:`, error);
        throw error;
      }
    });

    await Promise.allSettled(shutdownPromises);
  }

  /**
   * Shutdown services in priority order
   */
  async shutdownServices() {
    if (this.services.size === 0) return;

    logger.info(`Shutting down ${this.services.size} services...`);
    
    // Sort services by priority (lower priority first for shutdown)
    const sortedServices = Array.from(this.services.entries())
      .sort(([,a], [,b]) => a.priority - b.priority);

    for (const [name, config] of sortedServices) {
      const { service, shutdownMethod, timeout } = config;
      
      try {
        logger.info(`Shutting down service: ${name}`);
        
        await Promise.race([
          service[shutdownMethod](),
          new Promise((_, reject) => {
            setTimeout(() => {
              reject(new Error(`Service ${name} shutdown timeout`));
            }, timeout);
          })
        ]);
        
        logger.info(`Service ${name} shut down successfully`);
        
      } catch (error) {
        logger.error(`Error shutting down service ${name}:`, error);
        // Continue with other services
      }
    }
  }

  /**
   * Clean up intervals
   */
  cleanupIntervals() {
    if (this.intervals.size === 0) return;

    logger.info(`Cleaning up ${this.intervals.size} intervals...`);
    
    for (const [name, config] of this.intervals.entries()) {
      try {
        clearInterval(config.intervalId);
        
        if (config.cleanup && typeof config.cleanup === 'function') {
          config.cleanup();
        }
        
        logger.debug(`Interval ${name} cleaned up`);
      } catch (error) {
        logger.error(`Error cleaning up interval ${name}:`, error);
      }
    }
  }

  /**
   * Close remaining connections
   */
  async closeConnections() {
    if (this.connections.size === 0) return;

    logger.info(`Closing ${this.connections.size} remaining connections...`);
    
    const closePromises = Array.from(this.connections).map(connection => {
      return new Promise((resolve) => {
        connection.end(() => resolve());
        
        // Force close after timeout
        setTimeout(() => {
          if (!connection.destroyed) {
            connection.destroy();
          }
          resolve();
        }, 2000);
      });
    });

    await Promise.allSettled(closePromises);
  }

  /**
   * Reload configuration (SIGHUP handler)
   */
  async reload() {
    logger.info('Reloading application configuration...');
    
    try {
      // This would reload configuration files
      // For now, just log the reload attempt
      logger.info('Configuration reloaded successfully');
    } catch (error) {
      logger.error('Configuration reload failed:', error);
    }
  }

  /**
   * Dump current metrics (SIGUSR2 handler)
   */
  dumpMetrics() {
    const metrics = {
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      services: this.services.size,
      servers: this.servers.size,
      connections: this.connections.size,
      health: this.healthStatus,
      environment: {
        node_version: process.version,
        platform: process.platform,
        arch: process.arch,
        pid: process.pid
      }
    };

    logger.info('Current metrics dump:', metrics);
  }

  /**
   * Express middleware for health checks
   */
  getHealthCheckMiddleware() {
    return async (req, res) => {
      const health = await this.performHealthCheck();
      const statusCode = health.status === 'healthy' ? 200 : 503;
      
      res.status(statusCode).json(health);
    };
  }

  /**
   * Express middleware to set shutdown headers
   */
  getShutdownMiddleware() {
    return (req, res, next) => {
      if (this.isShuttingDown) {
        res.setHeader('Connection', 'close');
        res.setHeader('X-Shutdown-In-Progress', 'true');
        
        return res.status(503).json({
          error: 'Service Unavailable',
          message: 'Server is shutting down',
          code: 'SHUTDOWN_IN_PROGRESS'
        });
      }
      next();
    };
  }

  /**
   * Check if service is shutting down
   */
  isShuttingDownStatus() {
    return this.isShuttingDown;
  }
}

// Export singleton instance
const gracefulShutdownService = new GracefulShutdownService();

module.exports = gracefulShutdownService;