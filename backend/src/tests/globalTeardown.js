// Global Jest teardown - runs once after all tests
const { execSync } = require('child_process');

module.exports = async () => {
  console.log('🧹 Cleaning up test environment...');
  
  // Clean up test files
  try {
    execSync('rm -rf temp/test-uploads/*', { stdio: 'ignore' });
    execSync('rm -rf coverage/tmp', { stdio: 'ignore' });
  } catch (error) {
    // Files might not exist
  }
  
  // Force close any remaining connections
  if (global.__MONGODB_CONNECTION__) {
    await global.__MONGODB_CONNECTION__.close();
  }
  
  if (global.__REDIS_CONNECTION__) {
    await global.__REDIS_CONNECTION__.quit();
  }
  
  console.log('✅ Test environment cleanup complete');
};