# Google Gemini AI Integration Guide

## Overview

This document provides comprehensive guidance for integrating Google's Gemini Vision API into the AI Fashion Try-On application. Gemini powers our virtual try-on technology, enabling photorealistic clothing visualization on user photos.

## Table of Contents
1. [Gemini Vision API Setup](#gemini-vision-api-setup)
2. [Authentication & Configuration](#authentication--configuration)
3. [API Integration Architecture](#api-integration-architecture)
4. [Prompt Engineering](#prompt-engineering)
5. [Image Processing Pipeline](#image-processing-pipeline)
6. [Performance Optimization](#performance-optimization)
7. [Error Handling & Fallbacks](#error-handling--fallbacks)
8. [Monitoring & Analytics](#monitoring--analytics)

---

## Gemini Vision API Setup

### Prerequisites

```bash
# Required packages
npm install @google/generative-ai
npm install sharp jimp  # Image processing
npm install p-queue     # Queue management
npm install node-cache  # Response caching
```

### API Key Configuration

```javascript
// config/gemini.config.js
module.exports = {
  apiKey: process.env.GEMINI_API_KEY,
  model: 'gemini-vision-pro',
  region: 'us-central1',
  maxRetries: 3,
  timeout: 60000,
  rateLimit: {
    requestsPerMinute: 60,
    requestsPerDay: 10000
  }
};
```

### Environment Variables

```bash
# .env
GEMINI_API_KEY=your_api_key_here
GEMINI_PROJECT_ID=your_project_id
GEMINI_LOCATION=us-central1
GEMINI_MODEL_VERSION=gemini-vision-pro
GEMINI_SAFETY_THRESHOLD=BLOCK_NONE
```

---

## Authentication & Configuration

### Service Initialization

```javascript
// services/geminiService.js
const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config/gemini.config');

class GeminiService {
  constructor() {
    this.genAI = new GoogleGenerativeAI(config.apiKey);
    this.model = this.genAI.getGenerativeModel({ 
      model: config.model,
      generationConfig: {
        temperature: 0.7,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: 2048,
      },
      safetySettings: [
        {
          category: "HARM_CATEGORY_HARASSMENT",
          threshold: "BLOCK_NONE"
        },
        {
          category: "HARM_CATEGORY_HATE_SPEECH",
          threshold: "BLOCK_NONE"
        }
      ]
    });
    
    this.initializeRateLimiter();
    this.setupCache();
  }
  
  initializeRateLimiter() {
    const PQueue = require('p-queue');
    this.queue = new PQueue({
      concurrency: 5,
      interval: 1000,
      intervalCap: config.rateLimit.requestsPerMinute / 60
    });
  }
  
  setupCache() {
    const NodeCache = require('node-cache');
    this.cache = new NodeCache({ 
      stdTTL: 3600,  // 1 hour cache
      checkperiod: 120
    });
  }
}
```

### Authentication Flow

```mermaid
sequenceDiagram
    participant App
    participant GeminiService
    participant GeminiAPI
    participant Cache
    
    App->>GeminiService: Request try-on
    GeminiService->>Cache: Check cache
    alt Cache hit
        Cache-->>GeminiService: Return cached result
    else Cache miss
        GeminiService->>GeminiAPI: Authenticate with API key
        GeminiAPI-->>GeminiService: Auth success
        GeminiService->>GeminiAPI: Submit generation request
        GeminiAPI-->>GeminiService: Return result
        GeminiService->>Cache: Store result
    end
    GeminiService-->>App: Return try-on result
```

---

## API Integration Architecture

### Request Pipeline

```javascript
// services/virtualTryOn.js
class VirtualTryOnService {
  async generateTryOn(userPhoto, clothingItems, options = {}) {
    try {
      // 1. Prepare inputs
      const processedPhoto = await this.preprocessUserPhoto(userPhoto);
      const processedClothes = await this.preprocessClothing(clothingItems);
      
      // 2. Build prompt
      const prompt = this.buildTryOnPrompt(processedPhoto, processedClothes, options);
      
      // 3. Generate with Gemini
      const result = await this.callGeminiAPI(prompt, processedPhoto, processedClothes);
      
      // 4. Post-process result
      const finalImage = await this.postprocessResult(result);
      
      // 5. Quality check
      const quality = await this.assessQuality(finalImage);
      
      if (quality.score < 0.7) {
        return this.regenerateWithAdjustments(userPhoto, clothingItems, options);
      }
      
      return {
        success: true,
        image: finalImage,
        quality: quality,
        metadata: this.extractMetadata(result)
      };
      
    } catch (error) {
      return this.handleError(error);
    }
  }
  
  async callGeminiAPI(prompt, userImage, clothingImages) {
    const imageParts = [
      this.imageToGenerativePart(userImage, "image/jpeg"),
      ...clothingImages.map(img => this.imageToGenerativePart(img, "image/jpeg"))
    ];
    
    const result = await this.geminiService.queue.add(async () => {
      return await this.geminiService.model.generateContent([prompt, ...imageParts]);
    });
    
    return result.response;
  }
  
  imageToGenerativePart(buffer, mimeType) {
    return {
      inlineData: {
        data: buffer.toString('base64'),
        mimeType
      }
    };
  }
}
```

### Batch Processing

```javascript
// services/batchProcessor.js
class BatchProcessor {
  async processBatch(tryOnRequests) {
    const batchSize = 10;
    const results = [];
    
    for (let i = 0; i < tryOnRequests.length; i += batchSize) {
      const batch = tryOnRequests.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(request => this.processSingleRequest(request))
      );
      results.push(...batchResults);
      
      // Rate limiting pause
      await this.delay(2000);
    }
    
    return results;
  }
  
  async processSingleRequest(request) {
    return await this.tryOnService.generateTryOn(
      request.userPhoto,
      request.clothingItems,
      request.options
    );
  }
}
```

---

## Prompt Engineering

### Fashion-Specific Prompts

```javascript
// prompts/fashionPrompts.js
const FASHION_PROMPTS = {
  virtualTryOn: {
    base: `You are an AI fashion stylist performing a virtual try-on. 
           Your task is to realistically visualize how the provided clothing items 
           would look on the person in the photo.`,
    
    requirements: `
      - Maintain the person's original pose, face, and body proportions
      - Ensure clothing fits naturally with proper draping and shadows
      - Preserve the clothing's texture, pattern, and color accurately
      - Account for fabric physics and how different materials fall
      - Generate photorealistic results indistinguishable from real photos
    `,
    
    styleGuides: {
      casual: `Apply relaxed fit with natural wrinkles and comfortable styling`,
      formal: `Ensure crisp lines, proper fit, and professional appearance`,
      athletic: `Show dynamic fit with stretch fabric behavior`,
      elegant: `Emphasize flowing fabrics and graceful draping`
    }
  }
};

class PromptBuilder {
  buildTryOnPrompt(userPhoto, clothing, options) {
    const { bodyMetrics } = this.analyzeUserPhoto(userPhoto);
    const { garmentDetails } = this.analyzeClothing(clothing);
    
    let prompt = FASHION_PROMPTS.virtualTryOn.base;
    prompt += FASHION_PROMPTS.virtualTryOn.requirements;
    
    // Add specific instructions
    prompt += `
      User Details:
      - Height: ${bodyMetrics.height}cm
      - Body Type: ${bodyMetrics.bodyType}
      - Pose: ${bodyMetrics.pose}
      
      Clothing Details:
      - Item: ${garmentDetails.type}
      - Material: ${garmentDetails.material}
      - Fit Style: ${options.fitPreference || 'regular'}
      
      Instructions:
      1. Place the ${garmentDetails.type} on the person naturally
      2. Adjust for ${bodyMetrics.bodyType} body proportions
      3. Apply ${garmentDetails.material} fabric physics
      4. Ensure ${options.fitPreference} fit as requested
      5. Maintain original background and lighting
      6. Generate high-resolution output
    `;
    
    if (options.style) {
      prompt += FASHION_PROMPTS.virtualTryOn.styleGuides[options.style];
    }
    
    return prompt;
  }
  
  buildOutfitPrompt(items) {
    return `
      Create a cohesive outfit combination with these items:
      ${items.map(item => `- ${item.category}: ${item.description}`).join('\n')}
      
      Ensure:
      - Items complement each other in style and color
      - Proportions are balanced
      - Overall look is fashionable and wearable
    `;
  }
}
```

### Dynamic Prompt Optimization

```javascript
// AI learns from feedback to improve prompts
class PromptOptimizer {
  constructor() {
    this.feedbackHistory = [];
    this.promptVariants = new Map();
  }
  
  async optimizePrompt(basePrompt, context) {
    // Analyze past performance
    const similarContexts = this.findSimilarContexts(context);
    const bestPerformingVariants = this.getBestVariants(similarContexts);
    
    // Apply learned optimizations
    let optimizedPrompt = basePrompt;
    
    if (bestPerformingVariants.length > 0) {
      optimizedPrompt = this.applyOptimizations(basePrompt, bestPerformingVariants);
    }
    
    // A/B test new variants
    if (Math.random() < 0.1) {  // 10% experimentation
      optimizedPrompt = this.generateVariant(optimizedPrompt);
      this.trackVariant(optimizedPrompt, context);
    }
    
    return optimizedPrompt;
  }
  
  recordFeedback(prompt, quality, userRating) {
    this.feedbackHistory.push({
      prompt,
      quality,
      userRating,
      timestamp: Date.now()
    });
    
    this.updatePromptScores();
  }
}
```

---

## Image Processing Pipeline

### Pre-processing

```javascript
// services/imagePreprocessor.js
const sharp = require('sharp');

class ImagePreprocessor {
  async preprocessUserPhoto(photoBuffer) {
    const processed = await sharp(photoBuffer)
      .resize(1024, 1536, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .normalize()  // Improve contrast
      .sharpen()    // Enhance details
      .toBuffer();
    
    // Extract body segmentation
    const segmentation = await this.segmentPerson(processed);
    
    // Detect pose keypoints
    const pose = await this.detectPose(processed);
    
    return {
      image: processed,
      segmentation,
      pose,
      metadata: await this.extractMetadata(processed)
    };
  }
  
  async preprocessClothing(clothingBuffer) {
    // Remove background
    const isolated = await this.removeBackground(clothingBuffer);
    
    // Normalize colors
    const colorCorrected = await sharp(isolated)
      .modulate({
        brightness: 1,
        saturation: 1.1,
        hue: 0
      })
      .toBuffer();
    
    // Extract features
    const features = await this.extractGarmentFeatures(colorCorrected);
    
    return {
      image: colorCorrected,
      features,
      category: features.category,
      attributes: features.attributes
    };
  }
  
  async removeBackground(imageBuffer) {
    // Use AI model for background removal
    // This could integrate with remove.bg API or similar
    return imageBuffer;  // Placeholder
  }
}
```

### Post-processing

```javascript
// services/imagePostprocessor.js
class ImagePostprocessor {
  async postprocessResult(geminiOutput) {
    let processedImage = geminiOutput.image;
    
    // 1. Enhance quality
    processedImage = await this.enhanceQuality(processedImage);
    
    // 2. Fix artifacts
    processedImage = await this.removeArtifacts(processedImage);
    
    // 3. Color correction
    processedImage = await this.correctColors(processedImage);
    
    // 4. Add realistic shadows
    processedImage = await this.addShadows(processedImage);
    
    // 5. Final sharpening
    processedImage = await sharp(processedImage)
      .sharpen({ sigma: 0.5 })
      .toBuffer();
    
    return processedImage;
  }
  
  async enhanceQuality(image) {
    // AI upscaling if needed
    const metadata = await sharp(image).metadata();
    
    if (metadata.width < 2048) {
      return await this.upscale(image);
    }
    
    return image;
  }
  
  async removeArtifacts(image) {
    // Detect and remove common AI artifacts
    // - Unnatural edges
    // - Color bleeding
    // - Texture inconsistencies
    return image;  // Implementation depends on artifact detection model
  }
}
```

---

## Performance Optimization

### Caching Strategy

```javascript
// services/cacheManager.js
class CacheManager {
  constructor() {
    this.memoryCache = new NodeCache({ stdTTL: 3600 });
    this.redisClient = redis.createClient();
  }
  
  async getCachedResult(key) {
    // Check memory cache first
    let result = this.memoryCache.get(key);
    if (result) return result;
    
    // Check Redis
    result = await this.redisClient.get(key);
    if (result) {
      // Populate memory cache
      this.memoryCache.set(key, result);
      return JSON.parse(result);
    }
    
    return null;
  }
  
  async cacheResult(key, data, ttl = 3600) {
    // Store in both caches
    this.memoryCache.set(key, data, ttl);
    await this.redisClient.setex(key, ttl, JSON.stringify(data));
  }
  
  generateCacheKey(userPhotoId, clothingIds, options) {
    const optionsHash = crypto
      .createHash('md5')
      .update(JSON.stringify(options))
      .digest('hex');
    
    return `tryon:${userPhotoId}:${clothingIds.join('-')}:${optionsHash}`;
  }
}
```

### Load Balancing

```javascript
// services/loadBalancer.js
class GeminiLoadBalancer {
  constructor(apiKeys) {
    this.endpoints = apiKeys.map(key => ({
      key,
      load: 0,
      failures: 0,
      lastUsed: 0
    }));
  }
  
  selectEndpoint() {
    // Select least loaded endpoint
    const available = this.endpoints.filter(ep => ep.failures < 3);
    
    if (available.length === 0) {
      throw new Error('All Gemini endpoints exhausted');
    }
    
    return available.reduce((min, ep) => 
      ep.load < min.load ? ep : min
    );
  }
  
  async executeWithLoadBalancing(request) {
    const endpoint = this.selectEndpoint();
    endpoint.load++;
    endpoint.lastUsed = Date.now();
    
    try {
      const result = await this.callGemini(endpoint.key, request);
      endpoint.load--;
      endpoint.failures = 0;  // Reset on success
      return result;
      
    } catch (error) {
      endpoint.load--;
      endpoint.failures++;
      
      if (endpoint.failures >= 3) {
        console.error(`Endpoint ${endpoint.key} marked as failed`);
      }
      
      // Retry with different endpoint
      if (this.hasAvailableEndpoints()) {
        return this.executeWithLoadBalancing(request);
      }
      
      throw error;
    }
  }
}
```

---

## Error Handling & Fallbacks

### Error Recovery Strategy

```javascript
// services/errorHandler.js
class GeminiErrorHandler {
  async handleAPIError(error, request) {
    const errorType = this.classifyError(error);
    
    switch (errorType) {
      case 'RATE_LIMIT':
        return await this.handleRateLimit(request);
        
      case 'TIMEOUT':
        return await this.handleTimeout(request);
        
      case 'INVALID_INPUT':
        return await this.handleInvalidInput(request);
        
      case 'SERVICE_UNAVAILABLE':
        return await this.handleServiceUnavailable(request);
        
      case 'SAFETY_BLOCK':
        return await this.handleSafetyBlock(request);
        
      default:
        return await this.handleGenericError(error, request);
    }
  }
  
  async handleRateLimit(request) {
    // Exponential backoff
    const delay = Math.min(1000 * Math.pow(2, request.retryCount || 0), 30000);
    await this.delay(delay);
    
    // Retry with increased priority
    request.retryCount = (request.retryCount || 0) + 1;
    request.priority = 'high';
    
    return await this.retryRequest(request);
  }
  
  async handleTimeout(request) {
    // Try with lower quality settings
    request.options.quality = 'standard';
    request.options.resolution = '1024x1536';
    
    return await this.retryRequest(request);
  }
  
  async handleSafetyBlock(request) {
    // Modify prompt to pass safety filters
    request.prompt = this.sanitizePrompt(request.prompt);
    
    // Use alternative model if available
    if (this.hasAlternativeModel()) {
      request.model = 'gemini-vision-standard';
    }
    
    return await this.retryRequest(request);
  }
}
```

### Fallback Models

```javascript
// config/fallbacks.js
const FALLBACK_CHAIN = [
  {
    provider: 'gemini',
    model: 'gemini-vision-pro',
    priority: 1
  },
  {
    provider: 'gemini',
    model: 'gemini-vision-standard',
    priority: 2
  },
  {
    provider: 'openai',
    model: 'dall-e-3',
    priority: 3
  },
  {
    provider: 'stability',
    model: 'stable-diffusion-xl',
    priority: 4
  }
];

class FallbackManager {
  async executeWithFallbacks(request) {
    for (const fallback of FALLBACK_CHAIN) {
      try {
        return await this.executeWithProvider(fallback, request);
      } catch (error) {
        console.error(`Fallback ${fallback.provider} failed:`, error);
        continue;
      }
    }
    
    throw new Error('All fallback options exhausted');
  }
}
```

---

## Monitoring & Analytics

### Performance Metrics

```javascript
// monitoring/metrics.js
class GeminiMetrics {
  constructor() {
    this.metrics = {
      requests: 0,
      successes: 0,
      failures: 0,
      totalLatency: 0,
      qualityScores: [],
      errorTypes: new Map()
    };
  }
  
  recordRequest(duration, success, quality, error = null) {
    this.metrics.requests++;
    this.metrics.totalLatency += duration;
    
    if (success) {
      this.metrics.successes++;
      this.metrics.qualityScores.push(quality);
    } else {
      this.metrics.failures++;
      const errorType = error?.code || 'UNKNOWN';
      this.metrics.errorTypes.set(
        errorType,
        (this.metrics.errorTypes.get(errorType) || 0) + 1
      );
    }
    
    // Send to monitoring service
    this.sendToMonitoring({
      timestamp: Date.now(),
      duration,
      success,
      quality,
      error: error?.message
    });
  }
  
  getStats() {
    return {
      successRate: this.metrics.successes / this.metrics.requests,
      averageLatency: this.metrics.totalLatency / this.metrics.requests,
      averageQuality: this.metrics.qualityScores.reduce((a, b) => a + b, 0) / 
                      this.metrics.qualityScores.length,
      errorBreakdown: Object.fromEntries(this.metrics.errorTypes)
    };
  }
}
```

### Cost Tracking

```javascript
// monitoring/costTracker.js
class GeminiCostTracker {
  constructor() {
    this.costs = {
      daily: new Map(),
      monthly: new Map(),
      perUser: new Map()
    };
    
    this.pricing = {
      'gemini-vision-pro': {
        perImage: 0.002,
        perToken: 0.00001
      },
      'gemini-vision-standard': {
        perImage: 0.001,
        perToken: 0.000005
      }
    };
  }
  
  trackUsage(userId, model, imageCount, tokenCount) {
    const cost = this.calculateCost(model, imageCount, tokenCount);
    
    // Update daily cost
    const today = new Date().toISOString().split('T')[0];
    this.costs.daily.set(today, (this.costs.daily.get(today) || 0) + cost);
    
    // Update user cost
    this.costs.perUser.set(userId, (this.costs.perUser.get(userId) || 0) + cost);
    
    // Alert if approaching limits
    this.checkCostAlerts(userId, today);
    
    return cost;
  }
  
  calculateCost(model, imageCount, tokenCount) {
    const pricing = this.pricing[model];
    return (pricing.perImage * imageCount) + (pricing.perToken * tokenCount);
  }
  
  checkCostAlerts(userId, date) {
    const dailyLimit = 1000;  // $1000 per day
    const userLimit = 10;      // $10 per user per day
    
    if (this.costs.daily.get(date) > dailyLimit * 0.8) {
      this.sendAlert('Daily cost limit approaching', {
        current: this.costs.daily.get(date),
        limit: dailyLimit
      });
    }
    
    if (this.costs.perUser.get(userId) > userLimit * 0.8) {
      this.sendAlert('User cost limit approaching', {
        userId,
        current: this.costs.perUser.get(userId),
        limit: userLimit
      });
    }
  }
}
```

---

## Best Practices

### Security
1. Never expose API keys in client-side code
2. Implement request signing for API calls
3. Use environment-specific keys
4. Rotate keys regularly
5. Monitor for unusual usage patterns

### Optimization
1. Batch similar requests when possible
2. Cache common combinations
3. Use appropriate quality settings per use case
4. Implement progressive loading for results
5. Pre-process images to optimal dimensions

### Quality Assurance
1. Implement automated quality checks
2. Collect user feedback on results
3. A/B test different prompt strategies
4. Monitor model performance metrics
5. Regular model evaluation and updates

### Scaling
1. Implement horizontal scaling for API servers
2. Use queue systems for request management
3. Distribute load across multiple API keys
4. Implement circuit breakers for failures
5. Plan for graceful degradation

---

## Troubleshooting Guide

### Common Issues

| Issue | Symptoms | Solution |
|-------|----------|----------|
| Poor quality results | Blurry, artifacts | Adjust prompt, increase quality settings |
| Slow processing | >60s response time | Check queue depth, optimize image sizes |
| Rate limiting | 429 errors | Implement better queue management |
| Inconsistent results | Varying quality | Standardize pre-processing pipeline |
| High costs | Budget overruns | Implement caching, reduce quality for previews |

### Debug Mode

```javascript
// Enable detailed logging
process.env.GEMINI_DEBUG = 'true';

// Log all API calls
geminiService.on('request', (data) => {
  console.log('Gemini Request:', {
    prompt: data.prompt.substring(0, 100),
    imageCount: data.images.length,
    timestamp: new Date().toISOString()
  });
});

// Log all responses
geminiService.on('response', (data) => {
  console.log('Gemini Response:', {
    success: data.success,
    quality: data.quality,
    duration: data.duration,
    cost: data.cost
  });
});
```

This integration guide provides a comprehensive framework for implementing Google Gemini Vision API in the AI Fashion Try-On application, ensuring optimal performance, reliability, and user experience.