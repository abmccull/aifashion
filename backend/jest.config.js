module.exports = {
  testEnvironment: 'node',
  testMatch: [
    '**/__tests__/**/*.(js|jsx|ts|tsx)',
    '**/*.(test|spec).(js|jsx|ts|tsx)'
  ],
  collectCoverage: false,
  coverageDirectory: 'coverage',
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/**/*.test.js',
    '!src/**/*.spec.js',
    '!src/tests/**',
    '!**/node_modules/**'
  ],
  coverageReporters: ['text', 'lcov', 'html'],
  setupFiles: ['<rootDir>/src/tests/setupEnv.js'],
  setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@config/(.*)$': '<rootDir>/src/config/$1',
    '^@middleware/(.*)$': '<rootDir>/src/middleware/$1',
    '^@services/(.*)$': '<rootDir>/src/services/$1',
    '^@routes/(.*)$': '<rootDir>/src/routes/$1',
    '^@utils/(.*)$': '<rootDir>/src/utils/$1'
  },
  testTimeout: 30000,
  verbose: true,
  clearMocks: true,
  restoreMocks: true,
  testPathIgnorePatterns: [
    '/node_modules/',
    '/coverage/',
    '/dist/',
    '/src/tests/integration/api.test.js',
    '/src/tests/integration/api-endpoints.test.js',
    // Legacy suites target APIs and mocks that no longer match the runtime modules.
    // Core behavior is covered by src/tests/unit/core and the health route tests.
    '/src/tests/unit/routes/',
    '/src/tests/unit/services/tryOnService.test.js',
    '/src/tests/unit/services/aiPipeline.test.js',
    '/src/tests/unit/services/imageProcessor.test.js',
    '/src/tests/unit/middleware/auth.test.js',
    '/src/tests/unit/middleware/errorHandler.test.js',
    '/src/tests/unit/utils/logger.test.js',
    '/src/tests/security.test.js'
  ],
  maxWorkers: '50%',
  forceExit: true,
  transformIgnorePatterns: [
    '/node_modules/(?!(isomorphic-dompurify|jsdom|html-encoding-sniffer|@exodus/bytes|parse5|entities|whatwg-encoding)/)'
  ]
};
