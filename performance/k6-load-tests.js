// K6 Performance Testing Suite for Nano-Banana App
// Comprehensive load testing scenarios with real-world usage patterns

import http from 'k6/http';
import ws from 'k6/ws';
import { check, group, sleep, fail } from 'k6';
import { Counter, Rate, Trend, Gauge } from 'k6/metrics';
import { SharedArray } from 'k6/data';
import { randomIntBetween, randomItem } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js';

// Custom metrics
const errorRate = new Rate('error_rate');
const responseTimeP95 = new Trend('response_time_p95');
const activeUsers = new Gauge('active_users');
const tryOnSuccess = new Rate('tryon_success_rate');
const dbConnections = new Gauge('database_connections');
const cacheHitRate = new Rate('cache_hit_rate');

// Test data
const testUsers = new SharedArray('users', function () {
  const users = [];
  for (let i = 0; i < 1000; i++) {
    users.push({
      email: `test.user.${i}@nano-banana-load-test.com`,
      password: 'LoadTest123!',
      userId: `load-test-user-${i}`,
      preferences: {
        style: randomItem(['casual', 'formal', 'sporty', 'trendy']),
        size: randomItem(['XS', 'S', 'M', 'L', 'XL']),
        budget: randomIntBetween(50, 500)
      }
    });
  }
  return users;
});

const testImages = new SharedArray('images', function () {
  return [
    'https://example.com/test-images/user1.jpg',
    'https://example.com/test-images/user2.jpg',
    'https://example.com/test-images/user3.jpg',
    'https://example.com/test-images/user4.jpg',
    'https://example.com/test-images/user5.jpg'
  ];
});

const testClothing = new SharedArray('clothing', function () {
  return [
    { id: 'shirt-001', type: 'shirt', price: 29.99 },
    { id: 'pants-001', type: 'pants', price: 49.99 },
    { id: 'dress-001', type: 'dress', price: 89.99 },
    { id: 'jacket-001', type: 'jacket', price: 129.99 },
    { id: 'shoes-001', type: 'shoes', price: 79.99 }
  ];
});

// Configuration
const BASE_URL = __ENV.BASE_URL || 'https://api.nano-banana.app';
const WS_URL = __ENV.WS_URL || 'wss://api.nano-banana.app/ws';

