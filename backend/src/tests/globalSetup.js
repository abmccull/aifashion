// Global Jest setup - runs once before all tests
const { execSync } = require('child_process');

module.exports = async () => {
  console.log('🚀 Setting up test environment...');
  
  // Set test environment variables
  process.env.NODE_ENV = 'test';
  process.env.PORT = '0'; // Use random port
  process.env.JWT_SECRET = 'test-jwt-secret-for-testing-purposes-only';
  process.env.SESSION_SECRET = 'test-session-secret-for-testing-purposes-only';
  process.env.LOG_LEVEL = 'error'; // Reduce log noise during tests
  
  // Mock external service URLs
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';
  process.env.SUPABASE_SERVICE_KEY = 'test-service-key';
  process.env.REDIS_HOST = 'localhost';
  process.env.REDIS_PORT = '6379';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_placeholder';
  process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test_placeholder';
  
  // Ensure test directories exist
  try {
    execSync('mkdir -p temp/test-uploads', { stdio: 'ignore' });
    execSync('mkdir -p logs', { stdio: 'ignore' });
  } catch (error) {
    // Directory might already exist
  }
  
  console.log('✅ Test environment setup complete');
};