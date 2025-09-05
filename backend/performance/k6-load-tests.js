/**
 * K6 Load Tests for Nano-Banana Fashion Try-On API
 * Tests API performance under various load conditions
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { htmlReport } from "https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js";
import { textSummary } from "https://jslib.k6.io/k6-summary/0.0.1/index.js";

// Test configuration
export const options = {
  stages: [
    { duration: '2m', target: 10 }, // Warm up
    { duration: '5m', target: 50 }, // Normal load
    { duration: '2m', target: 100 }, // Peak load
    { duration: '3m', target: 100 }, // Stay at peak
    { duration: '2m', target: 0 }, // Cool down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests under 2s
    http_req_failed: ['rate<0.05'], // Error rate under 5%
    http_reqs: ['rate>10'], // Minimum 10 requests per second
  },
  ext: {
    loadimpact: {
      projectID: 3596745,
      name: "Fashion Try-On API Load Test"
    }
  }
};

// Test data
const testUsers = new SharedArray('users', function () {
  return [
    { email: 'user1@test.com', password: 'testpass123' },
    { email: 'user2@test.com', password: 'testpass123' },
    { email: 'user3@test.com', password: 'testpass123' },
    // Add more test users as needed
  ];
});

const API_BASE_URL = __ENV.API_URL || 'http://localhost:3000';
const API_VERSION = '/v1';

let authTokens = {};

// Setup function - runs once per VU
export function setup() {
  console.log('Setting up test data...');
  
  // Pre-authenticate some users to reduce auth load during test
  const tokens = {};
  testUsers.slice(0, 3).forEach(user => {
    const loginResponse = http.post(`${API_BASE_URL}${API_VERSION}/auth/login`, 
      JSON.stringify({
        email: user.email,
        password: user.password
      }), {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );
    
    if (loginResponse.status === 200) {
      tokens[user.email] = loginResponse.json('token');
    }
  });
  
  return { authTokens: tokens };
}

// Main test function
export default function (data) {
  const user = testUsers[Math.floor(Math.random() * testUsers.length)];
  const authToken = data.authTokens[user.email];
  
  // Group related requests
  group('API Health Check', function () {
    const response = http.get(`${API_BASE_URL}${API_VERSION}/health`);
    check(response, {
      'health check status is 200': (r) => r.status === 200,
      'health check response time < 500ms': (r) => r.timings.duration < 500,
      'health check has correct structure': (r) => {
        const body = JSON.parse(r.body);
        return body.status === 'healthy' && body.timestamp;
      }
    });
  });
  
  if (authToken) {
    group('Authenticated API Calls', function () {
      const headers = {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      };
      
      // Test wardrobe listing
      group('Wardrobe Operations', function () {
        const wardrobeResponse = http.get(`${API_BASE_URL}${API_VERSION}/wardrobe?page=1&limit=20`, {
          headers: headers
        });
        
        check(wardrobeResponse, {
          'wardrobe list status is 200': (r) => r.status === 200,
          'wardrobe response time < 1000ms': (r) => r.timings.duration < 1000,
          'wardrobe has pagination': (r) => {
            const body = JSON.parse(r.body);
            return body.pagination && typeof body.pagination.page === 'number';
          }
        });
      });
      
      // Test looks listing
      group('Looks Operations', function () {
        const looksResponse = http.get(`${API_BASE_URL}${API_VERSION}/looks?page=1&limit=10`, {
          headers: headers
        });
        
        check(looksResponse, {
          'looks list status is 200': (r) => r.status === 200,
          'looks response time < 1000ms': (r) => r.timings.duration < 1000,
          'looks has correct structure': (r) => {
            const body = JSON.parse(r.body);
            return Array.isArray(body.looks) && body.pagination;
          }
        });
      });
      
      // Test renders listing
      group('Renders Operations', function () {
        const rendersResponse = http.get(`${API_BASE_URL}${API_VERSION}/renders?page=1&limit=10`, {
          headers: headers
        });
        
        check(rendersResponse, {
          'renders list status is 200': (r) => r.status === 200,
          'renders response time < 1000ms': (r) => r.timings.duration < 1000,
        });
      });
      
      // Simulate occasional heavy operations
      if (Math.random() < 0.1) { // 10% chance
        group('Heavy Operations', function () {
          // Simulate look generation request
          const mockImageData = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAAAAAAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEB';
          
          const formData = {
            images: http.file(mockImageData, 'test-image.jpg', 'image/jpeg'),
            style: 'casual',
            occasion: 'work',
            gender: 'female'
          };
          
          const lookResponse = http.post(`${API_BASE_URL}${API_VERSION}/looks`, formData, {
            headers: {
              'Authorization': `Bearer ${authToken}`,
            }
          });
          
          check(lookResponse, {
            'look generation accepted': (r) => r.status === 201,
            'look generation response time < 3000ms': (r) => r.timings.duration < 3000,
          });
        });
      }
    });
  }
  
  // Random sleep between 1-3 seconds to simulate real user behavior
  sleep(Math.random() * 2 + 1);
}

// Cleanup function
export function teardown(data) {
  console.log('Test completed. Cleaning up...');
  // Any cleanup operations would go here
}

// Custom report generation
export function handleSummary(data) {
  return {
    "performance-report.html": htmlReport(data),
    stdout: textSummary(data, { indent: " ", enableColors: true }),
  };
}

// Specific test scenarios
export function apiStressTest() {
  const options = {
    stages: [
      { duration: '1m', target: 200 }, // Ramp up to stress level
      { duration: '3m', target: 200 }, // Stay at stress level
      { duration: '1m', target: 0 }, // Ramp down
    ],
    thresholds: {
      http_req_duration: ['p(99)<5000'], // 99% under 5s during stress
      http_req_failed: ['rate<0.1'], // Up to 10% error rate acceptable
    },
  };
  
  // Stress test implementation
  const response = http.get(`${API_BASE_URL}${API_VERSION}/health`);
  check(response, {
    'stress test - health check available': (r) => r.status === 200,
  });
}

export function apiSpikeTest() {
  const options = {
    stages: [
      { duration: '30s', target: 10 }, // Normal load
      { duration: '30s', target: 500 }, // Sudden spike
      { duration: '1m', target: 10 }, // Back to normal
    ],
    thresholds: {
      http_req_duration: ['p(95)<3000'], // Allow higher response times during spike
    },
  };
  
  // Spike test implementation
  const response = http.get(`${API_BASE_URL}${API_VERSION}/health`);
  check(response, {
    'spike test - service survives': (r) => r.status === 200,
  });
}

export function apiEnduranceTest() {
  const options = {
    stages: [
      { duration: '5m', target: 50 }, // Ramp up
      { duration: '30m', target: 50 }, // Extended load
      { duration: '5m', target: 0 }, // Ramp down
    ],
    thresholds: {
      http_req_duration: ['p(95)<2000'], // Consistent performance over time
      http_req_failed: ['rate<0.02'], // Very low error rate for endurance
    },
  };
  
  // Endurance test implementation
  const response = http.get(`${API_BASE_URL}${API_VERSION}/health`);
  check(response, {
    'endurance test - consistent performance': (r) => r.status === 200,
  });
}