// Test scenarios configuration
export const options = {
  scenarios: {
    // Baseline load test - normal user behavior
    baseline_load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 10 },   // Ramp up
        { duration: '5m', target: 10 },   // Stay at baseline
        { duration: '2m', target: 0 },    // Ramp down
      ],
      gracefulRampDown: '30s',
      tags: { test_type: 'baseline' },
    },
    
    // Peak traffic simulation
    peak_traffic: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '1m', target: 20 },   // Quick ramp up
        { duration: '3m', target: 50 },   // Peak load
        { duration: '1m', target: 100 },  // Stress peak
        { duration: '2m', target: 50 },   // Settle
        { duration: '1m', target: 0 },    // Ramp down
      ],
      gracefulRampDown: '30s',
      tags: { test_type: 'peak' },
    },
    
    // Spike testing - sudden load increases
    spike_test: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '30s', target: 10 },  // Normal load
        { duration: '10s', target: 200 }, // Sudden spike
        { duration: '30s', target: 200 }, // Maintain spike
        { duration: '10s', target: 10 },  // Drop back
        { duration: '30s', target: 10 },  // Recovery
      ],
      gracefulRampDown: '30s',
      tags: { test_type: 'spike' },
    },
    
    // Soak testing - sustained load
    soak_test: {
      executor: 'constant-vus',
      vus: 30,
      duration: '10m',
      tags: { test_type: 'soak' },
    },
    
    // Stress testing - find breaking point
    stress_test: {
      executor: 'ramping-arrival-rate',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 500,
      stages: [
        { duration: '2m', target: 50 },   // 50 RPS
        { duration: '2m', target: 100 },  // 100 RPS
        { duration: '2m', target: 200 },  // 200 RPS
        { duration: '2m', target: 300 },  // 300 RPS
        { duration: '2m', target: 400 },  // 400 RPS - breaking point?
        { duration: '2m', target: 500 },  // 500 RPS - stress test
      ],
      gracefulRampDown: '1m',
      tags: { test_type: 'stress' },
    },
    
    // AI processing focused test
    ai_processing_test: {
      executor: 'constant-arrival-rate',
      rate: 5, // 5 try-on requests per second
      timeUnit: '1s',
      duration: '5m',
      preAllocatedVUs: 20,
      maxVUs: 100,
      tags: { test_type: 'ai_processing' },
      exec: 'aiProcessingScenario',
    },
    
    // WebSocket connections test
    websocket_test: {
      executor: 'constant-vus',
      vus: 20,
      duration: '3m',
      tags: { test_type: 'websocket' },
      exec: 'websocketScenario',
    },
  },
  
  thresholds: {
    // Response time thresholds
    http_req_duration: [
      'p(50)<500',    // 50% of requests under 500ms
      'p(95)<2000',   // 95% of requests under 2s
      'p(99)<5000',   // 99% of requests under 5s
    ],
    
    // Error rate thresholds
    error_rate: ['rate<0.05'],        // Error rate under 5%
    http_req_failed: ['rate<0.05'],   // HTTP failure rate under 5%
    
    // Custom metrics thresholds
    tryon_success_rate: ['rate>0.95'], // Try-on success rate above 95%
    cache_hit_rate: ['rate>0.80'],     // Cache hit rate above 80%
    
    // Scenario-specific thresholds
    'http_req_duration{test_type:baseline}': ['p(95)<1000'],
    'http_req_duration{test_type:peak}': ['p(95)<3000'],
    'http_req_duration{test_type:stress}': ['p(95)<10000'],
  },
  
  // Test execution settings
  userAgent: 'K6-LoadTest/1.0 (Nano-Banana Performance Test)',
  insecureSkipTLSVerify: false,
  noConnectionReuse: false,
  
  // Monitoring
  ext: {
    loadimpact: {
      projectID: __ENV.K6_PROJECT_ID,
      name: 'Nano-Banana App Performance Test',
      note: `Load test for ${__ENV.GITHUB_SHA || 'local'} - ${new Date().toISOString()}`,
    },
  },
};

// Setup function - runs once before all scenarios
export function setup() {
  console.log('🚀 Starting Nano-Banana performance tests...');
  
  // Health check
  const healthRes = http.get(`${BASE_URL}/health`);
  if (!check(healthRes, { 'health check passed': (r) => r.status === 200 })) {
    fail('Health check failed - service not ready');
  }
  
  // Get test authentication token
  const authRes = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
    email: 'load.test@nano-banana.com',
    password: 'LoadTest123!',
  }), {
    headers: { 'Content-Type': 'application/json' },
  });
  
  const authToken = authRes.json('token') || null;
  if (!authToken) {
    console.warn('⚠️ Auth token not obtained - some tests may fail');
  }
  
  return {
    authToken,
    testStartTime: Date.now(),
  };
}

