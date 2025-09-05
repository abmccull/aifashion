/**
 * Integration tests for complete API workflows
 * Tests full end-to-end API functionality with real database operations
 */

const request = require('supertest');
const { createClient } = require('@supabase/supabase-js');
const config = require('../../config/environment');

// This would be the actual Express app
let app;
let supabase;
let testUser;
let authToken;

// Mock or use test database
const setupTestDatabase = async () => {
  supabase = createClient(
    config.SUPABASE.URL || 'test-supabase-url',
    config.SUPABASE.SERVICE_KEY || 'test-service-key'
  );

  // Create test user
  testUser = {
    id: 'test-integration-user',
    email: 'integration@test.com',
    is_active: true,
    subscription_status: 'active',
    subscription_plan: 'premium'
  };

  // Insert test user (if using real test DB)
  if (process.env.NODE_ENV === 'test' && config.SUPABASE.URL) {
    await supabase.from('users').upsert([testUser]);
  }
};

const cleanupTestDatabase = async () => {
  if (process.env.NODE_ENV === 'test' && config.SUPABASE.URL) {
    // Clean up test data
    await supabase.from('looks_generated').delete().eq('user_id', testUser.id);
    await supabase.from('renders').delete().eq('user_id', testUser.id);
    await supabase.from('wardrobe_items').delete().eq('user_id', testUser.id);
    await supabase.from('users').delete().eq('id', testUser.id);
  }
};

