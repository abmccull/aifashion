/**
 * AI Prompt Templates for Virtual Try-On Generation
 * Using Gemini Nano Banana for fashion try-on rendering
 */

const AI_PROMPTS = {
  /**
   * Main virtual try-on prompt template
   * Variables: {garmentType}, {garmentColor}, {fabricType}, {fitStyle}, {userHeight}
   */
  VIRTUAL_TRYON: {
    system: `You are an AI fashion try-on assistant specializing in realistic garment visualization.
Generate photorealistic images showing how clothing items look when worn.
Maintain accurate body proportions, natural lighting, and realistic fabric physics.
Preserve the user's pose, skin tone, and body shape while changing only the clothing.`,
    
    main: `Generate a virtual try-on image with the following specifications:

GARMENT DETAILS:
- Type: {garmentType}
- Color: {garmentColor}
- Material: {fabricType}
- Fit: {fitStyle}
- Size: {garmentSize}

RENDERING REQUIREMENTS:
- Maintain original body pose and proportions
- Preserve facial features and skin tone
- Apply realistic fabric draping and shadows
- Match lighting conditions from base photo
- Ensure natural garment fit based on body measurements
- Height reference: {userHeight}cm

QUALITY PARAMETERS:
- Photorealistic rendering
- Natural fabric texture and wrinkles
- Accurate color representation
- Proper garment boundaries (no floating elements)
- Seamless integration with body contours

OUTPUT: High-quality fashion try-on visualization`,

    variations: {
      casual: 'Apply relaxed, everyday styling with natural wrinkles and comfortable fit',
      formal: 'Apply crisp, professional styling with sharp lines and tailored fit',
      athletic: 'Apply performance-oriented fit with stretch fabric behavior',
      oversized: 'Apply trendy oversized styling with intentional draping',
      fitted: 'Apply body-hugging fit with emphasis on silhouette'
    }
  },

  /**
   * Image preprocessing prompts
   */
  PREPROCESSING: {
    POSE_DETECTION: `Detect and extract human pose keypoints:
- Identify body landmarks (shoulders, elbows, wrists, hips, knees, ankles)
- Calculate pose confidence score
- Determine body orientation and stance
- Extract body segmentation mask`,

    GARMENT_EXTRACTION: `Extract garment from image:
- Remove background completely
- Identify garment boundaries
- Preserve garment texture and details
- Detect garment category and attributes
- Clean edges for seamless compositing`,

    BODY_MEASUREMENT: `Estimate body measurements from image:
- Use height reference: {userHeight}cm
- Calculate proportional measurements
- Identify body type and shape
- Determine garment size recommendations`
  },

  /**
   * Style transfer prompts
   */
  STYLE_VARIATIONS: {
    COLOR_CHANGE: `Change garment color to {targetColor} while:
- Preserving texture and pattern details
- Maintaining shadows and highlights
- Keeping fabric properties intact
- Ensuring natural color gradients`,

    PATTERN_ADD: `Add {patternType} pattern to garment:
- Scale pattern appropriately for garment size
- Follow fabric contours and draping
- Maintain realistic perspective
- Preserve original garment structure`,

    FABRIC_CHANGE: `Transform fabric to {targetFabric}:
- Apply appropriate texture and sheen
- Adjust draping behavior
- Modify wrinkle patterns
- Update light reflection properties`
  },

  /**
   * Background options for premium users
   */
  BACKGROUNDS: {
    ORIGINAL: 'Preserve original background from user photo',
    STUDIO: 'Professional white studio background with soft shadows',
    OUTDOOR: 'Natural outdoor setting with soft daylight',
    URBAN: 'Modern city street background with urban atmosphere',
    MINIMAL: 'Clean, minimalist gradient background',
    CUSTOM: 'Apply custom background: {backgroundDescription}'
  },

  /**
   * Error recovery prompts
   */
  FALLBACK: {
    SIMPLE: `Generate basic try-on preview:
- Overlay garment on body
- Apply basic scaling and positioning
- Match general proportions
- Simple color adjustment`,

    ENHANCEMENT: `Enhance existing try-on result:
- Improve edge blending
- Correct color matching
- Fix floating artifacts
- Smooth transitions`
  },

  /**
   * Batch processing for premium users
   */
  BATCH: {
    MULTIPLE_ITEMS: `Generate try-on for multiple garments:
Items: {garmentList}
- Process each item individually
- Maintain consistent body pose
- Apply same lighting conditions
- Generate comparison grid`,

    SIZE_VARIATIONS: `Generate size comparison:
Base size: {baseSize}
Variations: {sizeList}
- Show fit differences
- Highlight problem areas
- Suggest best fit`
  }
};

