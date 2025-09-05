const semver = require('semver');
const logger = require('../utils/logger');
const tracingService = require('../services/tracing');

/**
 * Enterprise API Versioning Middleware
 * Supports multiple versioning strategies with backward compatibility and deprecation management
 */
class APIVersioningService {
  constructor() {
    // Supported API versions
    this.supportedVersions = ['1.0.0', '1.1.0', '2.0.0'];
    this.currentVersion = '2.0.0';
    this.minimumVersion = '1.0.0';
    
    // Version compatibility matrix
    this.compatibilityMatrix = {
      '1.0.0': {
        deprecated: false,
        supportedUntil: '2025-12-31',
        breaking: false,
        features: ['basic-tryon', 'user-management', 'wardrobe']
      },
      '1.1.0': {
        deprecated: false,
        supportedUntil: '2025-12-31',
        breaking: false,
        features: ['basic-tryon', 'user-management', 'wardrobe', 'batch-processing', 'webhooks']
      },
      '2.0.0': {
        deprecated: false,
        supportedUntil: null,
        breaking: true,
        features: ['advanced-tryon', 'user-management', 'wardrobe', 'batch-processing', 'webhooks', 'analytics', 'ai-recommendations']
      }
    };
    
    // Version transformers for backward compatibility
    this.requestTransformers = new Map();
    this.responseTransformers = new Map();
    
    // Initialize transformers
    this.initializeTransformers();
  }

  /**
   * Initialize request and response transformers for version compatibility
   */
  initializeTransformers() {
    // V1.0.0 -> V2.0.0 Request Transformers
    this.requestTransformers.set('1.0.0->2.0.0', {
      '/api/v1/tryon': (req) => {
        // Transform legacy try-on request format
        if (req.body) {
          // Map old field names to new ones
          if (req.body.user_photo) {
            req.body.user_image = req.body.user_photo;
            delete req.body.user_photo;
          }
          
          if (req.body.clothing_id) {
            req.body.garment_id = req.body.clothing_id;
            delete req.body.clothing_id;
          }
          
          // Add default options for v2 features
          req.body.options = req.body.options || {
            fit_preference: 'regular',
            pose_adjustment: true,
            background_removal: true,
            lighting_adjustment: true
          };
        }
        return req;
      },
      
      '/api/v1/wardrobe': (req) => {
        // Transform pagination parameters
        if (req.query.page && req.query.per_page) {
          req.query.offset = (parseInt(req.query.page) - 1) * parseInt(req.query.per_page);
          req.query.limit = req.query.per_page;
          delete req.query.page;
          delete req.query.per_page;
        }
        return req;
      }
    });

    // V1.1.0 -> V2.0.0 Request Transformers
    this.requestTransformers.set('1.1.0->2.0.0', {
      '/api/v1/batch-tryon': (req) => {
        // Transform batch processing request
        if (req.body && req.body.items) {
          req.body.requests = req.body.items.map(item => ({
            user_image: item.user_photo || item.user_image,
            garment_id: item.clothing_id || item.garment_id,
            options: item.options || {
              fit_preference: 'regular',
              pose_adjustment: true,
              background_removal: true,
              lighting_adjustment: true
            }
          }));
          delete req.body.items;
        }
        return req;
      }
    });

    // V2.0.0 -> V1.0.0 Response Transformers
    this.responseTransformers.set('2.0.0->1.0.0', {
      '/api/v1/tryon': (res, data) => {
        if (data && typeof data === 'object') {
          // Transform new response format to legacy format
          if (data.result_url) {
            data.image_url = data.result_url;
            delete data.result_url;
          }
          
          if (data.garment_id) {
            data.clothing_id = data.garment_id;
            delete data.garment_id;
          }
          
          // Remove v2-only fields
          delete data.confidence_score;
          delete data.metadata;
          delete data.options_used;
        }
        return data;
      },
      
      '/api/v1/wardrobe': (res, data) => {
        if (data && data.data) {
          // Transform pagination response
          const totalPages = Math.ceil(data.count / (data.limit || 20));
          const currentPage = Math.floor((data.offset || 0) / (data.limit || 20)) + 1;
          
          return {
            items: data.data,
            pagination: {
              page: currentPage,
              per_page: data.limit || 20,
              total_pages: totalPages,
              total_items: data.count
            }
          };
        }
        return data;
      }
    });

    // V2.0.0 -> V1.1.0 Response Transformers
    this.responseTransformers.set('2.0.0->1.1.0', {
      '/api/v1/batch-tryon': (res, data) => {
        if (data && data.results) {
          return {
            batch_id: data.batch_id,
            status: data.status,
            items: data.results.map(result => ({
              id: result.id,
              status: result.status,
              image_url: result.result_url,
              clothing_id: result.garment_id,
              processing_time: result.processing_time
            }))
          };
        }
        return data;
      }
    });
  }

