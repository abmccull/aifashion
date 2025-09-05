/**
 * Database Performance Tests
 * Tests database query performance and optimization
 */

const { createClient } = require('@supabase/supabase-js');
const config = require('../src/config/environment');

const supabase = createClient(
  config.SUPABASE.URL || 'test-supabase-url',
  config.SUPABASE.SERVICE_KEY || 'test-service-key'
);

class DatabasePerformanceTest {
  constructor() {
    this.results = {
      queries: [],
      summary: {
        totalQueries: 0,
        averageResponseTime: 0,
        slowQueries: [],
        fastQueries: [],
        errors: []
      }
    };
  }

  async measureQuery(name, queryFn, expectedMaxTime = 1000) {
    const startTime = Date.now();
    let error = null;
    let result = null;
    
    try {
      result = await queryFn();
    } catch (err) {
      error = err;
    }
    
    const endTime = Date.now();
    const responseTime = endTime - startTime;
    
    const queryResult = {
      name,
      responseTime,
      expectedMaxTime,
      success: !error,
      error: error?.message,
      resultSize: result?.data?.length || 0,
      timestamp: new Date().toISOString()
    };
    
    this.results.queries.push(queryResult);
    
    if (responseTime > expectedMaxTime) {
      this.results.summary.slowQueries.push(queryResult);
    } else {
      this.results.summary.fastQueries.push(queryResult);
    }
    
    if (error) {
      this.results.summary.errors.push(queryResult);
    }
    
    console.log(`Query: ${name} - ${responseTime}ms ${error ? '[ERROR]' : '[SUCCESS]'}`);
    
    return queryResult;
  }

  async runAllTests() {
    console.log('Starting database performance tests...\n');
    
    // Test basic queries
    await this.testBasicQueries();
    
    // Test pagination performance
    await this.testPaginationQueries();
    
    // Test complex joins
    await this.testComplexQueries();
    
    // Test bulk operations
    await this.testBulkOperations();
    
    // Test concurrent queries
    await this.testConcurrentQueries();
    
    // Calculate summary
    this.calculateSummary();
    
    // Print results
    this.printResults();
    
    return this.results;
  }

  async testBasicQueries() {
    console.log('Testing basic queries...');
    
    // Test user lookup by ID
    await this.measureQuery(
      'User lookup by ID',
      () => supabase
        .from('users')
        .select('*')
        .eq('id', 'test-user-id')
        .single(),
      200
    );
    
    // Test user lookup by email
    await this.measureQuery(
      'User lookup by email',
      () => supabase
        .from('users')
        .select('*')
        .eq('email', 'test@example.com')
        .single(),
      300
    );
    
    // Test wardrobe items for user
    await this.measureQuery(
      'Wardrobe items by user',
      () => supabase
        .from('wardrobe_items')
        .select('*')
        .eq('user_id', 'test-user-id')
        .limit(20),
      500
    );
    
    // Test looks by user
    await this.measureQuery(
      'Looks by user',
      () => supabase
        .from('looks_generated')
        .select('*')
        .eq('user_id', 'test-user-id')
        .order('created_at', { ascending: false })
        .limit(20),
      500
    );
    
    // Test renders by user
    await this.measureQuery(
      'Renders by user',
      () => supabase
        .from('renders')
        .select('*')
        .eq('user_id', 'test-user-id')
        .order('created_at', { ascending: false })
        .limit(20),
      500
    );
  }

  async testPaginationQueries() {
    console.log('\nTesting pagination queries...');
    
    // Test first page
    await this.measureQuery(
      'Wardrobe pagination - page 1',
      () => supabase
        .from('wardrobe_items')
        .select('*', { count: 'exact' })
        .eq('user_id', 'test-user-id')
        .range(0, 19),
      600
    );
    
    // Test middle page
    await this.measureQuery(
      'Wardrobe pagination - page 5',
      () => supabase
        .from('wardrobe_items')
        .select('*', { count: 'exact' })
        .eq('user_id', 'test-user-id')
        .range(80, 99),
      600
    );
    
    // Test large offset
    await this.measureQuery(
      'Wardrobe pagination - page 50',
      () => supabase
        .from('wardrobe_items')
        .select('*', { count: 'exact' })
        .eq('user_id', 'test-user-id')
        .range(980, 999),
      800
    );
  }

