/**
 * Comprehensive Integration Tests for All API Endpoints
 * Tests complete API workflows with real database interactions
 */

// Jest globals are available by default
const request = require('supertest');
const app = require('../../index');
const { createClient } = require('@supabase/supabase-js');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const config = require('../../config/environment');

// Test database client
let testDB;
let testUser;
let authToken;

beforeAll(async () => {
  // Initialize test database connection
  testDB = createClient(
    config.SUPABASE.URL,
    config.SUPABASE.SERVICE_KEY
  );

  // Create test user
  const testUserData = {
    id: 'test-user-integration-' + Date.now(),
    email: 'integration.test@example.com',
    password_hash: await bcrypt.hash('TestPassword123!', 12),
    first_name: 'Integration',
    last_name: 'Test',
    is_active: true,
    role: 'user',
    subscription_status: 'active',
    subscription_plan: 'premium',
    render_credits: 100,
    email_verified: true,
    created_at: new Date().toISOString()
  };

  const { data, error } = await testDB
    .from('users')
    .insert([testUserData])
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create test user: ${error.message}`);
  }

  testUser = data;

  // Generate auth token for test user
  authToken = jwt.sign(
    { userId: testUser.id, email: testUser.email },
    config.JWT.SECRET,
    { expiresIn: '1h' }
  );
}, 30000);

afterAll(async () => {
  // Cleanup test data
  if (testUser) {
    // Delete all related data first
    await testDB.from('renders').delete().eq('user_id', testUser.id);
    await testDB.from('base_looks').delete().eq('user_id', testUser.id);
    await testDB.from('wardrobe_items').delete().eq('user_id', testUser.id);
    await testDB.from('looks').delete().eq('user_id', testUser.id);
    
    // Delete test user
    await testDB.from('users').delete().eq('id', testUser.id);
  }
}, 15000);

describe('API Integration Tests', () => {
  describe('Health Check Endpoints', () => {
    test('GET /health should return service status', async () => {
      const response = await request(app)
        .get('/health');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('status', 'OK');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('version');
      expect(response.body).toHaveProperty('services');
      expect(response.body.services).toHaveProperty('database');
      expect(response.body.services).toHaveProperty('redis');
    });

    test('GET /health/detailed should return detailed service status', async () => {
      const response = await request(app)
        .get('/health/detailed')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('status');
      expect(response.body).toHaveProperty('checks');
      expect(Array.isArray(response.body.checks)).toBe(true);
    });
  });

  describe('Authentication Endpoints', () => {
    test('POST /auth/signup should create new user', async () => {
      const uniqueEmail = `test.signup.${Date.now()}@example.com`;
      const signupData = {
        email: uniqueEmail,
        password: 'TestPassword123!',
        firstName: 'Test',
        lastName: 'User'
      };

      const response = await request(app)
        .post('/auth/signup')
        .send(signupData);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('token');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toBe(uniqueEmail);

      // Cleanup
      await testDB.from('users').delete().eq('email', uniqueEmail);
    });

    test('POST /auth/signin should authenticate existing user', async () => {
      const signinData = {
        email: testUser.email,
        password: 'TestPassword123!'
      };

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('token');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toBe(testUser.email);
    });

    test('GET /auth/me should return current user profile', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.id).toBe(testUser.id);
      expect(response.body.user.email).toBe(testUser.email);
      expect(response.body.user).not.toHaveProperty('password_hash');
    });

    test('PUT /auth/me should update user profile', async () => {
      const updateData = {
        firstName: 'Updated',
        preferences: {
          theme: 'dark',
          notifications: false
        }
      };

      const response = await request(app)
        .put('/auth/me')
        .set('Authorization', `Bearer ${authToken}`)
        .send(updateData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.first_name).toBe('Updated');
    });

    test('POST /auth/change-password should update password', async () => {
      const passwordData = {
        currentPassword: 'TestPassword123!',
        newPassword: 'NewTestPassword123!'
      };

      const response = await request(app)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${authToken}`)
        .send(passwordData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);

      // Verify new password works
      const signinResponse = await request(app)
        .post('/auth/signin')
        .send({
          email: testUser.email,
          password: 'NewTestPassword123!'
        });

      expect(signinResponse.status).toBe(200);

      // Reset password back for other tests
      await request(app)
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          currentPassword: 'NewTestPassword123!',
          newPassword: 'TestPassword123!'
        });
    });
  });

  describe('Wardrobe Endpoints', () => {
    let wardrobeItemId;

    test('POST /wardrobe should create wardrobe item', async () => {
      const itemData = {
        name: 'Test Shirt',
        category: 'top',
        subcategory: 'shirt',
        brand: 'Test Brand',
        color: 'blue',
        size: 'M',
        season: 'all',
        tags: ['casual', 'work'],
        notes: 'Test wardrobe item for integration tests'
      };

      const response = await request(app)
        .post('/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .send(itemData);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('item');
      expect(response.body.item.name).toBe(itemData.name);
      expect(response.body.item.user_id).toBe(testUser.id);

      wardrobeItemId = response.body.item.id;
    });

    test('GET /wardrobe should return user wardrobe items', async () => {
      const response = await request(app)
        .get('/wardrobe')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('items');
      expect(Array.isArray(response.body.items)).toBe(true);
      expect(response.body.items.length).toBeGreaterThan(0);
    });

    test('GET /wardrobe/:id should return specific wardrobe item', async () => {
      const response = await request(app)
        .get(`/wardrobe/${wardrobeItemId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('item');
      expect(response.body.item.id).toBe(wardrobeItemId);
    });

    test('PUT /wardrobe/:id should update wardrobe item', async () => {
      const updateData = {
        name: 'Updated Test Shirt',
        color: 'red',
        notes: 'Updated notes'
      };

      const response = await request(app)
        .put(`/wardrobe/${wardrobeItemId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(updateData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('item');
      expect(response.body.item.name).toBe(updateData.name);
      expect(response.body.item.color).toBe(updateData.color);
    });

    test('GET /wardrobe with filters should return filtered items', async () => {
      const response = await request(app)
        .get('/wardrobe')
        .query({ category: 'top', color: 'red' })
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('items');
      
      // All returned items should match the filter
      response.body.items.forEach(item => {
        expect(item.category).toBe('top');
        expect(item.color).toBe('red');
      });
    });

    test('DELETE /wardrobe/:id should delete wardrobe item', async () => {
      const response = await request(app)
        .delete(`/wardrobe/${wardrobeItemId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);

      // Verify item is deleted
      const getResponse = await request(app)
        .get(`/wardrobe/${wardrobeItemId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(getResponse.status).toBe(404);
    });
  });

  describe('Looks Generation Endpoints', () => {
    let lookId;

    test('POST /looks/generate should create AI look', async () => {
      const lookRequest = {
        style: 'casual',
        occasion: 'work',
        colors: ['#0000FF', '#FFFFFF'],
        budget_range: 'medium',
        gender: 'unisex'
      };

      const response = await request(app)
        .post('/looks/generate')
        .set('Authorization', `Bearer ${authToken}`)
        .send(lookRequest);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('look');
      expect(response.body.look.style).toBe(lookRequest.style);
      expect(response.body.look.occasion).toBe(lookRequest.occasion);
      expect(response.body.look.user_id).toBe(testUser.id);

      lookId = response.body.look.id;
    });

    test('GET /looks should return user looks', async () => {
      const response = await request(app)
        .get('/looks')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('looks');
      expect(Array.isArray(response.body.looks)).toBe(true);
      expect(response.body.looks.length).toBeGreaterThan(0);
    });

    test('GET /looks/:id should return specific look', async () => {
      const response = await request(app)
        .get(`/looks/${lookId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('look');
      expect(response.body.look.id).toBe(lookId);
    });

    test('POST /looks/:id/favorite should favorite look', async () => {
      const response = await request(app)
        .post(`/looks/${lookId}/favorite`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('favorited', true);
    });

    test('DELETE /looks/:id should delete look', async () => {
      const response = await request(app)
        .delete(`/looks/${lookId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);

      // Verify look is deleted
      const getResponse = await request(app)
        .get(`/looks/${lookId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(getResponse.status).toBe(404);
    });
  });

  describe('User Profile and Preferences', () => {
    test('GET /user/profile should return complete profile', async () => {
      const response = await request(app)
        .get('/user/profile')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('profile');
      expect(response.body.profile).toHaveProperty('user');
      expect(response.body.profile).toHaveProperty('stats');
      expect(response.body.profile).toHaveProperty('subscription');
    });

    test('PUT /user/preferences should update user preferences', async () => {
      const preferences = {
        theme: 'dark',
        notifications: {
          email: true,
          push: false,
          marketing: false
        },
        privacy: {
          shareStats: false,
          publicProfile: false
        },
        defaultStyle: 'minimalist'
      };

      const response = await request(app)
        .put('/user/preferences')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ preferences });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('preferences');
      expect(response.body.preferences.theme).toBe('dark');
    });

    test('GET /user/stats should return user statistics', async () => {
      const response = await request(app)
        .get('/user/stats')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('stats');
      expect(response.body.stats).toHaveProperty('wardrobeItems');
      expect(response.body.stats).toHaveProperty('looksGenerated');
      expect(response.body.stats).toHaveProperty('rendersCreated');
      expect(typeof response.body.stats.wardrobeItems).toBe('number');
    });
  });

  describe('Image Upload and Processing', () => {
    test('POST /images/upload should upload and process image', async () => {
      // Create a test image buffer (1x1 pixel PNG)
      const testImageBuffer = Buffer.from([
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
        0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
        0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
        0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
      ]);

      const response = await request(app)
        .post('/images/upload')
        .set('Authorization', `Bearer ${authToken}`)
        .attach('image', testImageBuffer, 'test.png')
        .field('purpose', 'wardrobe')
        .field('category', 'shirt');

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('image');
      expect(response.body.image).toHaveProperty('url');
      expect(response.body.image).toHaveProperty('thumbnailUrl');
    }, 10000);
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle invalid authentication tokens', async () => {
      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid-token');

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
    });

    test('should handle missing required fields', async () => {
      const response = await request(app)
        .post('/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .send({}); // Missing required fields

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    test('should handle resource not found', async () => {
      const response = await request(app)
        .get('/wardrobe/nonexistent-id')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
    });

    test('should handle unauthorized access to other user resources', async () => {
      // Create another test user
      const otherUserData = {
        id: 'other-test-user-' + Date.now(),
        email: 'other.test@example.com',
        password_hash: await bcrypt.hash('TestPassword123!', 12),
        is_active: true,
        role: 'user'
      };

      await testDB.from('users').insert([otherUserData]);

      // Create wardrobe item for other user
      const { data: otherItem } = await testDB
        .from('wardrobe_items')
        .insert([{
          id: 'other-item-' + Date.now(),
          user_id: otherUserData.id,
          name: 'Other User Item',
          category: 'top'
        }])
        .select()
        .single();

      // Try to access other user's item
      const response = await request(app)
        .get(`/wardrobe/${otherItem.id}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(403);

      // Cleanup
      await testDB.from('wardrobe_items').delete().eq('id', otherItem.id);
      await testDB.from('users').delete().eq('id', otherUserData.id);
    });

    test('should handle malformed JSON payloads', async () => {
      const response = await request(app)
        .post('/wardrobe')
        .set('Authorization', `Bearer ${authToken}`)
        .set('Content-Type', 'application/json')
        .send('{"malformed": json}');

      expect(response.status).toBe(400);
    });

    test('should enforce rate limits', async () => {
      // Make multiple rapid requests
      const promises = Array(10).fill().map(() =>
        request(app)
          .get('/looks')
          .set('Authorization', `Bearer ${authToken}`)
      );

      const results = await Promise.allSettled(promises);
      const rateLimitedCount = results.filter(
        result => result.value && result.value.status === 429
      ).length;

      // Some requests should be rate limited
      expect(rateLimitedCount).toBeGreaterThan(0);
    });
  });

  describe('Pagination and Filtering', () => {
    beforeEach(async () => {
      // Create multiple wardrobe items for pagination tests
      const items = Array(15).fill().map((_, index) => ({
        id: `pagination-item-${index}-${Date.now()}`,
        user_id: testUser.id,
        name: `Test Item ${index}`,
        category: index % 2 === 0 ? 'top' : 'bottom',
        color: index % 3 === 0 ? 'red' : index % 3 === 1 ? 'blue' : 'green',
        created_at: new Date(Date.now() - index * 1000).toISOString()
      }));

      await testDB.from('wardrobe_items').insert(items);
    });

    afterEach(async () => {
      // Cleanup pagination test items
      await testDB
        .from('wardrobe_items')
        .delete()
        .eq('user_id', testUser.id)
        .like('id', 'pagination-item-%');
    });

    test('should paginate wardrobe items correctly', async () => {
      const response = await request(app)
        .get('/wardrobe')
        .query({ page: 1, limit: 5 })
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.items).toHaveLength(5);
      expect(response.body).toHaveProperty('pagination');
      expect(response.body.pagination).toHaveProperty('page', 1);
      expect(response.body.pagination).toHaveProperty('limit', 5);
      expect(response.body.pagination).toHaveProperty('total');
    });

    test('should filter wardrobe items by category', async () => {
      const response = await request(app)
        .get('/wardrobe')
        .query({ category: 'top' })
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      response.body.items.forEach(item => {
        expect(item.category).toBe('top');
      });
    });

    test('should sort wardrobe items by creation date', async () => {
      const response = await request(app)
        .get('/wardrobe')
        .query({ sortBy: 'created_at', sortOrder: 'desc' })
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      
      // Verify items are sorted by creation date (newest first)
      for (let i = 1; i < response.body.items.length; i++) {
        const currentDate = new Date(response.body.items[i].created_at);
        const previousDate = new Date(response.body.items[i - 1].created_at);
        expect(currentDate <= previousDate).toBe(true);
      }
    });
  });

  describe('Database Transactions and Consistency', () => {
    test('should maintain data consistency during complex operations', async () => {
      // Test transaction rollback on error
      const invalidLookData = {
        style: 'invalid_style', // This should cause validation error
        occasion: 'work'
      };

      const response = await request(app)
        .post('/looks/generate')
        .set('Authorization', `Bearer ${authToken}`)
        .send(invalidLookData);

      expect(response.status).toBe(400);

      // Verify no partial data was created
      const { data: looks } = await testDB
        .from('looks')
        .select('*')
        .eq('user_id', testUser.id)
        .eq('style', 'invalid_style');

      expect(looks).toHaveLength(0);
    });

    test('should handle concurrent updates gracefully', async () => {
      // Create a wardrobe item
      const { data: item } = await testDB
        .from('wardrobe_items')
        .insert([{
          id: 'concurrent-test-' + Date.now(),
          user_id: testUser.id,
          name: 'Concurrent Test Item',
          category: 'top',
          version: 1
        }])
        .select()
        .single();

      // Make concurrent update requests
      const updatePromises = [
        request(app)
          .put(`/wardrobe/${item.id}`)
          .set('Authorization', `Bearer ${authToken}`)
          .send({ name: 'Updated by Request 1' }),
        request(app)
          .put(`/wardrobe/${item.id}`)
          .set('Authorization', `Bearer ${authToken}`)
          .send({ name: 'Updated by Request 2' })
      ];

      const results = await Promise.allSettled(updatePromises);

      // At least one should succeed
      const successfulUpdates = results.filter(
        result => result.status === 'fulfilled' && result.value.status === 200
      );
      expect(successfulUpdates.length).toBeGreaterThan(0);

      // Cleanup
      await testDB.from('wardrobe_items').delete().eq('id', item.id);
    });
  });
});