  /**
   * Main versioning middleware
   */
  getMiddleware() {
    return async (req, res, next) => {
      try {
        // Extract version from various sources
        const version = this.extractVersion(req);
        
        // Validate version
        const validationResult = this.validateVersion(version);
        if (!validationResult.valid) {
          return res.status(400).json({
            error: 'Invalid API Version',
            message: validationResult.message,
            supported_versions: this.supportedVersions,
            code: 'INVALID_API_VERSION'
          });
        }

        // Add version info to request
        req.apiVersion = version;
        req.versionInfo = this.compatibilityMatrix[version];
        
        // Add version headers to response
        res.setHeader('API-Version', version);
        res.setHeader('API-Supported-Versions', this.supportedVersions.join(', '));
        res.setHeader('API-Current-Version', this.currentVersion);
        
        // Add deprecation warnings if applicable
        this.addDeprecationWarnings(req, res, version);
        
        // Transform request if needed for backward compatibility
        await this.transformRequest(req, version);
        
        // Wrap response methods for response transformation
        this.wrapResponse(req, res, version);
        
        // Add tracing attributes
        tracingService.addAttributes({
          'api.version': version,
          'api.deprecated': this.compatibilityMatrix[version].deprecated,
          'api.breaking': this.compatibilityMatrix[version].breaking
        });

        next();
      } catch (error) {
        logger.error('API versioning middleware error:', error);
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Version processing failed',
          code: 'VERSION_PROCESSING_ERROR'
        });
      }
    };
  }

  /**
   * Extract API version from request
   */
  extractVersion(req) {
    // Priority order: header > query > URL path > accept header
    
    // 1. Check API-Version header
    if (req.headers['api-version']) {
      return req.headers['api-version'];
    }
    
    // 2. Check version query parameter
    if (req.query.version) {
      return req.query.version;
    }
    
    // 3. Extract from URL path (e.g., /api/v1/users, /api/v2/users)
    const pathVersionMatch = req.path.match(/^\/api\/v(\d+(?:\.\d+)?(?:\.\d+)?)\//);
    if (pathVersionMatch) {
      let version = pathVersionMatch[1];
      // Normalize version (e.g., v1 -> 1.0.0, v1.1 -> 1.1.0)
      if (version.split('.').length === 1) {
        version += '.0.0';
      } else if (version.split('.').length === 2) {
        version += '.0';
      }
      return version;
    }
    
    // 4. Check Accept header for version
    const acceptHeader = req.headers.accept;
    if (acceptHeader) {
      const versionMatch = acceptHeader.match(/application\/vnd\.nano-banana\.v(\d+(?:\.\d+)?(?:\.\d+)?)\+json/);
      if (versionMatch) {
        let version = versionMatch[1];
        if (version.split('.').length === 1) {
          version += '.0.0';
        } else if (version.split('.').length === 2) {
          version += '.0';
        }
        return version;
      }
    }
    
    // 5. Default to current version
    return this.currentVersion;
  }

  /**
   * Validate API version
   */
  validateVersion(version) {
    if (!version) {
      return {
        valid: false,
        message: 'API version is required'
      };
    }

    if (!semver.valid(version)) {
      return {
        valid: false,
        message: 'Invalid semantic version format. Use format: X.Y.Z'
      };
    }

    if (!this.supportedVersions.includes(version)) {
      const closest = this.findClosestSupportedVersion(version);
      return {
        valid: false,
        message: `Version ${version} is not supported. Closest supported version: ${closest}`
      };
    }

    // Check if version is below minimum supported
    if (semver.lt(version, this.minimumVersion)) {
      return {
        valid: false,
        message: `Version ${version} is no longer supported. Minimum version: ${this.minimumVersion}`
      };
    }

    // Check if version is deprecated
    const versionInfo = this.compatibilityMatrix[version];
    if (versionInfo && versionInfo.deprecated && versionInfo.supportedUntil) {
      const supportedUntil = new Date(versionInfo.supportedUntil);
      if (new Date() > supportedUntil) {
        return {
          valid: false,
          message: `Version ${version} support ended on ${versionInfo.supportedUntil}`
        };
      }
    }

    return { valid: true };
  }

  /**
   * Find closest supported version
   */
  findClosestSupportedVersion(version) {
    const sortedVersions = [...this.supportedVersions].sort(semver.compare);
    
    for (const supportedVersion of sortedVersions) {
      if (semver.gte(supportedVersion, version)) {
        return supportedVersion;
      }
    }
    
    return sortedVersions[sortedVersions.length - 1]; // Latest version
  }

  /**
   * Add deprecation warnings
   */
  addDeprecationWarnings(req, res, version) {
    const versionInfo = this.compatibilityMatrix[version];
    
    if (versionInfo && versionInfo.deprecated) {
      res.setHeader('Warning', `299 - "API version ${version} is deprecated"`);
      
      if (versionInfo.supportedUntil) {
        res.setHeader('Sunset', versionInfo.supportedUntil);
        res.setHeader('Deprecation', 'true');
      }
      
      // Log deprecation usage for analytics
      logger.warn('Deprecated API version used:', {
        version,
        endpoint: req.path,
        userAgent: req.headers['user-agent'],
        ip: req.ip,
        supportedUntil: versionInfo.supportedUntil
      });
    }
    
    // Breaking change warnings
    if (versionInfo && versionInfo.breaking && semver.major(version) < semver.major(this.currentVersion)) {
      res.setHeader('X-Breaking-Changes-Available', `Version ${this.currentVersion} contains breaking changes`);
    }
  }

  /**
   * Transform request for backward compatibility
   */
  async transformRequest(req, version) {
    if (version === this.currentVersion) return;
    
    const transformerKey = `${version}->${this.currentVersion}`;
    const transformers = this.requestTransformers.get(transformerKey);
    
    if (transformers) {
      const pathTransformer = this.findPathTransformer(req.path, transformers);
      if (pathTransformer) {
        req = pathTransformer(req);
      }
    }
  }

  /**
   * Wrap response methods for transformation
   */
  wrapResponse(req, res, version) {
    if (version === this.currentVersion) return;
    
    const originalJson = res.json;
    const originalSend = res.send;
    
    res.json = (data) => {
      const transformedData = this.transformResponse(req, res, data, version);
      return originalJson.call(res, transformedData);
    };
    
    res.send = (data) => {
      if (typeof data === 'object') {
        const transformedData = this.transformResponse(req, res, data, version);
        return originalSend.call(res, transformedData);
      }
      return originalSend.call(res, data);
    };
  }

  /**
   * Transform response for backward compatibility
   */
  transformResponse(req, res, data, version) {
    const transformerKey = `${this.currentVersion}->${version}`;
    const transformers = this.responseTransformers.get(transformerKey);
    
    if (transformers) {
      const pathTransformer = this.findPathTransformer(req.path, transformers);
      if (pathTransformer) {
        return pathTransformer(res, data);
      }
    }
    
    return data;
  }

  /**
   * Find appropriate path transformer
   */
  findPathTransformer(path, transformers) {
    // Try exact match first
    if (transformers[path]) {
      return transformers[path];
    }
    
    // Try pattern matching
    for (const [pattern, transformer] of Object.entries(transformers)) {
      const regex = new RegExp(pattern.replace(/:\w+/g, '\\w+'));
      if (regex.test(path)) {
        return transformer;
      }
    }
    
    return null;
  }

  /**
   * Get version compatibility information
   */
  getVersionInfo(version) {
    return {
      version,
      supported: this.supportedVersions.includes(version),
      current: version === this.currentVersion,
      deprecated: this.compatibilityMatrix[version]?.deprecated || false,
      breaking: this.compatibilityMatrix[version]?.breaking || false,
      supportedUntil: this.compatibilityMatrix[version]?.supportedUntil,
      features: this.compatibilityMatrix[version]?.features || [],
      compatibleVersions: this.getCompatibleVersions(version)
    };
  }

  /**
   * Get compatible versions for a given version
   */
  getCompatibleVersions(version) {
    const majorVersion = semver.major(version);
    return this.supportedVersions.filter(v => {
      const vMajor = semver.major(v);
      return vMajor === majorVersion || (vMajor > majorVersion && !this.compatibilityMatrix[v].breaking);
    });
  }

  /**
   * Middleware for version-specific feature flags
   */
  requireFeature(featureName) {
    return (req, res, next) => {
      const version = req.apiVersion || this.currentVersion;
      const versionInfo = this.compatibilityMatrix[version];
      
      if (!versionInfo || !versionInfo.features.includes(featureName)) {
        return res.status(403).json({
          error: 'Feature Not Available',
          message: `Feature '${featureName}' is not available in API version ${version}`,
          required_version: this.getMinVersionForFeature(featureName),
          code: 'FEATURE_NOT_AVAILABLE'
        });
      }
      
      next();
    };
  }

  /**
   * Get minimum version required for a feature
   */
  getMinVersionForFeature(featureName) {
    for (const [version, info] of Object.entries(this.compatibilityMatrix)) {
      if (info.features.includes(featureName)) {
        return version;
      }
    }
    return this.currentVersion;
  }

  /**
   * Version analytics endpoint
   */
  getVersionAnalytics() {
    return {
      supported_versions: this.supportedVersions,
      current_version: this.currentVersion,
      minimum_version: this.minimumVersion,
      version_matrix: this.compatibilityMatrix,
      transformers: {
        request: Array.from(this.requestTransformers.keys()),
        response: Array.from(this.responseTransformers.keys())
      }
    };
  }

  /**
   * Health check for versioning system
   */
  healthCheck() {
    const healthStatus = {
      status: 'healthy',
      versions: {
        supported: this.supportedVersions.length,
        deprecated: 0,
        current: this.currentVersion
      },
      transformers: {
        request: this.requestTransformers.size,
        response: this.responseTransformers.size
      }
    };

    // Count deprecated versions
    for (const [version, info] of Object.entries(this.compatibilityMatrix)) {
      if (info.deprecated) {
        healthStatus.versions.deprecated++;
      }
    }

    return healthStatus;
  }
}

// Export singleton instance
const apiVersioningService = new APIVersioningService();

module.exports = {
  apiVersioningService,
  versioningMiddleware: apiVersioningService.getMiddleware(),
  requireFeature: apiVersioningService.requireFeature.bind(apiVersioningService),
  getVersionInfo: apiVersioningService.getVersionInfo.bind(apiVersioningService)
};