const { GoogleGenerativeAI } = require('@google/generative-ai');
const axios = require('axios');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { createClient } = require('@supabase/supabase-js');

class AIPipeline {
  constructor() {
    this.geminiAI = null;
    this.supabase = null;
    this.isInitialized = false;
    this.models = {
      gemini: null,
      vision: null
    };
  }

  /**
   * Initialize AI services
   */
  async initialize() {
    if (this.isInitialized) return;

    try {
      // Initialize Gemini AI
      if (config.GEMINI_API_KEY) {
        this.geminiAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);
        this.models.gemini = this.geminiAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        this.models.vision = this.geminiAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        logger.info('Gemini AI initialized successfully');
      } else {
        logger.warn('GEMINI_API_KEY not provided, AI features will be limited');
      }

      // Initialize Supabase client
      this.supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

      this.isInitialized = true;
      logger.info('AI Pipeline initialized successfully');

    } catch (error) {
      logger.error('AI Pipeline initialization failed:', error);
      throw error;
    }
  }

  /**
   * Generate fashion looks based on input images and preferences
   */
  async generateLooks(request) {
    await this.ensureInitialized();

    const {
      lookId,
      userId,
      inputImages,
      style,
      occasion,
      colors,
      preferences,
      budgetRange,
      bodyType,
      gender
    } = request;

    logger.info('Starting look generation', { lookId, userId, style, occasion });

    try {
      // Update status to processing
      await this.updateLookStatus(lookId, 'processing', { stage: 'analyzing_images' });

      // Analyze input images
      const imageAnalysis = await this.analyzeImages(inputImages);

      // Update progress
      await this.updateLookStatus(lookId, 'processing', { stage: 'generating_suggestions' });

      // Generate look suggestions
      const lookSuggestions = await this.generateLookSuggestions({
        imageAnalysis,
        style,
        occasion,
        colors,
        preferences,
        budgetRange,
        bodyType,
        gender
      });

      // Update progress
      await this.updateLookStatus(lookId, 'processing', { stage: 'creating_visuals' });

      // Generate visual representations (if applicable)
      const visualResults = await this.generateLookVisuals(lookSuggestions, inputImages);

      // Store results
      await this.storeLookResults(lookId, {
        suggestions: lookSuggestions,
        visuals: visualResults,
        analysis: imageAnalysis
      });

      // Update status to completed
      await this.updateLookStatus(lookId, 'completed', {
        stage: 'completed',
        suggestions_count: lookSuggestions.length
      });

      // Notify user via WebSocket (if available)
      this.notifyUser(userId, 'look_completed', {
        lookId,
        suggestions: lookSuggestions.length,
        visuals: visualResults.length
      });

      logger.info('Look generation completed successfully', { lookId, suggestionsCount: lookSuggestions.length });

      return {
        success: true,
        lookId,
        suggestions: lookSuggestions,
        visuals: visualResults
      };

    } catch (error) {
      logger.error('Look generation failed:', { lookId, error: error.message });

      // Update status to failed
      await this.updateLookStatus(lookId, 'failed', {
        error_message: error.message,
        failed_at: new Date().toISOString()
      });

      // Notify user of failure
      this.notifyUser(userId, 'look_failed', {
        lookId,
        error: 'Look generation failed'
      });

      throw error;
    }
  }

  /**
   * Process AI rendering for try-on experiences
   */
  async processRender(request) {
    await this.ensureInitialized();

    const {
      renderId,
      userId,
      baseImagePath,
      garmentImagePath,
      style,
      quality,
      prompt,
      negativePrompt
    } = request;

    logger.info('Starting AI render processing', { renderId, userId, style, quality });

    try {
      // Update render status
      await this.updateRenderStatus(renderId, 'processing', { stage: 'preprocessing' });

      // Preprocess images
      const processedImages = await this.preprocessRenderImages(baseImagePath, garmentImagePath);

      // Update progress
      await this.updateRenderStatus(renderId, 'processing', { stage: 'ai_processing' });

      // Generate render using AI
      let renderResult;
      if (config.AI_RENDER_SERVICE_URL) {
        renderResult = await this.callExternalRenderAPI({
          baseImage: processedImages.baseImage,
          garmentImage: processedImages.garmentImage,
          style,
          quality,
          prompt,
          negativePrompt
        });
      } else {
        // Fallback to mock rendering for development
        renderResult = await this.mockRenderGeneration(processedImages);
      }

      // Update progress
      await this.updateRenderStatus(renderId, 'processing', { stage: 'postprocessing' });

      // Post-process result
      const finalResult = await this.postprocessRenderResult(renderResult, quality);

      // Store render result
      await this.storeRenderResult(renderId, finalResult);

      // Update status to completed
      await this.updateRenderStatus(renderId, 'completed', {
        stage: 'completed',
        processing_time: Date.now() - new Date().getTime()
      });

      // Notify user
      this.notifyUser(userId, 'render_completed', {
        renderId,
        resultUrl: finalResult.publicUrl
      });

      logger.info('AI render completed successfully', { renderId });

      return {
        success: true,
        renderId,
        result: finalResult
      };

    } catch (error) {
      logger.error('AI render processing failed:', { renderId, error: error.message });

      await this.updateRenderStatus(renderId, 'failed', {
        error_message: error.message,
        failed_at: new Date().toISOString()
      });

      this.notifyUser(userId, 'render_failed', {
        renderId,
        error: 'Render processing failed'
      });

      throw error;
    }
  }

  /**
   * Analyze uploaded images using AI vision
   */
  async analyzeImages(imageUrls) {
    if (!this.models.vision) {
      logger.warn('Vision model not available, using fallback analysis');
      return this.fallbackImageAnalysis(imageUrls);
    }

    try {
      const analyses = [];

      for (const imageUrl of imageUrls) {
        const imageResponse = await axios.get(imageUrl, { responseType: 'arraybuffer' });
        const imageBuffer = Buffer.from(imageResponse.data);

        const prompt = `Analyze this fashion image and identify:
        1. Type of clothing or fashion items
        2. Colors (primary and secondary)
        3. Style category (casual, formal, streetwear, etc.)
        4. Occasion appropriateness
        5. Any notable patterns or textures
        6. Overall aesthetic description
        
        Provide a structured analysis in JSON format.`;

        const imagePart = {
          inlineData: {
            data: imageBuffer.toString('base64'),
            mimeType: 'image/jpeg'
          }
        };

        const result = await this.models.vision.generateContent([prompt, imagePart]);
        const response = result.response;
        
        try {
          const analysis = JSON.parse(response.text());
          analyses.push({
            imageUrl,
            analysis,
            confidence: 0.8 // Placeholder confidence score
          });
        } catch (parseError) {
          // If JSON parsing fails, store as text
          analyses.push({
            imageUrl,
            analysis: { description: response.text() },
            confidence: 0.6
          });
        }
      }

      return analyses;

    } catch (error) {
      logger.error('Image analysis failed:', error);
      return this.fallbackImageAnalysis(imageUrls);
    }
  }

  /**
   * Generate look suggestions using AI
   */
  async generateLookSuggestions(params) {
    const {
      imageAnalysis,
      style,
      occasion,
      colors,
      preferences,
      budgetRange,
      bodyType,
      gender
    } = params;

    if (!this.models.gemini) {
      return this.fallbackLookSuggestions(params);
    }

    try {
      const analysisText = imageAnalysis.map(item => 
        JSON.stringify(item.analysis)
      ).join('\\n');

      const prompt = `Based on the following fashion image analysis and user preferences, generate 5 complete outfit suggestions:

      Image Analysis: ${analysisText}
      
      User Preferences:
      - Style: ${style}
      - Occasion: ${occasion}
      - Preferred Colors: ${colors.join(', ')}
      - Budget Range: ${budgetRange}
      - Body Type: ${bodyType}
      - Gender: ${gender}
      - Additional Preferences: ${JSON.stringify(preferences)}

      For each outfit suggestion, provide:
      1. Complete outfit description
      2. Key pieces needed
      3. Color scheme
      4. Style notes
      5. Occasion suitability
      6. Shopping suggestions (generic brands/types)
      7. Styling tips

      Return as a JSON array of outfit objects.`;

      const result = await this.models.gemini.generateContent(prompt);
      const response = result.response.text();

      try {
        const suggestions = JSON.parse(response);
        return Array.isArray(suggestions) ? suggestions : [suggestions];
      } catch (parseError) {
        // If JSON parsing fails, create structured response from text
        return this.parseTextToSuggestions(response);
      }

    } catch (error) {
      logger.error('Look suggestions generation failed:', error);
      return this.fallbackLookSuggestions(params);
    }
  }

  /**
   * Generate visual representations of looks
   */
  async generateLookVisuals(suggestions, inputImages) {
    // This would integrate with image generation APIs
    // For now, return placeholder visuals
    return suggestions.map((suggestion, index) => ({
      suggestionId: index,
      visualUrl: null, // Would be actual generated image URL
      thumbnailUrl: null,
      description: suggestion.description || 'Generated look visual'
    }));
  }

  /**
   * Call external AI render API
   */
  async callExternalRenderAPI(params) {
    try {
      const response = await axios.post(config.AI_RENDER_SERVICE_URL, params, {
        timeout: 5 * 60 * 1000, // 5 minutes timeout
        headers: {
          'Authorization': `Bearer ${config.AI_RENDER_API_KEY}`,
          'Content-Type': 'application/json'
        }
      });

      return response.data;

    } catch (error) {
      logger.error('External AI render API call failed:', error);
      throw new Error('AI render service unavailable');
    }
  }

  /**
   * Mock render generation for development
   */
  async mockRenderGeneration(processedImages) {
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Return mock result
    return {
      renderedImageUrl: processedImages.baseImage, // Use base image as placeholder
      confidence: 0.85,
      processingTime: 10000,
      metadata: {
        model: 'mock-v1',
        parameters: {
          style: 'realistic',
          quality: 'high'
        }
      }
    };
  }

  /**
   * Preprocess images for AI rendering
   */
  async preprocessRenderImages(baseImagePath, garmentImagePath) {
    // Get signed URLs for images
    const { data: baseImageUrl } = await this.supabase.storage
      .from('images')
      .createSignedUrl(baseImagePath, 3600);

    const { data: garmentImageUrl } = await this.supabase.storage
      .from('images') 
      .createSignedUrl(garmentImagePath, 3600);

    return {
      baseImage: baseImageUrl.signedUrl,
      garmentImage: garmentImageUrl.signedUrl
    };
  }

  /**
   * Post-process render result
   */
  async postprocessRenderResult(renderResult, quality) {
    // This would involve image optimization, watermarking for free users, etc.
    return {
      ...renderResult,
      publicUrl: renderResult.renderedImageUrl,
      thumbnailUrl: renderResult.thumbnailUrl || renderResult.renderedImageUrl,
      quality: quality
    };
  }

  /**
   * Update look generation status
   */
  async updateLookStatus(lookId, status, metadata = {}) {
    try {
      const updateData = {
        status,
        metadata: {
          ...metadata,
          updated_at: new Date().toISOString()
        }
      };

      if (status === 'completed') {
        updateData.completed_at = new Date().toISOString();
      }

      await this.supabase
        .from('looks_generated')
        .update(updateData)
        .eq('id', lookId);

    } catch (error) {
      logger.error('Failed to update look status:', error);
    }
  }

  /**
   * Update render status
   */
  async updateRenderStatus(renderId, status, metadata = {}) {
    try {
      const updateData = {
        status,
        metadata: {
          ...metadata,
          updated_at: new Date().toISOString()
        }
      };

      if (status === 'completed') {
        updateData.completed_at = new Date().toISOString();
      }

      await this.supabase
        .from('renders')
        .update(updateData)
        .eq('id', renderId);

    } catch (error) {
      logger.error('Failed to update render status:', error);
    }
  }

  /**
   * Store look generation results
   */
  async storeLookResults(lookId, results) {
    try {
      await this.supabase
        .from('looks_generated')
        .update({
          result_images: results.visuals.map(v => v.visualUrl).filter(Boolean),
          suggestions: results.suggestions,
          analysis_data: results.analysis,
          completed_at: new Date().toISOString()
        })
        .eq('id', lookId);

    } catch (error) {
      logger.error('Failed to store look results:', error);
      throw error;
    }
  }

  /**
   * Store render result
   */
  async storeRenderResult(renderId, result) {
    try {
      await this.supabase
        .from('renders')
        .update({
          result_url: result.publicUrl,
          thumbnail_url: result.thumbnailUrl,
          metadata: {
            ...result.metadata,
            confidence: result.confidence,
            processing_time: result.processingTime
          },
          completed_at: new Date().toISOString()
        })
        .eq('id', renderId);

    } catch (error) {
      logger.error('Failed to store render result:', error);
      throw error;
    }
  }

  /**
   * Notify user via WebSocket
   */
  notifyUser(userId, event, data) {
    try {
      // This would be called from the main application context
      // For now, just log the notification
      logger.info('User notification:', { userId, event, data });
    } catch (error) {
      logger.error('Failed to notify user:', error);
    }
  }

  /**
   * Fallback image analysis
   */
  fallbackImageAnalysis(imageUrls) {
    return imageUrls.map(url => ({
      imageUrl: url,
      analysis: {
        type: 'unknown',
        colors: ['#808080'],
        style: 'casual',
        description: 'Image analysis not available'
      },
      confidence: 0.1
    }));
  }

  /**
   * Fallback look suggestions
   */
  fallbackLookSuggestions(params) {
    const { style, occasion, gender } = params;
    
    return [
      {
        id: 1,
        name: `${style} ${occasion} look`,
        description: `A ${style} outfit perfect for ${occasion} occasions`,
        pieces: ['Top', 'Bottom', 'Shoes'],
        colors: ['#000000', '#FFFFFF'],
        styleNotes: `Classic ${style} styling`,
        occasionSuitability: occasion,
        shoppingSuggestions: ['Department stores', 'Online retailers'],
        stylingTips: [`Perfect for ${gender} ${style} look`]
      }
    ];
  }

  /**
   * Parse text response to structured suggestions
   */
  parseTextToSuggestions(text) {
    // Simple parsing for text responses
    const sections = text.split('\n\n');
    return sections.slice(0, 5).map((section, index) => ({
      id: index + 1,
      description: section.trim(),
      name: `Look ${index + 1}`,
      pieces: [],
      colors: [],
      styleNotes: '',
      occasionSuitability: '',
      shoppingSuggestions: [],
      stylingTips: []
    }));
  }

  /**
   * Ensure AI Pipeline is initialized
   */
  async ensureInitialized() {
    if (!this.isInitialized) {
      await this.initialize();
    }
  }

  /**
   * Health check for AI services
   */
  async healthCheck() {
    const health = {
      status: 'healthy',
      services: {},
      timestamp: new Date().toISOString()
    };

    try {
      await this.ensureInitialized();

      // Check Gemini AI
      if (this.models.gemini) {
        try {
          const testResult = await this.models.gemini.generateContent('Hello');
          health.services.gemini = 'available';
        } catch (error) {
          health.services.gemini = 'unavailable';
          health.status = 'degraded';
        }
      } else {
        health.services.gemini = 'not_configured';
      }

      // Check external render service
      if (config.AI_RENDER_SERVICE_URL) {
        try {
          await axios.get(config.AI_RENDER_SERVICE_URL + '/health', { timeout: 5000 });
          health.services.renderAPI = 'available';
        } catch (error) {
          health.services.renderAPI = 'unavailable';
          health.status = 'degraded';
        }
      } else {
        health.services.renderAPI = 'not_configured';
      }

      return health;

    } catch (error) {
      logger.error('AI Pipeline health check failed:', error);
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

// Export singleton instance
module.exports = new AIPipeline();