/**
 * Generate a complete prompt for virtual try-on
 * @param {Object} params - Parameters for prompt generation
 * @returns {string} - Complete formatted prompt
 */
function generateTryOnPrompt(params) {
  const {
    garmentType = 'shirt',
    garmentColor = 'white',
    fabricType = 'cotton',
    fitStyle = 'regular',
    garmentSize = 'M',
    userHeight = 170,
    bodyType = 'average',
    stylePreference = 'casual',
    background = 'ORIGINAL'
  } = params;

  let prompt = AI_PROMPTS.VIRTUAL_TRYON.main
    .replace('{garmentType}', garmentType)
    .replace('{garmentColor}', garmentColor)
    .replace('{fabricType}', fabricType)
    .replace('{fitStyle}', fitStyle)
    .replace('{garmentSize}', garmentSize)
    .replace('{userHeight}', userHeight);

  // Add style variation
  if (AI_PROMPTS.VIRTUAL_TRYON.variations[stylePreference]) {
    prompt += '\n\nSTYLE GUIDANCE:\n' + AI_PROMPTS.VIRTUAL_TRYON.variations[stylePreference];
  }

  // Add background preference
  if (background !== 'ORIGINAL') {
    prompt += '\n\nBACKGROUND:\n' + AI_PROMPTS.BACKGROUNDS[background];
  }

  // Add body type considerations
  prompt += `\n\nBODY TYPE CONSIDERATIONS:\n- Body type: ${bodyType}\n- Adjust garment fit accordingly`;

  return prompt;
}

/**
 * Generate preprocessing prompt
 * @param {string} task - Preprocessing task type
 * @param {Object} params - Task parameters
 * @returns {string} - Formatted preprocessing prompt
 */
function generatePreprocessingPrompt(task, params = {}) {
  let prompt = AI_PROMPTS.PREPROCESSING[task] || '';
  
  // Replace any parameters
  Object.keys(params).forEach(key => {
    prompt = prompt.replace(`{${key}}`, params[key]);
  });
  
  return prompt;
}

/**
 * Generate style variation prompt
 * @param {string} variation - Type of style variation
 * @param {Object} params - Variation parameters
 * @returns {string} - Formatted style prompt
 */
function generateStylePrompt(variation, params = {}) {
  let prompt = AI_PROMPTS.STYLE_VARIATIONS[variation] || '';
  
  Object.keys(params).forEach(key => {
    prompt = prompt.replace(`{${key}}`, params[key]);
  });
  
  return prompt;
}

/**
 * Quality control parameters for image generation
 */
const QUALITY_PARAMS = {
  resolution: '1024x1536',  // Portrait orientation for full body
  quality: 'high',
  samples: 1,
  guidance_scale: 7.5,
  inference_steps: 50,
  negative_prompt: `low quality, blurry, distorted, disfigured, bad anatomy, 
                    wrong proportions, extra limbs, missing limbs, floating limbs, 
                    disconnected limbs, mutation, mutated, ugly, disgusting, 
                    amputation, bad hands, bad feet, backwards limbs, 
                    unrealistic fabric, unnatural poses, multiple people`
};

/**
 * Prompt optimization tips
 */
const OPTIMIZATION_TIPS = {
  garmentType: {
    shirt: 'Include collar style, sleeve length, button details',
    pants: 'Specify rise, leg cut, hem style',
    dress: 'Include length, neckline, sleeve style',
    jacket: 'Specify lapel style, closure type, length',
    shoes: 'Include heel height, toe shape, material'
  },
  fabricType: {
    cotton: 'Natural wrinkles, matte finish, soft draping',
    silk: 'Smooth surface, subtle sheen, fluid draping',
    denim: 'Structured, visible texture, minimal draping',
    wool: 'Textured surface, structured draping, matte',
    polyester: 'Smooth, slight sheen, holds shape'
  },
  fitStyle: {
    slim: 'Close to body, minimal excess fabric',
    regular: 'Standard fit with comfortable room',
    relaxed: 'Looser fit with more fabric',
    oversized: 'Intentionally large with dramatic draping',
    tailored: 'Precise fit following body contours'
  }
};

module.exports = {
  AI_PROMPTS,
  generateTryOnPrompt,
  generatePreprocessingPrompt,
  generateStylePrompt,
  QUALITY_PARAMS,
  OPTIMIZATION_TIPS
};