# AI Fashion Try-On API Documentation

## Table of Contents
1. [API Overview](#api-overview)
2. [Authentication](#authentication)
3. [Rate Limiting](#rate-limiting)
4. [API Versioning](#api-versioning)
5. [Core Endpoints](#core-endpoints)
6. [WebSocket Events](#websocket-events)
7. [Error Handling](#error-handling)
8. [Testing Examples](#testing-examples)

## API Overview

The AI Fashion Try-On API provides comprehensive endpoints for managing virtual fashion experiences, including user photo management, wardrobe items, AI-powered try-on rendering, outfit combinations, and subscription services.

**Base URL:** `https://api.fashiontryon.ai`

**Content-Type:** `application/json`

**API Version:** `v1`

## Authentication

### API Key Authentication
All API requests require authentication using an API key in the request headers:

```
Authorization: Bearer YOUR_API_KEY
```

### User Token Authentication
For user-specific operations, include the user token:

```
X-User-Token: USER_JWT_TOKEN
```

### Rate Limiting Headers
The API includes rate limiting information in response headers:

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1640995200
```

## Rate Limiting

- **Standard Tier:** 1,000 requests per hour
- **Premium Tier:** 10,000 requests per hour
- **Enterprise Tier:** 100,000 requests per hour

Rate limits are applied per API key and reset every hour.

## API Versioning

The API uses URL path versioning:
- Current version: `v1`
- Deprecated versions are supported for 12 months
- Version deprecation notices are sent via email and API headers

## Core Endpoints

### 1. Upload User Photo

Upload a user's photo for virtual try-on. Users can upload up to 10 photos from different angles.

**Endpoint:** `POST /v1/user-photos`

**Headers:**
```
Authorization: Bearer YOUR_API_KEY
X-User-Token: USER_JWT_TOKEN
Content-Type: multipart/form-data
```

**Request Body:**
```
image: [File] - User photo (JPEG/PNG, max 10MB)
metadata: {
  "angle": "front|side|back|three-quarter",
  "photoType": "full-body|upper-body|lower-body",
  "height": 170,
  "bodyMeasurements": {
    "chest": 38,
    "waist": 32,
    "hips": 40
  },
  "isDefault": true,
  "tags": ["casual", "formal", "outdoor"]
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "photoId": "photo_abc123",
    "userId": "user_xyz789",
    "uploadUrl": "https://storage.fashiontryon.ai/user-photos/abc123.jpg",
    "thumbnailUrl": "https://storage.fashiontryon.ai/user-photos/abc123_thumb.jpg",
    "processingStatus": "analyzing",
    "metadata": {
      "angle": "front",
      "photoType": "full-body",
      "height": 170,
      "bodyMeasurements": {
        "chest": 38,
        "waist": 32,
        "hips": 40
      },
      "isDefault": true,
      "poseConfidence": 0.95,
      "qualityScore": 0.88
    },
    "photoCount": "3/10",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

**Error Responses:**
- `400 Bad Request` - Invalid image format or size
- `401 Unauthorized` - Invalid or missing API key
- `413 Payload Too Large` - Image exceeds size limit

### 2. Add Clothing Item to Wardrobe

Upload a clothing item to the user's virtual wardrobe for try-on combinations.

**Endpoint:** `POST /v1/wardrobe`

**Headers:**
```
Authorization: Bearer YOUR_API_KEY
X-User-Token: USER_JWT_TOKEN
Content-Type: multipart/form-data
```

**Request Body:**
```
image: [File] - Clothing item image (JPEG/PNG, max 10MB)
metadata: {
  "category": "tops|bottoms|dresses|outerwear|shoes|accessories",
  "subcategory": "t-shirt|jeans|blazer|sneakers|etc",
  "brand": "Brand Name",
  "productName": "Classic White T-Shirt",
  "color": ["white", "primary"],
  "pattern": "solid|striped|floral|checkered",
  "material": "cotton|polyester|wool|silk",
  "size": "XS|S|M|L|XL|XXL",
  "price": 29.99,
  "purchaseLink": "https://retailer.com/product/123",
  "occasion": ["casual", "work", "party", "sport"],
  "season": ["spring", "summer", "fall", "winter"],
  "tags": ["comfortable", "versatile", "trending"]
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "itemId": "item_def456",
    "wardrobeId": "wardrobe_user_xyz789",
    "uploadUrl": "https://storage.fashiontryon.ai/wardrobe/def456.jpg",
    "thumbnailUrl": "https://storage.fashiontryon.ai/wardrobe/def456_thumb.jpg",
    "processingStatus": "extracting_features",
    "metadata": {
      "category": "tops",
      "subcategory": "t-shirt",
      "brand": "Brand Name",
      "productName": "Classic White T-Shirt",
      "color": ["white"],
      "pattern": "solid",
      "material": "cotton",
      "size": "M",
      "price": 29.99,
      "purchaseLink": "https://retailer.com/product/123",
      "occasion": ["casual"],
      "season": ["summer"],
      "aiExtractedFeatures": {
        "neckline": "crew",
        "sleeveLength": "short",
        "fit": "regular",
        "hemLength": "hip"
      }
    },
    "compatibilityScore": 0.92,
    "createdAt": "2024-01-15T10:35:00Z"
  }
}
```

### 3. Create Virtual Try-On

Generate an AI-powered virtual try-on by combining user photos with clothing items.

**Endpoint:** `POST /v1/renders`

**Headers:**
```
Authorization: Bearer YOUR_API_KEY
X-User-Token: USER_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "userPhotoId": "photo_abc123",
  "outfitItems": {
    "top": "item_def456",
    "bottom": "item_ghi789",
    "shoes": "item_jkl012",
    "accessories": ["item_mno345", "item_pqr678"]
  },
  "renderOptions": {
    "quality": "standard|high|ultra",
    "outputFormat": "jpeg|png|webp",
    "resolution": "1024x1536|2048x3072|4096x6144",
    "background": {
      "type": "original|solid|gradient|scene",
      "value": "#FFFFFF|outdoor|studio|street"
    },
    "lighting": "natural|studio|dramatic|original",
    "poseAdjustment": "auto|manual",
    "fitAdjustment": {
      "autoFit": true,
      "tightness": "loose|regular|fitted"
    }
  },
  "stylePreferences": {
    "occasion": "casual|formal|party|business",
    "season": "summer|winter|allseason"
  },
  "webhookUrl": "https://your-app.com/webhooks/tryon-complete"
}
```

**Response (202 Accepted):**
```json
{
  "success": true,
  "data": {
    "tryOnId": "tryon_ghi789",
    "status": "queued",
    "estimatedTime": 45,
    "queuePosition": 3,
    "outfit": {
      "userPhotoId": "photo_abc123",
      "items": {
        "top": {
          "itemId": "item_def456",
          "name": "Classic White T-Shirt",
          "brand": "Brand Name"
        },
        "bottom": {
          "itemId": "item_ghi789",
          "name": "Blue Jeans",
          "brand": "Denim Co"
        }
      },
      "totalPrice": 89.98,
      "styleScore": 0.88
    },
    "renderOptions": {
      "quality": "high",
      "outputFormat": "png",
      "resolution": "2048x3072"
    },
    "createdAt": "2024-01-15T10:40:00Z"
  }
}
```

### 4. Get Try-On Status

Retrieve the status and result of a virtual try-on generation.

**Endpoint:** `GET /v1/tryons/:id`

**Headers:**
```
Authorization: Bearer YOUR_API_KEY
X-User-Token: USER_JWT_TOKEN
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "tryOnId": "tryon_ghi789",
    "status": "completed|processing|queued|failed",
    "progress": 100,
    "result": {
      "imageUrl": "https://storage.fashiontryon.ai/tryons/ghi789.png",
      "thumbnailUrl": "https://storage.fashiontryon.ai/tryons/ghi789_thumb.jpg",
      "compareUrl": "https://storage.fashiontryon.ai/tryons/ghi789_compare.jpg",
      "processingTime": 42,
      "quality": {
        "overallScore": 0.92,
        "fitAccuracy": 0.95,
        "renderQuality": 0.89,
        "naturalness": 0.91
      }
    },
    "outfit": {
      "lookName": "Casual Summer Style",
      "items": ["item_def456", "item_ghi789"],
      "totalPrice": 89.98,
      "purchaseLinks": [
        {
          "itemId": "item_def456",
          "link": "https://retailer.com/product/123"
        }
      ]
    },
    "aiInsights": {
      "fitFeedback": "The outfit fits well with your body type",
      "styleSuggestions": ["Try pairing with white sneakers", "Add a denim jacket for cooler weather"],
      "similarLooks": ["tryon_xyz123", "tryon_abc456"]
    },
    "createdAt": "2024-01-15T10:40:00Z",
    "completedAt": "2024-01-15T10:41:30Z"
  }
}
```

**Status Values:**
- `queued` - Job is waiting in queue
- `processing` - Job is being rendered
- `completed` - Job finished successfully
- `failed` - Job failed with error

### 5. Get Outfit Recommendations

Get AI-powered outfit recommendations based on user preferences and wardrobe.

**Endpoint:** `POST /v1/recommendations/outfits`

**Headers:**
```
Authorization: Bearer YOUR_API_KEY
X-User-Token: USER_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "occasion": "casual|formal|party|business|date|sport",
  "season": "spring|summer|fall|winter",
  "weather": {
    "temperature": 25,
    "conditions": "sunny|cloudy|rainy|snowy"
  },
  "stylePreferences": ["minimalist", "trendy", "classic"],
  "excludeItems": ["item_123", "item_456"],
  "priceRange": {
    "min": 0,
    "max": 500
  },
  "useExistingWardrobe": true,
  "includeNewItems": true
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "recommendations": [
      {
        "outfitId": "outfit_rec_123",
        "name": "Smart Casual Friday",
        "items": {
          "top": {
            "itemId": "item_abc",
            "name": "Navy Blazer",
            "source": "wardrobe"
          },
          "bottom": {
            "itemId": "item_def",
            "name": "Chino Pants",
            "source": "suggestion",
            "purchaseLink": "https://store.com/chinos"
          }
        },
        "totalPrice": 120.00,
        "matchScore": 0.94,
        "reasoning": "Perfect blend of professional and casual for your style",
        "tryOnPreview": "https://storage.fashiontryon.ai/previews/rec_123.jpg"
      }
    ],
    "styleInsights": {
      "trendingNow": ["oversized blazers", "neutral tones"],
      "personalTips": ["Your wardrobe could use more versatile basics"]
    }
  }
}
```

### 6. Verify IAP Receipts

Verify In-App Purchase receipts for subscription validation.

**Endpoint:** `POST /v1/subscriptions/verify`

**Headers:**
```
Authorization: Bearer YOUR_API_KEY
X-User-Token: USER_JWT_TOKEN
Content-Type: application/json
```

**Request Body:**
```json
{
  "platform": "ios|android",
  "receiptData": "base64_encoded_receipt_data",
  "productId": "fashion_tryon_premium_monthly|fashion_tryon_premium_yearly",
  "transactionId": "transaction_123456"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "valid": true,
    "subscription": {
      "productId": "fashion_tryon_premium_monthly",
      "transactionId": "transaction_123456",
      "originalTransactionId": "original_123456",
      "purchaseDate": "2024-01-15T10:00:00Z",
      "expiresDate": "2024-02-15T10:00:00Z",
      "isActive": true,
      "isInTrialPeriod": false,
      "autoRenewStatus": true
    }
  }
}
```

### 7. Wardrobe Analytics

Get analytics and insights about the user's wardrobe.

**Endpoint:** `GET /v1/wardrobe/analytics`

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "overview": {
      "totalItems": 47,
      "totalValue": 2840.50,
      "categories": {
        "tops": 18,
        "bottoms": 12,
        "dresses": 5,
        "outerwear": 7,
        "shoes": 5
      }
    },
    "insights": {
      "dominantColors": ["black", "white", "navy"],
      "dominantStyle": "casual chic",
      "mostWornItems": ["item_123", "item_456"],
      "underutilized": ["item_789", "item_012"],
      "costPerWear": {
        "average": 12.50,
        "best": {"itemId": "item_123", "cpw": 2.30}
      }
    },
    "recommendations": {
      "gaps": ["white sneakers", "casual blazer"],
      "versatilePieces": ["white button-down", "black jeans"],
      "seasonalNeeds": ["light jacket for spring"]
    },
    "sustainability": {
      "averageWearCount": 15,
      "sustainabilityScore": 0.78,
      "tips": ["Consider donating items worn less than 3 times"]
    }
  }
}
```

### 8. Subscription Webhooks

Configure webhooks to receive real-time subscription updates.

**Webhook URL Configuration:**
Set your webhook endpoint in the developer dashboard or via API.

**Webhook Events:**
- `subscription.created`
- `subscription.renewed`
- `subscription.cancelled`
- `subscription.expired`
- `subscription.billing_issue`

**Webhook Payload Example:**
```json
{
  "event": "subscription.renewed",
  "timestamp": "2024-01-15T10:00:00Z",
  "data": {
    "userId": "user_123",
    "subscriptionId": "sub_456",
    "productId": "fashion_tryon_premium_monthly",
    "expiresDate": "2024-02-15T10:00:00Z",
    "renewalDate": "2024-01-15T10:00:00Z"
  }
}
```

**Webhook Verification:**
Each webhook includes a signature header for verification:
```
X-Nano-Signature: sha256=signature_hash
```

## WebSocket Events

Connect to real-time updates via WebSocket.

**WebSocket URL:** `wss://api.fashiontryon.ai/ws`

**Authentication:**
```javascript
ws.send(JSON.stringify({
  type: 'auth',
  token: 'YOUR_API_KEY',
  userToken: 'USER_JWT_TOKEN'
}));
```

### Event Types

#### 1. Try-On Progress Updates
```javascript
{
  "type": "tryon.progress",
  "data": {
    "tryOnId": "tryon_ghi789",
    "status": "processing",
    "progress": 65,
    "currentStep": "applying_garments",
    "estimatedTimeRemaining": 15
  }
}
```

#### 2. Try-On Completion
```javascript
{
  "type": "tryon.completed",
  "data": {
    "tryOnId": "tryon_ghi789",
    "status": "completed",
    "result": {
      "imageUrl": "https://storage.fashiontryon.ai/tryons/ghi789.png",
      "thumbnailUrl": "https://storage.fashiontryon.ai/tryons/ghi789_thumb.jpg",
      "outfit": {
        "name": "Summer Casual",
        "totalPrice": 89.99
      }
    }
  }
}
```

#### 3. Subscription Updates
```javascript
{
  "type": "subscription.updated",
  "data": {
    "userId": "user_123",
    "subscriptionStatus": "active",
    "expiresDate": "2024-02-15T10:00:00Z"
  }
}
```

## Error Handling

### Standard Error Response Format
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": "Additional error details",
    "timestamp": "2024-01-15T10:45:00Z",
    "requestId": "req_123456"
  }
}
```

### Error Codes

#### Authentication Errors (4xx)
- `AUTH_MISSING` (401) - No authentication provided
- `AUTH_INVALID` (401) - Invalid API key or token
- `AUTH_EXPIRED` (401) - Token has expired
- `PERMISSION_DENIED` (403) - Insufficient permissions

#### Client Errors (4xx)
- `BAD_REQUEST` (400) - Invalid request format
- `VALIDATION_FAILED` (422) - Request validation failed
- `RESOURCE_NOT_FOUND` (404) - Requested resource not found
- `RATE_LIMIT_EXCEEDED` (429) - Rate limit exceeded

#### Server Errors (5xx)
- `INTERNAL_ERROR` (500) - Internal server error
- `SERVICE_UNAVAILABLE` (503) - Service temporarily unavailable
- `PROCESSING_FAILED` (500) - Render processing failed

## Testing Examples

### cURL Examples

#### Upload Base Look
```bash
curl -X POST \
  https://api.fashiontryon.ai/v1/user-photos \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "X-User-Token: USER_JWT_TOKEN" \
  -F "image=@user_photo.jpg" \
  -F 'metadata={"angle":"front","photoType":"full-body","height":170,"isDefault":true}'
```

#### Create Virtual Try-On
```bash
curl -X POST \
  https://api.fashiontryon.ai/v1/tryons \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "X-User-Token: USER_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "userPhotoId": "photo_abc123",
    "outfitItems": {
      "top": "item_def456",
      "bottom": "item_ghi789"
    },
    "renderOptions": {
      "quality": "high",
      "outputFormat": "png",
      "resolution": "2048x3072"
    }
  }'
```

#### Get Try-On Status
```bash
curl -X GET \
  https://api.fashiontryon.ai/v1/tryons/tryon_ghi789 \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "X-User-Token: USER_JWT_TOKEN"
```

#### Verify IAP Receipt
```bash
curl -X POST \
  https://api.fashiontryon.ai/v1/subscriptions/verify \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "X-User-Token: USER_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "ios",
    "receiptData": "base64_encoded_receipt_data",
    "productId": "fashion_tryon_premium_monthly",
    "transactionId": "transaction_123456"
  }'
```

### Postman Collection

#### Environment Variables
```json
{
  "baseUrl": "https://api.fashiontryon.ai",
  "apiKey": "YOUR_API_KEY",
  "userToken": "USER_JWT_TOKEN"
}
```

#### Upload User Photo Request
```json
{
  "method": "POST",
  "url": "{{baseUrl}}/v1/user-photos",
  "headers": {
    "Authorization": "Bearer {{apiKey}}",
    "X-User-Token": "{{userToken}}"
  },
  "body": {
    "mode": "formdata",
    "formdata": [
      {
        "key": "image",
        "type": "file",
        "src": "/path/to/user_photo.jpg"
      },
      {
        "key": "metadata",
        "type": "text",
        "value": "{\"angle\":\"front\",\"photoType\":\"full-body\",\"height\":170,\"isDefault\":true}"
      }
    ]
  }
}
```

### JavaScript SDK Example
```javascript
const fashionTryOnAPI = new FashionTryOnAPI({
  apiKey: 'YOUR_API_KEY',
  userToken: 'USER_JWT_TOKEN'
});

// Upload user photo
const photo = await fashionTryOnAPI.userPhotos.create({
  image: file,
  metadata: {
    angle: 'front',
    photoType: 'full-body',
    height: 170,
    isDefault: true
  }
});

// Create virtual try-on
const tryOn = await fashionTryOnAPI.tryOns.create({
  userPhotoId: photo.photoId,
  outfitItems: {
    top: 'item_def456',
    bottom: 'item_ghi789'
  },
  renderOptions: {
    quality: 'high',
    outputFormat: 'png',
    resolution: '2048x3072'
  }
});

// Get try-on status
const status = await fashionTryOnAPI.tryOns.get(tryOn.tryOnId);
```

### WebSocket Testing
```javascript
const ws = new WebSocket('wss://api.fashiontryon.ai/ws');

ws.onopen = function() {
  // Authenticate
  ws.send(JSON.stringify({
    type: 'auth',
    token: 'YOUR_API_KEY',
    userToken: 'USER_JWT_TOKEN'
  }));
  
  // Subscribe to render updates
  ws.send(JSON.stringify({
    type: 'subscribe',
    events: ['tryon.progress', 'tryon.completed']
  }));
};

ws.onmessage = function(event) {
  const data = JSON.parse(event.data);
  console.log('Received:', data);
  
  if (data.type === 'tryon.completed') {
    console.log('Try-on completed:', data.data.result.imageUrl);
  }
};
```

---

## Support

For API support, please contact:
- Email: api-support@fashiontryon.ai
- Documentation: https://docs.fashiontryon.ai
- Status Page: https://status.fashiontryon.ai
- Developer Portal: https://developers.fashiontryon.ai

**API Version:** v1.0.0  
**Last Updated:** 2024-01-15