// Default scenario - user journey simulation
export default function (data) {
  const user = randomItem(testUsers);
  
  group('User Authentication', () => {
    // Login
    const loginRes = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
      email: user.email,
      password: user.password,
    }), {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'auth_login' },
    });
    
    const loginSuccess = check(loginRes, {
      'login status is 200': (r) => r.status === 200,
      'login response time < 1s': (r) => r.timings.duration < 1000,
      'has auth token': (r) => r.json('token') !== undefined,
    });
    
    errorRate.add(!loginSuccess);
    
    if (!loginSuccess) {
      fail('Login failed');
    }
    
    const authToken = loginRes.json('token');
    const headers = {
      'Authorization': `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    };
    
    sleep(randomIntBetween(1, 3));
    
    group('Browse Catalog', () => {
      // Get clothing catalog
      const catalogRes = http.get(`${BASE_URL}/api/catalog`, {
        headers,
        tags: { endpoint: 'catalog' },
      });
      
      const catalogSuccess = check(catalogRes, {
        'catalog status is 200': (r) => r.status === 200,
        'catalog has items': (r) => r.json('items').length > 0,
        'catalog response time < 2s': (r) => r.timings.duration < 2000,
      });
      
      errorRate.add(!catalogSuccess);
      
      // Track cache hit rate
      const cacheHit = catalogRes.headers['X-Cache-Status'] === 'HIT';
      cacheHitRate.add(cacheHit);
      
      sleep(randomIntBetween(2, 5));
    });
    
    group('Virtual Try-On', () => {
      const clothing = randomItem(testClothing);
      const userImage = randomItem(testImages);
      
      // Start try-on process
      const tryOnRes = http.post(`${BASE_URL}/api/tryon`, JSON.stringify({
        userId: user.userId,
        clothingId: clothing.id,
        userImageUrl: userImage,
        preferences: user.preferences,
      }), {
        headers,
        tags: { endpoint: 'tryon_start' },
      });
      
      const tryOnStarted = check(tryOnRes, {
        'try-on status is 202': (r) => r.status === 202,
        'try-on has job ID': (r) => r.json('jobId') !== undefined,
        'try-on response time < 3s': (r) => r.timings.duration < 3000,
      });
      
      if (tryOnStarted) {
        const jobId = tryOnRes.json('jobId');
        
        // Poll for completion
        let attempts = 0;
        let completed = false;
        const maxAttempts = 20; // 2 minutes max wait
        
        while (attempts < maxAttempts && !completed) {
          sleep(6); // Wait 6 seconds between polls
          
          const statusRes = http.get(`${BASE_URL}/api/tryon/${jobId}/status`, {
            headers,
            tags: { endpoint: 'tryon_status' },
          });
          
          const status = statusRes.json('status');
          
          if (status === 'completed') {
            completed = true;
            tryOnSuccess.add(true);
            
            // Get result
            const resultRes = http.get(`${BASE_URL}/api/tryon/${jobId}/result`, {
              headers,
              tags: { endpoint: 'tryon_result' },
            });
            
            check(resultRes, {
              'result status is 200': (r) => r.status === 200,
              'result has image URL': (r) => r.json('resultImageUrl') !== undefined,
            });
            
          } else if (status === 'failed') {
            tryOnSuccess.add(false);
            completed = true;
          }
          
          attempts++;
        }
        
        if (!completed) {
          tryOnSuccess.add(false);
          console.warn(`Try-on job ${jobId} timed out after ${maxAttempts} attempts`);
        }
        
      } else {
        tryOnSuccess.add(false);
      }
      
      errorRate.add(!tryOnStarted);
    });
    
    group('User Profile', () => {
      // Update user preferences
      const updateRes = http.put(`${BASE_URL}/api/user/preferences`, JSON.stringify({
        style: randomItem(['casual', 'formal', 'sporty']),
        notifications: true,
      }), {
        headers,
        tags: { endpoint: 'user_update' },
      });
      
      check(updateRes, {
        'preferences update status is 200': (r) => r.status === 200,
        'preferences response time < 1s': (r) => r.timings.duration < 1000,
      });
      
      sleep(1);
      
      // Get user history
      const historyRes = http.get(`${BASE_URL}/api/user/history`, {
        headers,
        tags: { endpoint: 'user_history' },
      });
      
      check(historyRes, {
        'history status is 200': (r) => r.status === 200,
        'history response time < 2s': (r) => r.timings.duration < 2000,
      });
    });
    
    // Track active users
    activeUsers.add(1);
    
    sleep(randomIntBetween(1, 2));
  });
}

// AI processing focused scenario
export function aiProcessingScenario(data) {
  const user = randomItem(testUsers);
  const authToken = data.authToken || 'test-token';
  
  const headers = {
    'Authorization': `Bearer ${authToken}`,
    'Content-Type': 'application/json',
  };
  
  group('Heavy AI Processing', () => {
    // Batch try-on request
    const batchSize = randomIntBetween(3, 8);
    const batchItems = [];
    
    for (let i = 0; i < batchSize; i++) {
      batchItems.push({
        clothingId: randomItem(testClothing).id,
        userImageUrl: randomItem(testImages),
      });
    }
    
    const batchRes = http.post(`${BASE_URL}/api/tryon/batch`, JSON.stringify({
      userId: user.userId,
      items: batchItems,
      priority: 'high',
    }), {
      headers,
      tags: { endpoint: 'tryon_batch' },
      timeout: '300s', // Extended timeout for AI processing
    });
    
    const batchStarted = check(batchRes, {
      'batch try-on status is 202': (r) => r.status === 202,
      'batch has job IDs': (r) => Array.isArray(r.json('jobIds')),
    });
    
    if (batchStarted) {
      const jobIds = batchRes.json('jobIds');
      let completedCount = 0;
      const maxWaitTime = 180; // 3 minutes
      const startTime = Date.now();
      
      // Monitor batch completion
      while (completedCount < jobIds.length && (Date.now() - startTime) < maxWaitTime * 1000) {
        sleep(10);
        
        const statusRes = http.post(`${BASE_URL}/api/tryon/batch/status`, JSON.stringify({
          jobIds: jobIds,
        }), {
          headers,
          tags: { endpoint: 'batch_status' },
        });
        
        if (statusRes.status === 200) {
          const statuses = statusRes.json('statuses');
          completedCount = statuses.filter(s => s.status === 'completed').length;
          
          // Track processing metrics
          responseTimeP95.add(statusRes.timings.duration);
        }
      }
      
      tryOnSuccess.add(completedCount / jobIds.length);
    }
  });
}

// WebSocket scenario for real-time features
export function websocketScenario(data) {
  const user = randomItem(testUsers);
  const authToken = data.authToken || 'test-token';
  
  const url = `${WS_URL}?token=${authToken}`;
  
  const res = ws.connect(url, {
    tags: { endpoint: 'websocket' },
  }, function (socket) {
    socket.on('open', () => {
      console.log('WebSocket connected');
      
      // Subscribe to updates
      socket.send(JSON.stringify({
        type: 'subscribe',
        channels: ['tryon_updates', 'user_notifications'],
      }));
    });
    
    socket.on('message', (data) => {
      const message = JSON.parse(data);
      
      check(message, {
        'message has type': (m) => m.type !== undefined,
        'message has data': (m) => m.data !== undefined,
      });
      
      // Respond to try-on completion
      if (message.type === 'tryon_completed') {
        socket.send(JSON.stringify({
          type: 'ack',
          messageId: message.id,
        }));
      }
    });
    
    socket.on('error', (e) => {
      console.error('WebSocket error:', e);
      errorRate.add(true);
    });
    
    // Keep connection alive for test duration
    socket.setTimeout(() => {
      socket.close();
    }, 60000); // 1 minute
    
    // Send periodic heartbeat
    socket.setInterval(() => {
      socket.send(JSON.stringify({
        type: 'ping',
        timestamp: Date.now(),
      }));
    }, 30000); // 30 seconds
  });
  
  check(res, {
    'websocket connection successful': (r) => r && r.status === 101,
  });
}

// Teardown function - runs once after all scenarios complete
export function teardown(data) {
  console.log('🏁 Performance tests completed');
  
  // Generate summary report
  const testDuration = (Date.now() - data.testStartTime) / 1000;
  console.log(`Total test duration: ${testDuration} seconds`);
  
  // Clean up test data if needed
  if (data.authToken) {
    http.post(`${BASE_URL}/api/admin/cleanup-test-data`, JSON.stringify({
      testPrefix: 'load-test-user-',
    }), {
      headers: {
        'Authorization': `Bearer ${data.authToken}`,
        'Content-Type': 'application/json',
      },
    });
  }
}

// Utility functions
export function handleSummary(data) {
  // Custom summary formatting
  const summary = {
    testId: __ENV.GITHUB_SHA || 'local',
    timestamp: new Date().toISOString(),
    duration: data.state.testRunDurationMs,
    scenarios: {},
    metrics: {},
    thresholds: {},
  };
  
  // Process scenario results
  Object.keys(data.metrics).forEach(metricName => {
    const metric = data.metrics[metricName];
    summary.metrics[metricName] = {
      count: metric.count,
      rate: metric.rate,
      avg: metric.avg,
      min: metric.min,
      max: metric.max,
      med: metric.med,
      p90: metric.p90,
      p95: metric.p95,
      p99: metric.p99,
    };
  });
  
  // Process threshold results
  Object.keys(data.thresholds).forEach(thresholdName => {
    const threshold = data.thresholds[thresholdName];
    summary.thresholds[thresholdName] = {
      passed: !threshold.failed,
      values: threshold.values,
    };
  });
  
  return {
    'performance-report.json': JSON.stringify(summary, null, 2),
    'performance-summary.html': generateHTMLReport(summary),
    stdout: generateTextSummary(summary),
  };
}

function generateTextSummary(summary) {
  let report = '\n🎯 Performance Test Summary\n';
  report += '=' * 50 + '\n';
  report += `Test ID: ${summary.testId}\n`;
  report += `Duration: ${(summary.duration / 1000).toFixed(2)}s\n`;
  report += `Timestamp: ${summary.timestamp}\n\n`;
  
  // Key metrics
  const httpDuration = summary.metrics.http_req_duration;
  const errorRate = summary.metrics.error_rate;
  
  if (httpDuration) {
    report += `📊 Response Times:\n`;
    report += `  Average: ${httpDuration.avg.toFixed(2)}ms\n`;
    report += `  Median:  ${httpDuration.med.toFixed(2)}ms\n`;
    report += `  P95:     ${httpDuration.p95.toFixed(2)}ms\n`;
    report += `  P99:     ${httpDuration.p99.toFixed(2)}ms\n\n`;
  }
  
  if (errorRate) {
    report += `🚨 Error Rate: ${(errorRate.rate * 100).toFixed(2)}%\n\n`;
  }
  
  // Threshold results
  report += `✅ Threshold Results:\n`;
  let passedCount = 0;
  let totalCount = 0;
  
  Object.keys(summary.thresholds).forEach(name => {
    const threshold = summary.thresholds[name];
    const status = threshold.passed ? '✅' : '❌';
    report += `  ${status} ${name}\n`;
    
    if (threshold.passed) passedCount++;
    totalCount++;
  });
  
  report += `\n📈 Overall: ${passedCount}/${totalCount} thresholds passed\n`;
  
  return report;
}

function generateHTMLReport(summary) {
  // Generate a simple HTML report
  return `
<!DOCTYPE html>
<html>
<head>
    <title>Nano-Banana Performance Test Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { background: #f0f0f0; padding: 20px; border-radius: 5px; }
        .metric { margin: 10px 0; }
        .passed { color: green; }
        .failed { color: red; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
        th { background-color: #f2f2f2; }
    </style>
</head>
<body>
    <div class="header">
        <h1>🎯 Performance Test Report</h1>
        <p><strong>Test ID:</strong> ${summary.testId}</p>
        <p><strong>Duration:</strong> ${(summary.duration / 1000).toFixed(2)}s</p>
        <p><strong>Timestamp:</strong> ${summary.timestamp}</p>
    </div>
    
    <h2>📊 Key Metrics</h2>
    <pre>${JSON.stringify(summary.metrics, null, 2)}</pre>
    
    <h2>✅ Threshold Results</h2>
    ${Object.keys(summary.thresholds).map(name => {
      const threshold = summary.thresholds[name];
      const status = threshold.passed ? 'passed' : 'failed';
      return `<div class="metric ${status}">${threshold.passed ? '✅' : '❌'} ${name}</div>`;
    }).join('')}
</body>
</html>`;
}