#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { execSync, spawn } = require('child_process');
const { createConnection } = require('@supabase/supabase-js');
const logger = require('../utils/logger');
const performanceMonitor = require('../services/performanceMonitor');
const cacheService = require('../services/cache');

/**
 * Comprehensive Optimization Analysis Tool
 * Analyzes bundle size, slow queries, memory leaks, and CPU usage
 * Provides actionable recommendations for performance improvements
 */
class OptimizationAnalyzer {
  constructor() {
    this.results = {
      bundleAnalysis: {},
      queryAnalysis: {},
      memoryAnalysis: {},
      cpuAnalysis: {},
      recommendations: [],
      summary: {}
    };
    
    this.thresholds = {
      bundleSize: 5 * 1024 * 1024,    // 5MB
      slowQuery: 1000,               // 1 second
      memoryGrowth: 10,              // 10MB/hour
      cpuUsage: 70                   // 70%
    };
  }

  /**
   * Run complete optimization analysis
   */
  async analyze() {
    console.log('🚀 Starting comprehensive optimization analysis...\n');
    
    try {
      await this.analyzeBundleSize();
      await this.analyzeSlowQueries();
      await this.analyzeMemoryUsage();
      await this.analyzeCPUUsage();
      await this.generateRecommendations();
      await this.generateReport();
      
      console.log('✅ Optimization analysis completed successfully!');
      
    } catch (error) {
      console.error('❌ Analysis failed:', error);
      process.exit(1);
    }
  }

  /**
   * Analyze bundle size for both backend and mobile
   */
  async analyzeBundleSize() {
    console.log('📦 Analyzing bundle sizes...');
    
    try {
      // Analyze backend bundle
      await this.analyzeBackendBundle();
      
      // Analyze mobile bundle if available
      await this.analyzeMobileBundle();
      
      console.log('✅ Bundle analysis completed\n');
      
    } catch (error) {
      console.error('❌ Bundle analysis failed:', error);
      this.results.bundleAnalysis.error = error.message;
    }
  }

  async analyzeBackendBundle() {
    const backendPath = path.join(__dirname, '../../');
    
    // Get package.json dependencies
    const packageJson = JSON.parse(
      await fs.readFile(path.join(backendPath, 'package.json'), 'utf8')
    );
    
    const dependencies = Object.keys(packageJson.dependencies || {});
    const devDependencies = Object.keys(packageJson.devDependencies || {});
    
    // Calculate bundle size using webpack-bundle-analyzer if available
    let bundleSize = 0;
    let bundleBreakdown = {};
    
    try {
      // Use a simple approach - calculate node_modules size
      const nodeModulesPath = path.join(backendPath, 'node_modules');
      bundleSize = await this.getDirectorySize(nodeModulesPath);
      
      // Get top 10 largest packages
      bundleBreakdown = await this.getLargestPackages(nodeModulesPath);
      
    } catch (error) {
      console.warn('Could not analyze node_modules:', error.message);
    }
    
    // Analyze source code size
    const srcSize = await this.getDirectorySize(path.join(backendPath, 'src'));
    
    this.results.bundleAnalysis.backend = {
      totalBundleSize: bundleSize,
      sourceCodeSize: srcSize,
      dependencyCount: dependencies.length,
      devDependencyCount: devDependencies.length,
      largestPackages: bundleBreakdown,
      recommendations: this.getBundleRecommendations('backend', bundleSize, bundleBreakdown)
    };
    
    console.log(`  Backend bundle: ${this.formatBytes(bundleSize)} (${dependencies.length} deps)`);
  }