  async testComplexQueries() {
    console.log('\nTesting complex queries...');
    
    // Test render with joins
    await this.measureQuery(
      'Render with related data',
      () => supabase
        .from('renders')
        .select(`
          *,
          wardrobe_items!inner(id, name, category),
          looks_generated!inner(id, style, occasion)
        `)
        .eq('user_id', 'test-user-id')
        .limit(10),
      1000
    );
    
    // Test filtered wardrobe search
    await this.measureQuery(
      'Wardrobe search with filters',
      () => supabase
        .from('wardrobe_items')
        .select('*')
        .eq('user_id', 'test-user-id')
        .eq('category', 'tops')
        .in('subcategory', ['shirts', 'blouses'])
        .contains('colors', ['#FF0000'])
        .order('created_at', { ascending: false }),
      800
    );
    
    // Test analytics query
    await this.measureQuery(
      'User activity analytics',
      () => supabase
        .from('renders')
        .select('status')
        .eq('user_id', 'test-user-id')
        .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()),
      1200
    );
  }

  async testBulkOperations() {
    console.log('\nTesting bulk operations...');
    
    // Test bulk insert
    const testItems = Array(10).fill(null).map((_, i) => ({
      id: `test-bulk-${i}-${Date.now()}`,
      user_id: 'test-user-id',
      name: `Bulk Test Item ${i}`,
      category: 'testing',
      subcategory: 'bulk',
      colors: ['#000000'],
      created_at: new Date().toISOString()
    }));
    
    await this.measureQuery(
      'Bulk insert 10 items',
      () => supabase
        .from('wardrobe_items')
        .insert(testItems),
      2000
    );
    
    // Test bulk select
    await this.measureQuery(
      'Bulk select 100 items',
      () => supabase
        .from('wardrobe_items')
        .select('*')
        .limit(100),
      1000
    );
    
    // Clean up test items
    await this.measureQuery(
      'Bulk delete test items',
      () => supabase
        .from('wardrobe_items')
        .delete()
        .eq('category', 'testing'),
      1500
    );
  }

  async testConcurrentQueries() {
    console.log('\nTesting concurrent queries...');
    
    const concurrentQueries = Array(5).fill(null).map((_, i) => 
      this.measureQuery(
        `Concurrent query ${i + 1}`,
        () => supabase
          .from('wardrobe_items')
          .select('*')
          .eq('user_id', 'test-user-id')
          .limit(10),
        1000
      )
    );
    
    const startTime = Date.now();
    await Promise.all(concurrentQueries);
    const endTime = Date.now();
    
    console.log(`5 concurrent queries completed in ${endTime - startTime}ms`);
  }

  calculateSummary() {
    const { queries } = this.results;
    
    this.results.summary.totalQueries = queries.length;
    this.results.summary.averageResponseTime = queries.length > 0 
      ? queries.reduce((sum, q) => sum + q.responseTime, 0) / queries.length 
      : 0;
  }

  printResults() {
    console.log('\n=== DATABASE PERFORMANCE TEST RESULTS ===\n');
    
    const { summary } = this.results;
    
    console.log(`Total Queries: ${summary.totalQueries}`);
    console.log(`Average Response Time: ${summary.averageResponseTime.toFixed(2)}ms`);
    console.log(`Fast Queries (within expected time): ${summary.fastQueries.length}`);
    console.log(`Slow Queries (exceeded expected time): ${summary.slowQueries.length}`);
    console.log(`Failed Queries: ${summary.errors.length}`);
    
    if (summary.slowQueries.length > 0) {
      console.log('\n=== SLOW QUERIES ===');
      summary.slowQueries.forEach(query => {
        console.log(`${query.name}: ${query.responseTime}ms (expected: ${query.expectedMaxTime}ms)`);
      });
    }
    
    if (summary.errors.length > 0) {
      console.log('\n=== FAILED QUERIES ===');
      summary.errors.forEach(query => {
        console.log(`${query.name}: ${query.error}`);
      });
    }
    
    // Performance recommendations
    console.log('\n=== RECOMMENDATIONS ===');
    
    if (summary.slowQueries.length > 0) {
      console.log('- Consider adding indexes for slow queries');
      console.log('- Review query complexity and optimize WHERE clauses');
      console.log('- Consider implementing query result caching');
    }
    
    if (summary.averageResponseTime > 500) {
      console.log('- Overall query performance is suboptimal');
      console.log('- Consider database connection pooling optimization');
      console.log('- Review database server resources');
    }
    
    if (summary.errors.length > 0) {
      console.log('- Fix failed queries before production deployment');
      console.log('- Review database schema and permissions');
    }
    
    console.log('\n=== TEST COMPLETED ===\n');
  }

  // Method to run specific query types
  async runQueryTypeTest(queryType) {
    switch (queryType) {
      case 'basic':
        await this.testBasicQueries();
        break;
      case 'pagination':
        await this.testPaginationQueries();
        break;
      case 'complex':
        await this.testComplexQueries();
        break;
      case 'bulk':
        await this.testBulkOperations();
        break;
      case 'concurrent':
        await this.testConcurrentQueries();
        break;
      default:
        await this.runAllTests();
    }
  }
}

// Export for use in other tests
module.exports = DatabasePerformanceTest;

// Run tests if called directly
if (require.main === module) {
  const tester = new DatabasePerformanceTest();
  tester.runAllTests()
    .then(() => {
      console.log('Database performance testing completed');
      process.exit(0);
    })
    .catch(error => {
      console.error('Database performance testing failed:', error);
      process.exit(1);
    });
}