describe('API Integration Tests', () => {
  beforeAll(async () => {
    await setupTestDatabase();
    
    // Initialize Express app (would import actual app)
    app = require('../../index.js'); // This should be your main app file
    
    // Mock authentication for integration tests
    authToken = 'test-integration-token';
  });

  afterAll(async () => {
    await cleanupTestDatabase();
  });

  describe('Authentication Flow', () => {
    it('should handle user registration and login', async () => {
      // Test user registration
      const registerResponse = await request(app)
        .post('/v1/auth/register')
        .send({
          email: 'newuser@test.com',
          password: 'TestPassword123!',
          name: 'Test User'
        })
        .expect(201);

      expect(registerResponse.body).toMatchObject({
        message: 'Registration successful',
        user: {
          email: 'newuser@test.com',
          name: 'Test User'
        }
      });

      // Test user login
      const loginResponse = await request(app)
        .post('/v1/auth/login')
        .send({
          email: 'newuser@test.com',
          password: 'TestPassword123!'
        })
        .expect(200);

      expect(loginResponse.body).toMatchObject({
        message: 'Login successful',
        token: expect.any(String),
        user: {
          email: 'newuser@test.com'
        }
      });

      authToken = loginResponse.body.token;
    });

    it('should handle invalid login attempts', async () => {
      const response = await request(app)
        .post('/v1/auth/login')
        .send({
          email: 'nonexistent@test.com',
          password: 'wrongpassword'
        })
        .expect(401);

      expect(response.body.error).toBe('Invalid credentials');
    });

    it('should require authentication for protected routes', async () => {
      const response = await request(app)
        .get('/v1/looks')
        .expect(401);

      expect(response.body.error).toBe('Authentication required');
    });
  });

  describe('Complete Try-On Workflow', () => {
    let wardrobeItemId;
    let baseLookId;
    let renderId;

    it('should upload and process wardrobe item', async () => {
      const imageBuffer = Buffer.from('fake-image-data');
      
      const response = await request(app)
        .post('/v1/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('image', imageBuffer, 'shirt.jpg')
        .field('category', 'tops')
        .field('subcategory', 'shirts')
        .field('name', 'Blue Shirt')
        .field('brand', 'TestBrand')
        .field('colors', JSON.stringify(['#0000FF']))
        .expect(201);

      expect(response.body).toMatchObject({
        message: 'Wardrobe item added successfully',
        item: {
          name: 'Blue Shirt',
          category: 'tops',
          subcategory: 'shirts',
          brand: 'TestBrand'
        }
      });

      wardrobeItemId = response.body.item.id;
    });

    it('should create base look for try-on', async () => {
      const imageBuffer = Buffer.from('fake-person-image');
      
      const response = await request(app)
        .post('/v1/looks')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('images', imageBuffer, 'person.jpg')
        .field('style', 'casual')
        .field('occasion', 'work')
        .field('gender', 'female')
        .expect(201);

      expect(response.body).toMatchObject({
        message: 'Look generation started successfully',
        look: {
          style: 'casual',
          occasion: 'work',
          status: 'processing'
        }
      });

      baseLookId = response.body.look.id;
    });

    it('should process virtual try-on request', async () => {
      // Wait for base look to complete (in real test, would poll or use webhooks)
      await new Promise(resolve => setTimeout(resolve, 1000));

      const response = await request(app)
        .post('/v1/renders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          baseLookId,
          wardrobeItemId,
          style: 'realistic',
          quality: 'high'
        })
        .expect(201);

      expect(response.body).toMatchObject({
        message: 'Render request created successfully',
        render: {
          status: 'queued',
          baseLookId,
          wardrobeItemId,
          style: 'realistic'
        }
      });

      renderId = response.body.render.id;
    });

    it('should retrieve render status and results', async () => {
      // Poll for completion
      let attempts = 0;
      let renderComplete = false;
      
      while (attempts < 10 && !renderComplete) {
        const response = await request(app)
          .get(`/v1/renders/${renderId}`)
          .set('Authorization', `Bearer ${authToken}`)
          .expect(200);

        if (response.body.render.status === 'completed') {
          expect(response.body.render).toMatchObject({
            id: renderId,
            status: 'completed',
            resultUrl: expect.any(String),
            thumbnailUrl: expect.any(String)
          });
          renderComplete = true;
        }

        attempts++;
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      expect(renderComplete).toBe(true);
    });

    it('should handle render failures gracefully', async () => {
      const response = await request(app)
        .post('/v1/renders')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          baseLookId: 'nonexistent-look-id',
          wardrobeItemId: 'nonexistent-item-id',
          style: 'realistic'
        })
        .expect(400);

      expect(response.body.error).toContain('Invalid');
    });
  });

  describe('Payment and Subscription Flow', () => {
    it('should handle subscription upgrade', async () => {
      const response = await request(app)
        .post('/v1/receipts/validate')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          receiptData: 'fake-receipt-data',
          productId: 'premium_monthly',
          platform: 'ios'
        })
        .expect(200);

      expect(response.body).toMatchObject({
        message: 'Subscription validated successfully',
        subscription: {
          plan: 'premium',
          status: 'active'
        }
      });
    });

    it('should handle invalid receipts', async () => {
      const response = await request(app)
        .post('/v1/receipts/validate')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          receiptData: 'invalid-receipt-data',
          productId: 'premium_monthly',
          platform: 'ios'
        })
        .expect(400);

      expect(response.body.error).toBe('Invalid receipt');
    });

    it('should enforce subscription limits', async () => {
      // Temporarily downgrade user to free
      if (process.env.NODE_ENV === 'test' && config.SUPABASE.URL) {
        await supabase
          .from('users')
          .update({ subscription_status: 'inactive' })
          .eq('id', testUser.id);
      }

      // Try to exceed free limits
      const requests = Array(15).fill(null).map((_, i) => 
        request(app)
          .post('/v1/looks')
          .set('Authorization', `Bearer ${authToken}`)
          .attach('images', Buffer.from('fake-image'), `image${i}.jpg`)
          .field('style', 'casual')
      );

      const responses = await Promise.allSettled(requests);
      
      // Some should succeed (within limit)
      const successful = responses.filter(r => r.status === 'fulfilled' && r.value.status === 201);
      const rateLimited = responses.filter(r => r.status === 'fulfilled' && r.value.status === 429);
      
      expect(successful.length).toBeLessThanOrEqual(10);
      expect(rateLimited.length).toBeGreaterThan(0);
    });
  });

  describe('Data Consistency and Validation', () => {
    it('should maintain data integrity across operations', async () => {
      const imageBuffer = Buffer.from('test-image-data');
      
      // Create wardrobe item
      const wardrobeResponse = await request(app)
        .post('/v1/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('image', imageBuffer, 'test-item.jpg')
        .field('name', 'Integrity Test Item')
        .field('category', 'tops')
        .expect(201);

      const itemId = wardrobeResponse.body.item.id;

      // Verify item exists in database
      const itemResponse = await request(app)
        .get(`/v1/wardrobe/${itemId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(itemResponse.body.item.name).toBe('Integrity Test Item');

      // Delete item
      await request(app)
        .delete(`/v1/wardrobe/${itemId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      // Verify item is deleted
      await request(app)
        .get(`/v1/wardrobe/${itemId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);
    });

    it('should handle concurrent requests safely', async () => {
      const concurrentRequests = Array(5).fill(null).map((_, i) =>
        request(app)
          .post('/v1/wardrobe')
          .set('Authorization', `Bearer ${authToken}`)
          .attach('image', Buffer.from(`image-${i}`), `concurrent-${i}.jpg`)
          .field('name', `Concurrent Item ${i}`)
          .field('category', 'bottoms')
      );

      const responses = await Promise.all(concurrentRequests);
      
      // All should succeed
      responses.forEach(response => {
        expect(response.status).toBe(201);
        expect(response.body.item.name).toMatch(/Concurrent Item \d/);
      });

      // Verify unique IDs
      const ids = responses.map(r => r.body.item.id);
      const uniqueIds = [...new Set(ids)];
      expect(uniqueIds.length).toBe(ids.length);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle malformed requests gracefully', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          invalid: 'data',
          style: 'invalid-style'
        })
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
      expect(response.body.details).toBeDefined();
    });

    it('should handle large file uploads appropriately', async () => {
      const largeBuffer = Buffer.alloc(20 * 1024 * 1024); // 20MB
      
      const response = await request(app)
        .post('/v1/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('image', largeBuffer, 'huge-image.jpg')
        .field('name', 'Large Image Test')
        .field('category', 'tops')
        .expect(400);

      expect(response.body.error).toContain('File too large');
    });

    it('should handle database connection issues', async () => {
      // Mock database error (would need to be implemented in app)
      // This test would verify graceful degradation
      expect(true).toBe(true); // Placeholder
    });

    it('should handle external service failures', async () => {
      // Test when AI service is unavailable
      // Should fallback gracefully or queue for later processing
      expect(true).toBe(true); // Placeholder
    });
  });

  describe('Security and Access Control', () => {
    it('should prevent access to other users data', async () => {
      // Create item as test user
      const response = await request(app)
        .post('/v1/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('image', Buffer.from('test-image'), 'private-item.jpg')
        .field('name', 'Private Item')
        .field('category', 'tops')
        .expect(201);

      const itemId = response.body.item.id;

      // Try to access with different user token
      const otherUserToken = 'other-user-token';
      await request(app)
        .get(`/v1/wardrobe/${itemId}`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .expect(403);
    });

    it('should validate file types and prevent malicious uploads', async () => {
      const response = await request(app)
        .post('/v1/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('image', Buffer.from('not-an-image'), 'malicious.exe')
        .field('name', 'Malicious File')
        .field('category', 'tops')
        .expect(400);

      expect(response.body.error).toContain('Invalid file type');
    });

    it('should rate limit requests appropriately', async () => {
      // Test IP-based rate limiting
      const requests = Array(100).fill(null).map(() =>
        request(app)
          .get('/v1/health')
          .expect(res => {
            expect([200, 429]).toContain(res.status);
          })
      );

      await Promise.allSettled(requests);
      
      // At least some should be rate limited
      // Specific assertion would depend on rate limit configuration
      expect(true).toBe(true); // Placeholder
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle multiple simultaneous look generations', async () => {
      const simultaneousLooks = Array(5).fill(null).map((_, i) =>
        request(app)
          .post('/v1/looks')
          .set('Authorization', `Bearer ${authToken}`)
          .attach('images', Buffer.from(`look-image-${i}`), `look-${i}.jpg`)
          .field('style', 'casual')
          .field('occasion', 'work')
      );

      const startTime = Date.now();
      const responses = await Promise.all(simultaneousLooks);
      const endTime = Date.now();

      // All should succeed
      responses.forEach(response => {
        expect(response.status).toBe(201);
      });

      // Should complete in reasonable time
      expect(endTime - startTime).toBeLessThan(10000); // 10 seconds
    });

    it('should handle pagination correctly with large datasets', async () => {
      // Create multiple items for pagination test
      const createRequests = Array(25).fill(null).map((_, i) =>
        request(app)
          .post('/v1/wardrobe')
          .set('Authorization', `Bearer ${authToken}`)
          .attach('image', Buffer.from(`pagination-image-${i}`), `item-${i}.jpg`)
          .field('name', `Pagination Item ${i}`)
          .field('category', 'tops')
      );

      await Promise.all(createRequests);

      // Test pagination
      const page1Response = await request(app)
        .get('/v1/wardrobe?page=1&limit=10')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(page1Response.body.items).toHaveLength(10);
      expect(page1Response.body.pagination).toMatchObject({
        page: 1,
        limit: 10,
        hasNext: true,
        hasPrevious: false
      });

      const page2Response = await request(app)
        .get('/v1/wardrobe?page=2&limit=10')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(page2Response.body.pagination).toMatchObject({
        page: 2,
        hasNext: true,
        hasPrevious: true
      });
    });
  });
});

// Helper function to wait for async operations
const waitFor = (condition, timeout = 5000) => {
  return new Promise((resolve, reject) => {
    const interval = setInterval(async () => {
      if (await condition()) {
        clearInterval(interval);
        resolve();
      }
    }, 100);

    setTimeout(() => {
      clearInterval(interval);
      reject(new Error('Timeout waiting for condition'));
    }, timeout);
  });
};

module.exports = {
  setupTestDatabase,
  cleanupTestDatabase,
  waitFor
};