  async analyzeMobileBundle() {
    const mobilePath = path.join(__dirname, '../../../mobile');
    
    try {
      // Check if mobile directory exists
      await fs.access(mobilePath);
      
      const packageJson = JSON.parse(
        await fs.readFile(path.join(mobilePath, 'package.json'), 'utf8')
      );
      
      const dependencies = Object.keys(packageJson.dependencies || {});
      
      // Calculate bundle size
      const nodeModulesSize = await this.getDirectorySize(path.join(mobilePath, 'node_modules'));
      const srcSize = await this.getDirectorySize(path.join(mobilePath, 'src'));
      
      // Get Metro bundle stats if available
      let metroBundleSize = 0;
      try {
        const metroConfigPath = path.join(mobilePath, 'metro.config.js');
        await fs.access(metroConfigPath);
        // This would require running Metro bundler to get actual bundle size
        metroBundleSize = await this.estimateMetroBundleSize(mobilePath);
      } catch (error) {
        console.warn('Metro bundle size estimation failed:', error.message);
      }
      
      this.results.bundleAnalysis.mobile = {
        nodeModulesSize,
        sourceCodeSize: srcSize,
        estimatedBundleSize: metroBundleSize,
        dependencyCount: dependencies.length,
        recommendations: this.getBundleRecommendations('mobile', metroBundleSize || nodeModulesSize)
      };
      
      console.log(`  Mobile bundle: ${this.formatBytes(metroBundleSize || nodeModulesSize)} (${dependencies.length} deps)`);
      
    } catch (error) {
      console.log('  Mobile bundle analysis skipped (directory not found)');
      this.results.bundleAnalysis.mobile = { error: 'Mobile directory not found' };
    }
  }

  async getDirectorySize(dirPath) {
    try {
      const result = execSync(`du -sb "${dirPath}" 2>/dev/null || echo "0"`, { encoding: 'utf8' });
      return parseInt(result.split('\t')[0]) || 0;
    } catch (error) {
      return 0;
    }
  }

  async getLargestPackages(nodeModulesPath) {
    try {
      const result = execSync(
        `find "${nodeModulesPath}" -maxdepth 2 -type d -name "node_modules" -prune -o -type d -print0 | xargs -0 du -s 2>/dev/null | sort -nr | head -10`,
        { encoding: 'utf8' }
      );
      
      const packages = result.trim().split('\n').map(line => {
        const [size, path] = line.split('\t');
        const packageName = path.split('/').pop();
        return {
          name: packageName,
          size: parseInt(size) * 1024, // Convert from KB to bytes
          path
        };
      });
      
      return packages.filter(pkg => pkg.name && pkg.name !== 'node_modules');
    } catch (error) {
      return [];
    }
  }

  async estimateMetroBundleSize(mobilePath) {
    // This is a simplified estimation
    // In a real scenario, you'd run Metro bundler and analyze the output
    const srcSize = await this.getDirectorySize(path.join(mobilePath, 'src'));
    const assetsSize = await this.getDirectorySize(path.join(mobilePath, 'assets'));
    
    // Estimate based on source + assets + typical overhead
    return srcSize + assetsSize + (500 * 1024); // 500KB overhead
  }

  getBundleRecommendations(platform, bundleSize, breakdown = []) {
    const recommendations = [];
    
    if (bundleSize > this.thresholds.bundleSize) {
      recommendations.push({
        type: 'bundle_size',
        severity: 'high',
        message: `${platform} bundle size (${this.formatBytes(bundleSize)}) exceeds recommended limit (${this.formatBytes(this.thresholds.bundleSize)})`,
        actions: [
          'Remove unused dependencies',
          'Implement code splitting',
          'Use dynamic imports',
          'Optimize image assets'
        ]
      });
    }
    
    // Identify potentially problematic packages
    const largePackages = breakdown.filter(pkg => pkg.size > 10 * 1024 * 1024); // >10MB
    if (largePackages.length > 0) {
      recommendations.push({
        type: 'large_dependencies',
        severity: 'medium',
        message: `Found ${largePackages.length} large dependencies`,
        packages: largePackages.map(pkg => `${pkg.name} (${this.formatBytes(pkg.size)})`),
        actions: [
          'Review if large dependencies are necessary',
          'Look for lighter alternatives',
          'Use tree shaking to remove unused code'
        ]
      });
    }
    
    return recommendations;
  }

