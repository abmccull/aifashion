// Jest test setup file
require('dotenv').config({ path: '.env.test' });

// Mock external services by default
jest.mock('@supabase/supabase-js');
jest.mock('redis');
jest.mock('@google/generative-ai');
jest.mock('stripe');
jest.mock('isomorphic-dompurify', () => ({
  sanitize: (value) => value
}));

// Global test timeout
jest.setTimeout(30000);

// Global test utilities
global.testUtils = {
  // Mock user object
  mockUser: {
    id: 'test-user-id',
    email: 'test@example.com',
    subscription_status: 'active',
    is_active: true,
    created_at: new Date().toISOString()
  },
  
  // Mock authentication token
  mockToken: 'mock-jwt-token',
  
  // Mock request object
  mockRequest: (overrides = {}) => ({
    user: global.testUtils.mockUser,
    ip: '127.0.0.1',
    headers: { 'user-agent': 'Test Agent' },
    body: {},
    params: {},
    query: {},
    files: null,
    file: null,
    get: jest.fn((header) => {
      const headers = {
        'user-agent': 'Test Agent',
        authorization: 'Bearer mock-token'
      };
      return headers[header.toLowerCase()];
    }),
    ...overrides
  }),
  
  // Mock response object
  mockResponse: () => {
    const res = {
      status: jest.fn(() => res),
      json: jest.fn(() => res),
      send: jest.fn(() => res),
      set: jest.fn(() => res),
      cookie: jest.fn(() => res),
      clearCookie: jest.fn(() => res),
      redirect: jest.fn(() => res),
      locals: {}
    };
    return res;
  },
  
  // Mock next function
  mockNext: jest.fn(),
  
  // Async error helper
  expectAsyncError: async (fn, errorMessage) => {
    try {
      await fn();
      throw new Error('Expected function to throw an error');
    } catch (error) {
      if (errorMessage) {
        expect(error.message).toContain(errorMessage);
      }
      return error;
    }
  },
  
  // Database test helpers
  createTestUser: () => ({
    id: 'test-user-' + Date.now(),
    email: `test-${Date.now()}@example.com`,
    subscription_status: 'free',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }),
  
  createTestImage: () => ({
    id: 'test-image-' + Date.now(),
    user_id: global.testUtils.mockUser.id,
    original_name: 'test-image.jpg',
    storage_path: '/test/path/image.jpg',
    thumbnail_url: 'https://example.com/thumb.jpg',
    optimized_url: 'https://example.com/optimized.jpg',
    type: 'base',
    created_at: new Date().toISOString()
  }),
  
  createTestRender: () => ({
    id: 'test-render-' + Date.now(),
    user_id: global.testUtils.mockUser.id,
    base_image_id: 'test-base-image-id',
    garment_image_id: 'test-garment-image-id',
    status: 'queued',
    style: 'realistic',
    quality: 'standard',
    created_at: new Date().toISOString()
  })
};

// Console suppression for tests
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

global.suppressConsole = () => {
  console.error = jest.fn();
  console.warn = jest.fn();
};

global.restoreConsole = () => {
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
};

// Clean up after each test
afterEach(() => {
  jest.clearAllMocks();
  global.restoreConsole();
});

// Environment validation
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'test';
}