  /**
   * Analyze slow database queries
   */
  async analyzeSlowQueries() {
    console.log('🐌 Analyzing slow queries...');
    
    try {
      // Get database connection from environment
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        console.log('  Skipping query analysis (Supabase credentials not found)');
        this.results.queryAnalysis.error = 'Database credentials not available';
        return;
      }
      
      const supabase = createConnection(supabaseUrl, supabaseKey);
      
      // Analyze common query patterns
      const queryAnalysis = await this.performQueryAnalysis(supabase);
      
      this.results.queryAnalysis = {
        totalQueries: queryAnalysis.length,
        slowQueries: queryAnalysis.filter(q => q.duration > this.thresholds.slowQuery),
        recommendations: this.getQueryRecommendations(queryAnalysis),
        indexSuggestions: await this.suggestIndexes(queryAnalysis)
      };
      
      console.log(`  Analyzed ${queryAnalysis.length} query patterns`);
      console.log(`  Found ${this.results.queryAnalysis.slowQueries.length} slow queries\n`);
      
    } catch (error) {
      console.error('❌ Query analysis failed:', error);
      this.results.queryAnalysis.error = error.message;
    }
  }

  async performQueryAnalysis(supabase) {
    const queries = [];
    
    // Test common queries and measure performance
    const testQueries = [
      {
        name: 'user_renders_lookup',
        query: () => supabase.from('renders').select('*').eq('user_id', '00000000-0000-0000-0000-000000000001').limit(10),
        description: 'Fetch user renders'
      },
      {
        name: 'user_wardrobe_lookup',
        query: () => supabase.from('wardrobe').select('*').eq('user_id', '00000000-0000-0000-0000-000000000001').limit(20),
        description: 'Fetch user wardrobe items'
      },
      {
        name: 'popular_garments',
        query: () => supabase.from('popular_garments').select('*').limit(10),
        description: 'Fetch popular garments'
      },
      {
        name: 'user_stats',
        query: () => supabase.from('user_stats').select('*').limit(10),
        description: 'Fetch user statistics'
      }
    ];
    
    for (const testQuery of testQueries) {
      try {
        const startTime = Date.now();
        const result = await testQuery.query();
        const duration = Date.now() - startTime;
        
        queries.push({
          name: testQuery.name,
          description: testQuery.description,
          duration,
          success: !result.error,
          error: result.error?.message,
          rowCount: result.data?.length || 0
        });
        
      } catch (error) {
        queries.push({
          name: testQuery.name,
          description: testQuery.description,
          duration: 0,
          success: false,
          error: error.message,
          rowCount: 0
        });
      }
    }
    
    return queries;
  }

  getQueryRecommendations(queries) {
    const recommendations = [];
    
    const slowQueries = queries.filter(q => q.duration > this.thresholds.slowQuery);
    if (slowQueries.length > 0) {
      recommendations.push({
        type: 'slow_queries',
        severity: 'high',
        message: `Found ${slowQueries.length} slow queries (>${this.thresholds.slowQuery}ms)`,
        queries: slowQueries.map(q => `${q.name}: ${q.duration}ms`),
        actions: [
          'Add database indexes',
          'Optimize query structure',
          'Use query result caching',
          'Implement pagination'
        ]
      });
    }
    
    const failedQueries = queries.filter(q => !q.success);
    if (failedQueries.length > 0) {
      recommendations.push({
        type: 'failed_queries',
        severity: 'critical',
        message: `Found ${failedQueries.length} failed queries`,
        queries: failedQueries.map(q => `${q.name}: ${q.error}`),
        actions: [
          'Fix query syntax errors',
          'Check table and column names',
          'Verify permissions'
        ]
      });
    }
    
    return recommendations;
  }

  async suggestIndexes(queries) {
    const suggestions = [];
    
    // Based on common patterns, suggest indexes
    const slowQueries = queries.filter(q => q.duration > 500 && q.success);
    
    for (const query of slowQueries) {
      switch (query.name) {
        case 'user_renders_lookup':
          suggestions.push({
            table: 'renders',
            columns: ['user_id', 'created_at'],
            type: 'composite',
            reasoning: 'Optimize user render history queries'
          });
          break;
          
        case 'user_wardrobe_lookup':
          suggestions.push({
            table: 'wardrobe',
            columns: ['user_id', 'is_favorite'],
            type: 'composite',
            reasoning: 'Optimize user wardrobe filtering'
          });
          break;
      }
    }
    
    return suggestions;
  }

  /**
   * Analyze memory usage patterns
   */
  async analyzeMemoryUsage() {
    console.log('🧠 Analyzing memory usage...');
    
    try {
      const memoryStats = await this.collectMemoryStats();
      const leakAnalysis = await this.analyzeMemoryLeaks();
      
      this.results.memoryAnalysis = {
        current: memoryStats,
        leakDetection: leakAnalysis,
        recommendations: this.getMemoryRecommendations(memoryStats, leakAnalysis)
      };
      
      console.log(`  Current memory usage: ${this.formatBytes(memoryStats.heapUsed)}`);
      console.log(`  Heap utilization: ${((memoryStats.heapUsed / memoryStats.heapTotal) * 100).toFixed(1)}%`);
      
      if (leakAnalysis.potentialLeaks.length > 0) {
        console.log(`  ⚠️  Found ${leakAnalysis.potentialLeaks.length} potential memory leaks`);
      }
      
      console.log();
      
    } catch (error) {
      console.error('❌ Memory analysis failed:', error);
      this.results.memoryAnalysis.error = error.message;
    }
  }

  async collectMemoryStats() {
    const usage = process.memoryUsage();
    const heapStats = require('v8').getHeapStatistics();
    
    return {
      rss: usage.rss,
      heapTotal: usage.heapTotal,
      heapUsed: usage.heapUsed,
      external: usage.external,
      arrayBuffers: usage.arrayBuffers,
      heapSizeLimit: heapStats.heap_size_limit,
      totalHeapSize: heapStats.total_heap_size,
      usedHeapSize: heapStats.used_heap_size,
      mallocedMemory: heapStats.malloced_memory,
      peakMallocedMemory: heapStats.peak_malloced_memory
    };
  }

  async analyzeMemoryLeaks() {
    const analysis = {
      potentialLeaks: [],
      growthRate: 0,
      recommendations: []
    };
    
    // Take multiple memory snapshots to detect growth
    const snapshots = [];
    const snapshotCount = 5;
    const snapshotInterval = 2000; // 2 seconds
    
    console.log('    Taking memory snapshots...');
    
    for (let i = 0; i < snapshotCount; i++) {
      const usage = process.memoryUsage();
      snapshots.push({
        timestamp: Date.now(),
        heapUsed: usage.heapUsed,
        rss: usage.rss
      });
      
      if (i < snapshotCount - 1) {
        await new Promise(resolve => setTimeout(resolve, snapshotInterval));
      }
    }
    
    // Calculate memory growth rate
    if (snapshots.length >= 2) {
      const first = snapshots[0];
      const last = snapshots[snapshots.length - 1];
      const timeDiff = last.timestamp - first.timestamp;
      const memoryDiff = last.heapUsed - first.heapUsed;
      
      analysis.growthRate = (memoryDiff / timeDiff) * 1000 * 60 * 60; // bytes per hour
      
      if (analysis.growthRate > this.thresholds.memoryGrowth * 1024 * 1024) {
        analysis.potentialLeaks.push({
          type: 'heap_growth',
          rate: analysis.growthRate,
          description: 'Rapid heap memory growth detected'
        });
      }
    }
    
    // Check for large objects in memory
    try {
      if (global.gc) {
        global.gc();
        const afterGC = process.memoryUsage();
        
        // If memory usage is still high after GC, there might be leaks
        if (afterGC.heapUsed > 100 * 1024 * 1024) { // >100MB
          analysis.potentialLeaks.push({
            type: 'high_memory_after_gc',
            usage: afterGC.heapUsed,
            description: 'High memory usage persists after garbage collection'
          });
        }
      }
    } catch (error) {
      // GC not available
    }
    
    return analysis;
  }

  getMemoryRecommendations(memoryStats, leakAnalysis) {
    const recommendations = [];
    
    const heapUtilization = (memoryStats.heapUsed / memoryStats.heapTotal) * 100;
    
    if (heapUtilization > 90) {
      recommendations.push({
        type: 'high_heap_usage',
        severity: 'critical',
        message: `Heap utilization is ${heapUtilization.toFixed(1)}%`,
        actions: [
          'Increase heap size limit',
          'Implement object pooling',
          'Optimize data structures',
          'Add memory cleanup routines'
        ]
      });
    }
    
    if (leakAnalysis.potentialLeaks.length > 0) {
      recommendations.push({
        type: 'memory_leaks',
        severity: 'high',
        message: `Found ${leakAnalysis.potentialLeaks.length} potential memory leaks`,
        leaks: leakAnalysis.potentialLeaks.map(leak => leak.description),
        actions: [
          'Review event listener cleanup',
          'Check for circular references',
          'Implement proper resource disposal',
          'Use WeakMap/WeakSet for temporary references'
        ]
      });
    }
    
    if (memoryStats.external > 50 * 1024 * 1024) { // >50MB
      recommendations.push({
        type: 'high_external_memory',
        severity: 'medium',
        message: `High external memory usage: ${this.formatBytes(memoryStats.external)}`,
        actions: [
          'Review Buffer usage',
          'Optimize image processing',
          'Implement streaming for large data'
        ]
      });
    }
    
    return recommendations;
  }

  /**
   * Analyze CPU usage patterns
   */
  async analyzeCPUUsage() {
    console.log('🔥 Analyzing CPU usage...');
    
    try {
      const cpuStats = await this.collectCPUStats();
      const profileData = await this.profileCPUUsage();
      
      this.results.cpuAnalysis = {
        current: cpuStats,
        profile: profileData,
        recommendations: this.getCPURecommendations(cpuStats, profileData)
      };
      
      console.log(`  Current CPU usage: ${cpuStats.usage.toFixed(1)}%`);
      console.log(`  Load average: ${cpuStats.loadAverage.join(', ')}`);
      
      if (profileData.hotspots.length > 0) {
        console.log(`  Found ${profileData.hotspots.length} performance hotspots`);
      }
      
      console.log();
      
    } catch (error) {
      console.error('❌ CPU analysis failed:', error);
      this.results.cpuAnalysis.error = error.message;
    }
  }

  async collectCPUStats() {
    const os = require('os');
    const startUsage = process.cpuUsage();
    
    // Wait a moment to get accurate CPU usage
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    const endUsage = process.cpuUsage(startUsage);
    const totalUsage = endUsage.user + endUsage.system;
    const cpuUsage = (totalUsage / 1000000) * 100; // Convert to percentage
    
    return {
      usage: Math.min(100, cpuUsage), // Cap at 100%
      loadAverage: os.loadavg(),
      cpuCount: os.cpus().length,
      user: endUsage.user / 1000, // Convert to milliseconds
      system: endUsage.system / 1000
    };
  }

  async profileCPUUsage() {
    const profile = {
      hotspots: [],
      asyncOperations: [],
      recommendations: []
    };
    
    // Simple profiling by measuring execution time of key operations
    const operations = [
      {
        name: 'cache_access',
        operation: async () => {
          for (let i = 0; i < 100; i++) {
            await cacheService.get(`test_key_${i}`);
          }
        }
      },
      {
        name: 'json_serialization',
        operation: async () => {
          const largeObject = { data: Array(1000).fill({ id: 1, name: 'test', values: Array(10).fill(Math.random()) }) };
          for (let i = 0; i < 50; i++) {
            JSON.stringify(largeObject);
          }
        }
      },
      {
        name: 'string_operations',
        operation: async () => {
          let result = '';
          for (let i = 0; i < 10000; i++) {
            result += `String ${i} with some content `;
          }
        }
      }
    ];
    
    console.log('    Profiling operations...');
    
    for (const op of operations) {
      try {
        const startTime = process.hrtime.bigint();
        await op.operation();
        const endTime = process.hrtime.bigint();
        const duration = Number(endTime - startTime) / 1000000; // Convert to milliseconds
        
        if (duration > 100) { // Consider operations >100ms as hotspots
          profile.hotspots.push({
            name: op.name,
            duration,
            severity: duration > 500 ? 'high' : 'medium'
          });
        }
      } catch (error) {
        console.warn(`    Profiling failed for ${op.name}:`, error.message);
      }
    }
    
    return profile;
  }

  getCPURecommendations(cpuStats, profileData) {
    const recommendations = [];
    
    if (cpuStats.usage > this.thresholds.cpuUsage) {
      recommendations.push({
        type: 'high_cpu_usage',
        severity: 'high',
        message: `CPU usage is ${cpuStats.usage.toFixed(1)}%`,
        actions: [
          'Optimize hot code paths',
          'Use worker threads for CPU-intensive tasks',
          'Implement request queuing',
          'Consider horizontal scaling'
        ]
      });
    }
    
    if (profileData.hotspots.length > 0) {
      const highSeverityHotspots = profileData.hotspots.filter(h => h.severity === 'high');
      if (highSeverityHotspots.length > 0) {
        recommendations.push({
          type: 'performance_hotspots',
          severity: 'high',
          message: `Found ${highSeverityHotspots.length} high-impact performance hotspots`,
          hotspots: highSeverityHotspots.map(h => `${h.name}: ${h.duration.toFixed(1)}ms`),
          actions: [
            'Optimize identified bottlenecks',
            'Use caching for expensive operations',
            'Consider algorithmic improvements',
            'Profile with production data'
          ]
        });
      }
    }
    
    const avgLoad = cpuStats.loadAverage[0];
    if (avgLoad > cpuStats.cpuCount * 0.8) {
      recommendations.push({
        type: 'high_system_load',
        severity: 'medium',
        message: `System load average (${avgLoad.toFixed(2)}) is high for ${cpuStats.cpuCount} CPUs`,
        actions: [
          'Monitor system processes',
          'Optimize concurrent operations',
          'Consider resource limits'
        ]
      });
    }
    
    return recommendations;
  }

  /**
   * Generate optimization recommendations
   */
  async generateRecommendations() {
    console.log('💡 Generating optimization recommendations...');
    
    // Collect all recommendations from different analyses
    const allRecommendations = [
      ...(this.results.bundleAnalysis.backend?.recommendations || []),
      ...(this.results.bundleAnalysis.mobile?.recommendations || []),
      ...(this.results.queryAnalysis.recommendations || []),
      ...(this.results.memoryAnalysis.recommendations || []),
      ...(this.results.cpuAnalysis.recommendations || [])
    ];
    
    // Prioritize recommendations by severity
    const prioritized = allRecommendations.sort((a, b) => {
      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return severityOrder[a.severity] - severityOrder[b.severity];
    });
    
    // Add general performance recommendations
    const generalRecommendations = this.getGeneralRecommendations();
    
    this.results.recommendations = [
      ...prioritized,
      ...generalRecommendations
    ];
    
    console.log(`  Generated ${this.results.recommendations.length} recommendations`);
    console.log(`  Priority: ${prioritized.filter(r => r.severity === 'critical').length} critical, ${prioritized.filter(r => r.severity === 'high').length} high\n`);
  }

  getGeneralRecommendations() {
    return [
      {
        type: 'caching_strategy',
        severity: 'medium',
        message: 'Implement comprehensive caching strategy',
        actions: [
          'Use Redis for session and API response caching',
          'Implement edge caching with CDN',
          'Cache frequently accessed database queries',
          'Use browser caching for static assets'
        ]
      },
      {
        type: 'monitoring_setup',
        severity: 'medium',
        message: 'Set up comprehensive monitoring',
        actions: [
          'Implement real-user monitoring (RUM)',
          'Set up alerting for performance degradation',
          'Monitor Core Web Vitals',
          'Track business metrics alongside performance'
        ]
      },
      {
        type: 'mobile_optimization',
        severity: 'medium',
        message: 'Optimize mobile application performance',
        actions: [
          'Implement image lazy loading',
          'Use virtualized lists for large datasets',
          'Optimize for different network conditions',
          'Minimize JavaScript bundle size'
        ]
      }
    ];
  }

  /**
   * Generate comprehensive report
   */
  async generateReport() {
    console.log('📊 Generating optimization report...');
    
    const summary = this.generateSummary();
    this.results.summary = summary;
    
    // Create detailed report
    const report = this.createDetailedReport();
    
    // Save report to file
    const reportPath = path.join(__dirname, '../logs/optimization-report.json');
    const readableReportPath = path.join(__dirname, '../logs/optimization-report.md');
    
    try {
      // Ensure logs directory exists
      await fs.mkdir(path.dirname(reportPath), { recursive: true });
      
      // Save JSON report
      await fs.writeFile(reportPath, JSON.stringify(this.results, null, 2));
      
      // Save readable report
      await fs.writeFile(readableReportPath, report);
      
      console.log(`  Report saved to: ${reportPath}`);
      console.log(`  Readable report: ${readableReportPath}`);
      
    } catch (error) {
      console.error('Failed to save report:', error);
    }
    
    // Print summary to console
    this.printSummary(summary);
  }

  generateSummary() {
    const criticalIssues = this.results.recommendations.filter(r => r.severity === 'critical').length;
    const highIssues = this.results.recommendations.filter(r => r.severity === 'high').length;
    const mediumIssues = this.results.recommendations.filter(r => r.severity === 'medium').length;
    
    let overallScore = 100;
    overallScore -= criticalIssues * 20;
    overallScore -= highIssues * 10;
    overallScore -= mediumIssues * 5;
    overallScore = Math.max(0, overallScore);
    
    return {
      overallScore,
      grade: this.getPerformanceGrade(overallScore),
      totalIssues: criticalIssues + highIssues + mediumIssues,
      criticalIssues,
      highIssues,
      mediumIssues,
      keyFindings: this.getKeyFindings()
    };
  }

  getPerformanceGrade(score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }

  getKeyFindings() {
    const findings = [];
    
    // Bundle analysis findings
    if (this.results.bundleAnalysis.backend?.totalBundleSize > this.thresholds.bundleSize) {
      findings.push(`Backend bundle size exceeds recommended limit`);
    }
    
    // Query analysis findings
    if (this.results.queryAnalysis.slowQueries?.length > 0) {
      findings.push(`${this.results.queryAnalysis.slowQueries.length} slow database queries detected`);
    }
    
    // Memory analysis findings
    if (this.results.memoryAnalysis.leakDetection?.potentialLeaks?.length > 0) {
      findings.push(`Potential memory leaks detected`);
    }
    
    // CPU analysis findings
    if (this.results.cpuAnalysis.profile?.hotspots?.length > 0) {
      findings.push(`Performance hotspots identified in CPU usage`);
    }
    
    return findings;
  }

  createDetailedReport() {
    const timestamp = new Date().toISOString();
    
    return `# Optimization Analysis Report
Generated: ${timestamp}

## Executive Summary
- **Overall Performance Score**: ${this.results.summary.overallScore}/100 (Grade: ${this.results.summary.grade})
- **Total Issues Found**: ${this.results.summary.totalIssues}
  - Critical: ${this.results.summary.criticalIssues}
  - High: ${this.results.summary.highIssues}
  - Medium: ${this.results.summary.mediumIssues}

## Key Findings
${this.results.summary.keyFindings.map(f => `- ${f}`).join('\n')}

## Bundle Analysis
### Backend
- Bundle Size: ${this.formatBytes(this.results.bundleAnalysis.backend?.totalBundleSize || 0)}
- Dependencies: ${this.results.bundleAnalysis.backend?.dependencyCount || 0}
- Source Code: ${this.formatBytes(this.results.bundleAnalysis.backend?.sourceCodeSize || 0)}

### Mobile
${this.results.bundleAnalysis.mobile?.error ? 
  `- ${this.results.bundleAnalysis.mobile.error}` :
  `- Estimated Bundle: ${this.formatBytes(this.results.bundleAnalysis.mobile?.estimatedBundleSize || 0)}
- Dependencies: ${this.results.bundleAnalysis.mobile?.dependencyCount || 0}`
}

## Database Query Analysis
- Total Queries Tested: ${this.results.queryAnalysis.totalQueries || 0}
- Slow Queries: ${this.results.queryAnalysis.slowQueries?.length || 0}

## Memory Analysis
- Current Heap Usage: ${this.formatBytes(this.results.memoryAnalysis.current?.heapUsed || 0)}
- Potential Leaks: ${this.results.memoryAnalysis.leakDetection?.potentialLeaks?.length || 0}

## CPU Analysis
- Current Usage: ${this.results.cpuAnalysis.current?.usage?.toFixed(1) || 0}%
- Performance Hotspots: ${this.results.cpuAnalysis.profile?.hotspots?.length || 0}

## Recommendations
${this.results.recommendations.map((rec, i) => 
  `### ${i + 1}. ${rec.message} (${rec.severity.toUpperCase()})
${rec.actions?.map(action => `- ${action}`).join('\n') || ''}
`).join('\n')}

## Next Steps
1. Address critical and high-priority issues first
2. Implement monitoring for ongoing performance tracking
3. Set up automated performance testing
4. Review recommendations monthly
5. Measure impact of optimizations

---
Report generated by Nano-Banana Optimization Analyzer
`;
  }

  printSummary(summary) {
    console.log('\n' + '='.repeat(50));
    console.log('📋 OPTIMIZATION ANALYSIS SUMMARY');
    console.log('='.repeat(50));
    console.log(`Overall Performance Score: ${summary.overallScore}/100 (${summary.grade})`);
    console.log(`Total Issues: ${summary.totalIssues} (${summary.criticalIssues} critical, ${summary.highIssues} high, ${summary.mediumIssues} medium)`);
    
    if (summary.keyFindings.length > 0) {
      console.log('\nKey Findings:');
      summary.keyFindings.forEach(finding => console.log(`  • ${finding}`));
    }
    
    console.log('\nTop Recommendations:');
    const topRecs = this.results.recommendations
      .filter(r => r.severity === 'critical' || r.severity === 'high')
      .slice(0, 3);
    
    topRecs.forEach((rec, i) => {
      console.log(`  ${i + 1}. ${rec.message} (${rec.severity.toUpperCase()})`);
    });
    
    console.log('\nFor detailed analysis, check the generated report files.');
    console.log('='.repeat(50));
  }

  /**
   * Utility methods
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

// CLI execution
if (require.main === module) {
  const analyzer = new OptimizationAnalyzer();
  
  const args = process.argv.slice(2);
  const flags = {
    bundle: args.includes('--bundle'),
    queries: args.includes('--queries'),
    memory: args.includes('--memory'),
    cpu: args.includes('--cpu'),
    all: args.length === 0 || args.includes('--all')
  };
  
  if (flags.all) {
    analyzer.analyze().catch(console.error);
  } else {
    console.log('🚀 Running selective optimization analysis...\n');
    
    (async () => {
      try {
        if (flags.bundle) await analyzer.analyzeBundleSize();
        if (flags.queries) await analyzer.analyzeSlowQueries();
        if (flags.memory) await analyzer.analyzeMemoryUsage();
        if (flags.cpu) await analyzer.analyzeCPUUsage();
        
        await analyzer.generateRecommendations();
        await analyzer.generateReport();
        
        console.log('✅ Selective analysis completed!');
      } catch (error) {
        console.error('❌ Analysis failed:', error);
        process.exit(1);
      }
    })();
  }
}

module.exports = OptimizationAnalyzer;