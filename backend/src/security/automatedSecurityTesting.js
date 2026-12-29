const fs = require('fs').promises;
const path = require('path');
const { execSync, spawn } = require('child_process');
const crypto = require('crypto');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger } = require('./index');

/**
 * Automated Security Testing for CI/CD Pipeline
 * Comprehensive security testing automation including SAST, DAST, dependency scanning,
 * infrastructure testing, and compliance validation
 */
class AutomatedSecurityTestingManager {
  constructor() {
    this.testResults = new Map();
    this.testConfigurations = new Map();
    this.securityGates = new Map();
    this.scanHistories = new Map();
    this.vulnerabilityDatabase = new Map();
    this.testingTools = new Map();
    
    this.severityLevels = {
      CRITICAL: { score: 10, blockDeployment: true },
      HIGH: { score: 7, blockDeployment: true },
      MEDIUM: { score: 4, blockDeployment: false },
      LOW: { score: 1, blockDeployment: false },
      INFO: { score: 0, blockDeployment: false }
    };
    
    this.testTypes = [
      'static_analysis',
      'dynamic_analysis',
      'dependency_scan',
      'secrets_scan',
      'infrastructure_scan',
      'container_scan',
      'license_scan',
      'compliance_check'
    ];
    
    this.initializeSecurityTesting();
  }

  /**
   * Initialize automated security testing framework
   */
  async initializeSecurityTesting() {
    try {
      // Setup testing tools
      await this.setupTestingTools();
      
      // Configure security gates
      await this.configureSecurityGates();
      
      // Initialize test configurations
      await this.initializeTestConfigurations();
      
      // Setup CI/CD integration
      await this.setupCICDIntegration();
      
      // Initialize vulnerability tracking
      await this.initializeVulnerabilityTracking();
      
      auditLogger.logSystem('AUTOMATED_SECURITY_TESTING_INITIALIZED', {
        tools: Array.from(this.testingTools.keys()),
        gates: Array.from(this.securityGates.keys()),
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      logger.error('Failed to initialize automated security testing:', error);
      throw error;
    }
  }

  /**
   * Setup security testing tools
   */
  async setupTestingTools() {
    const tools = [
      {
        name: 'eslint-security',
        type: 'sast',
        language: 'javascript',
        command: 'npx eslint --ext .js --format json --config .eslintrc-security.js',
        configFile: '.eslintrc-security.js',
        enabled: true
      },
      {
        name: 'semgrep',
        type: 'sast',
        language: 'multi',
        command: 'semgrep --config=auto --json --output=/dev/stdout',
        configFile: 'semgrep.yml',
        enabled: true
      },
      {
        name: 'bandit',
        type: 'sast',
        language: 'python',
        command: 'bandit -r . -f json',
        configFile: 'bandit.yml',
        enabled: false // Only if Python code exists
      },
      {
        name: 'npm-audit',
        type: 'dependency',
        language: 'javascript',
        command: 'npm audit --json',
        configFile: null,
        enabled: true
      },
      {
        name: 'retire.js',
        type: 'dependency',
        language: 'javascript',
        command: 'retire --outputformat json',
        configFile: null,
        enabled: true
      },
      {
        name: 'truffleHog',
        type: 'secrets',
        language: 'multi',
        command: 'trufflehog filesystem . --json',
        configFile: 'trufflehog.yml',
        enabled: true
      },
      {
        name: 'gitleaks',
        type: 'secrets',
        language: 'multi',
        command: 'gitleaks detect --report-format json --report-path /dev/stdout',
        configFile: 'gitleaks.toml',
        enabled: true
      },
      {
        name: 'safety',
        type: 'dependency',
        language: 'python',
        command: 'safety check --json',
        configFile: null,
        enabled: false
      },
      {
        name: 'dockerbench',
        type: 'infrastructure',
        language: 'docker',
        command: 'docker run --rm -v /var/run/docker.sock:/var/run/docker.sock docker/docker-bench-security',
        configFile: null,
        enabled: true
      },
      {
        name: 'trivy',
        type: 'container',
        language: 'multi',
        command: 'trivy fs --format json --output /dev/stdout .',
        configFile: 'trivy.yml',
        enabled: true
      },
      {
        name: 'zap-baseline',
        type: 'dast',
        language: 'multi',
        command: 'docker run -t owasp/zap2docker-stable zap-baseline.py -t',
        configFile: 'zap.conf',
        enabled: true
      }
    ];

    for (const tool of tools) {
      this.testingTools.set(tool.name, {
        ...tool,
        lastRun: null,
        lastResults: null,
        configured: false
      });
    }

    // Create configuration files
    await this.createTestingConfigurations();
  }

  /**
   * Configure security gates for CI/CD
   */
  async configureSecurityGates() {
    const gates = [
      {
        name: 'commit_gate',
        stage: 'pre-commit',
        tests: ['secrets_scan', 'basic_sast'],
        blocking: true,
        timeout: 300, // seconds
        conditions: {
          max_critical: 0,
          max_high: 0,
          max_medium: 5,
          max_total_score: 20
        }
      },
      {
        name: 'pr_gate',
        stage: 'pull-request',
        tests: ['static_analysis', 'dependency_scan', 'secrets_scan'],
        blocking: true,
        timeout: 600,
        conditions: {
          max_critical: 0,
          max_high: 2,
          max_medium: 10,
          max_total_score: 50
        }
      },
      {
        name: 'build_gate',
        stage: 'build',
        tests: ['static_analysis', 'dependency_scan', 'license_scan'],
        blocking: true,
        timeout: 900,
        conditions: {
          max_critical: 0,
          max_high: 3,
          max_medium: 15,
          max_total_score: 75
        }
      },
      {
        name: 'deploy_staging_gate',
        stage: 'staging-deploy',
        tests: ['dynamic_analysis', 'infrastructure_scan', 'container_scan'],
        blocking: true,
        timeout: 1800,
        conditions: {
          max_critical: 0,
          max_high: 1,
          max_medium: 20,
          max_total_score: 50
        }
      },
      {
        name: 'deploy_production_gate',
        stage: 'production-deploy',
        tests: ['compliance_check', 'final_security_review'],
        blocking: true,
        timeout: 3600,
        conditions: {
          max_critical: 0,
          max_high: 0,
          max_medium: 5,
          max_total_score: 20,
          require_manual_approval: true
        }
      }
    ];

    gates.forEach(gate => {
      this.securityGates.set(gate.name, {
        ...gate,
        created_at: new Date().toISOString(),
        last_run: null,
        pass_rate: 0
      });
    });
  }

  /**
   * Run security gate
   */
  async runSecurityGate(gateName, context = {}) {
    try {
      const gate = this.securityGates.get(gateName);
      if (!gate) {
        throw new Error(`Security gate ${gateName} not found`);
      }

      const runId = crypto.randomUUID();
      const startTime = Date.now();

      auditLogger.logSystem('SECURITY_GATE_STARTED', {
        gateName,
        runId,
        stage: gate.stage,
        tests: gate.tests,
        context
      });

      const results = {
        gate_name: gateName,
        run_id: runId,
        started_at: new Date().toISOString(),
        completed_at: null,
        status: 'running',
        tests: [],
        summary: {
          total_tests: gate.tests.length,
          passed_tests: 0,
          failed_tests: 0,
          total_vulnerabilities: 0,
          critical_count: 0,
          high_count: 0,
          medium_count: 0,
          low_count: 0,
          total_score: 0
        },
        gate_result: 'pending',
        blocking_issues: [],
        recommendations: []
      };

      // Run each test in the gate
      for (const testType of gate.tests) {
        try {
          const testResult = await this.runSecurityTest(testType, context);
          results.tests.push(testResult);
          
          // Update summary
          if (testResult.status === 'passed') {
            results.summary.passed_tests++;
          } else {
            results.summary.failed_tests++;
          }
          
          results.summary.total_vulnerabilities += testResult.vulnerabilities?.length || 0;
          results.summary.critical_count += testResult.summary?.critical || 0;
          results.summary.high_count += testResult.summary?.high || 0;
          results.summary.medium_count += testResult.summary?.medium || 0;
          results.summary.low_count += testResult.summary?.low || 0;
          results.summary.total_score += testResult.score || 0;
          
        } catch (error) {
          results.tests.push({
            test_type: testType,
            status: 'error',
            error: error.message,
            score: 0
          });
          results.summary.failed_tests++;
        }
      }

      // Evaluate gate conditions
      const gateEvaluation = this.evaluateGateConditions(gate, results.summary);
      results.gate_result = gateEvaluation.passed ? 'passed' : 'failed';
      results.blocking_issues = gateEvaluation.blocking_issues;
      results.recommendations = gateEvaluation.recommendations;

      results.completed_at = new Date().toISOString();
      results.status = 'completed';
      results.duration = Date.now() - startTime;

      // Store results
      this.testResults.set(runId, results);

      // Update gate statistics
      gate.last_run = results.completed_at;
      gate.pass_rate = this.calculateGatePassRate(gateName);

      auditLogger.logSystem('SECURITY_GATE_COMPLETED', {
        gateName,
        runId,
        result: results.gate_result,
        duration: results.duration,
        vulnerabilities: results.summary.total_vulnerabilities,
        score: results.summary.total_score
      });

      return results;

    } catch (error) {
      logger.error(`Security gate ${gateName} failed:`, error);
      throw error;
    }
  }

  /**
   * Run individual security test
   */
  async runSecurityTest(testType, context = {}) {
    try {
      const testConfig = this.testConfigurations.get(testType);
      if (!testConfig) {
        throw new Error(`Test configuration for ${testType} not found`);
      }

      const testId = crypto.randomUUID();
      const startTime = Date.now();

      const result = {
        test_id: testId,
        test_type: testType,
        started_at: new Date().toISOString(),
        completed_at: null,
        status: 'running',
        tools_used: [],
        vulnerabilities: [],
        summary: {
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
          info: 0
        },
        score: 0,
        raw_output: {},
        recommendations: []
      };

      // Get applicable tools for this test type
      const applicableTools = Array.from(this.testingTools.values())
        .filter(tool => tool.type === testType && tool.enabled);

      // Run tools
      for (const tool of applicableTools) {
        try {
          const toolResult = await this.runTestingTool(tool, context);
          result.tools_used.push(tool.name);
          result.raw_output[tool.name] = toolResult;
          
          // Parse tool output and extract vulnerabilities
          const vulnerabilities = this.parseToolOutput(tool, toolResult);
          result.vulnerabilities.push(...vulnerabilities);
          
        } catch (error) {
          logger.warn(`Tool ${tool.name} failed:`, error.message);
          result.raw_output[tool.name] = { error: error.message };
        }
      }

      // Deduplicate and categorize vulnerabilities
      result.vulnerabilities = this.deduplicateVulnerabilities(result.vulnerabilities);
      
      // Update summary
      result.vulnerabilities.forEach(vuln => {
        result.summary[vuln.severity.toLowerCase()]++;
      });

      // Calculate score
      result.score = this.calculateTestScore(result.vulnerabilities);
      
      // Determine test status
      result.status = this.determineTestStatus(result, testConfig);
      
      result.completed_at = new Date().toISOString();
      result.duration = Date.now() - startTime;

      // Generate recommendations
      result.recommendations = this.generateTestRecommendations(result);

      return result;

    } catch (error) {
      logger.error(`Security test ${testType} failed:`, error);
      throw error;
    }
  }

  /**
   * Run specific testing tool
   */
  async runTestingTool(tool, context = {}) {
    try {
      const workingDir = context.workingDir || process.cwd();
      const target = context.target || '.';
      
      // Prepare command
      let command = tool.command;
      
      // Handle target-specific commands
      if (tool.type === 'dast' && context.targetUrl) {
        command += ` ${context.targetUrl}`;
      } else if (tool.type === 'container' && context.containerImage) {
        command = command.replace('.', context.containerImage);
      }

      // Execute command
      const output = await this.executeCommand(command, workingDir);
      
      // Update tool last run
      tool.lastRun = new Date().toISOString();
      
      return output;

    } catch (error) {
      logger.error(`Tool execution failed for ${tool.name}:`, error);
      throw error;
    }
  }

  /**
   * Execute command with timeout
   */
  async executeCommand(command, workingDir = process.cwd(), timeout = 300000) {
    return new Promise((resolve, reject) => {
      const [cmd, ...args] = command.split(' ');
      const child = spawn(cmd, args, {
        cwd: workingDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: timeout
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve({ stdout, stderr, exitCode: code });
        } else {
          reject(new Error(`Command failed with exit code ${code}: ${stderr}`));
        }
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  /**
   * Parse tool output to extract vulnerabilities
   */
  parseToolOutput(tool, output) {
    const vulnerabilities = [];

    try {
      switch (tool.name) {
        case 'eslint-security':
          vulnerabilities.push(...this.parseESLintOutput(output));
          break;
        case 'semgrep':
          vulnerabilities.push(...this.parseSemgrepOutput(output));
          break;
        case 'npm-audit':
          vulnerabilities.push(...this.parseNpmAuditOutput(output));
          break;
        case 'truffleHog':
        case 'gitleaks':
          vulnerabilities.push(...this.parseSecretsOutput(output));
          break;
        case 'trivy':
          vulnerabilities.push(...this.parseTrivyOutput(output));
          break;
        default:
          vulnerabilities.push(...this.parseGenericOutput(output));
      }
    } catch (error) {
      logger.warn(`Failed to parse output from ${tool.name}:`, error.message);
    }

    return vulnerabilities;
  }

  /**
   * Parse ESLint security output
   */
  parseESLintOutput(output) {
    const vulnerabilities = [];
    
    try {
      const results = JSON.parse(output.stdout);
      
      for (const file of results) {
        for (const message of file.messages) {
          if (message.ruleId && message.ruleId.includes('security')) {
            vulnerabilities.push({
              id: crypto.randomUUID(),
              type: 'static_analysis',
              tool: 'eslint-security',
              title: message.message,
              severity: this.mapESLintSeverity(message.severity),
              file: file.filePath,
              line: message.line,
              column: message.column,
              rule: message.ruleId,
              description: message.message,
              fix_guidance: this.getESLintFixGuidance(message.ruleId)
            });
          }
        }
      }
    } catch (error) {
      logger.warn('Failed to parse ESLint output:', error.message);
    }

    return vulnerabilities;
  }

  /**
   * Parse npm audit output
   */
  parseNpmAuditOutput(output) {
    const vulnerabilities = [];
    
    try {
      const auditResult = JSON.parse(output.stdout);
      
      if (auditResult.advisories) {
        for (const [id, advisory] of Object.entries(auditResult.advisories)) {
          vulnerabilities.push({
            id: crypto.randomUUID(),
            type: 'dependency',
            tool: 'npm-audit',
            title: advisory.title,
            severity: advisory.severity.toUpperCase(),
            cve: advisory.cves[0] || null,
            package: advisory.module_name,
            version: advisory.vulnerable_versions,
            description: advisory.overview,
            fix_guidance: `Update ${advisory.module_name} to ${advisory.patched_versions}`,
            references: advisory.references ? advisory.references.split('\n') : []
          });
        }
      }
    } catch (error) {
      logger.warn('Failed to parse npm audit output:', error.message);
    }

    return vulnerabilities;
  }

  /**
   * Parse secrets scanning output
   */
  parseSecretsOutput(output) {
    const vulnerabilities = [];
    
    try {
      const lines = output.stdout.split('\n').filter(line => line.trim());
      
      for (const line of lines) {
        try {
          const finding = JSON.parse(line);
          
          vulnerabilities.push({
            id: crypto.randomUUID(),
            type: 'secrets',
            tool: finding.DetectorName ? 'trufflehog' : 'gitleaks',
            title: `Secret detected: ${finding.DetectorName || finding.RuleID}`,
            severity: 'HIGH',
            file: finding.SourceMetadata?.Data?.Filesystem?.file || finding.File,
            line: finding.SourceMetadata?.Data?.Filesystem?.line || finding.StartLine,
            description: `Potential secret found in code: ${finding.DetectorName || finding.Description}`,
            fix_guidance: 'Remove the secret from code and rotate if already committed'
          });
        } catch (parseError) {
          // Skip lines that aren't valid JSON
          continue;
        }
      }
    } catch (error) {
      logger.warn('Failed to parse secrets output:', error.message);
    }

    return vulnerabilities;
  }

  /**
   * Parse Trivy container scan output
   */
  parseTrivyOutput(output) {
    const vulnerabilities = [];
    
    try {
      const result = JSON.parse(output.stdout);
      
      if (result.Results) {
        for (const target of result.Results) {
          if (target.Vulnerabilities) {
            for (const vuln of target.Vulnerabilities) {
              vulnerabilities.push({
                id: crypto.randomUUID(),
                type: 'container',
                tool: 'trivy',
                title: vuln.Title,
                severity: vuln.Severity,
                cve: vuln.VulnerabilityID,
                package: vuln.PkgName,
                version: vuln.InstalledVersion,
                fixed_version: vuln.FixedVersion,
                description: vuln.Description,
                fix_guidance: vuln.FixedVersion ? `Update to version ${vuln.FixedVersion}` : 'No fix available',
                references: vuln.References || []
              });
            }
          }
        }
      }
    } catch (error) {
      logger.warn('Failed to parse Trivy output:', error.message);
    }

    return vulnerabilities;
  }

  /**
   * Generic output parser
   */
  parseGenericOutput(output) {
    // Fallback parser for tools without specific parsers
    return [];
  }

  /**
   * Deduplicate vulnerabilities
   */
  deduplicateVulnerabilities(vulnerabilities) {
    const unique = new Map();
    
    for (const vuln of vulnerabilities) {
      // Create deduplication key based on type, file, and issue
      const key = `${vuln.type}_${vuln.file || 'global'}_${vuln.rule || vuln.cve || vuln.title}`;
      
      if (!unique.has(key) || this.isHigherSeverity(vuln.severity, unique.get(key).severity)) {
        unique.set(key, vuln);
      }
    }
    
    return Array.from(unique.values());
  }

  /**
   * Calculate test score based on vulnerabilities
   */
  calculateTestScore(vulnerabilities) {
    return vulnerabilities.reduce((score, vuln) => {
      return score + (this.severityLevels[vuln.severity]?.score || 1);
    }, 0);
  }

  /**
   * Determine test status
   */
  determineTestStatus(result, config) {
    const criticalCount = result.summary.critical;
    const highCount = result.summary.high;
    
    if (criticalCount > 0 || (config.block_on_high && highCount > 0)) {
      return 'failed';
    }
    
    return 'passed';
  }

  /**
   * Evaluate security gate conditions
   */
  evaluateGateConditions(gate, summary) {
    const blocking_issues = [];
    const recommendations = [];
    
    // Check critical vulnerabilities
    if (summary.critical_count > gate.conditions.max_critical) {
      blocking_issues.push({
        type: 'critical_vulnerabilities',
        count: summary.critical_count,
        limit: gate.conditions.max_critical,
        message: `${summary.critical_count} critical vulnerabilities found (limit: ${gate.conditions.max_critical})`
      });
    }
    
    // Check high vulnerabilities
    if (summary.high_count > gate.conditions.max_high) {
      blocking_issues.push({
        type: 'high_vulnerabilities',
        count: summary.high_count,
        limit: gate.conditions.max_high,
        message: `${summary.high_count} high vulnerabilities found (limit: ${gate.conditions.max_high})`
      });
    }
    
    // Check total score
    if (summary.total_score > gate.conditions.max_total_score) {
      blocking_issues.push({
        type: 'total_score',
        score: summary.total_score,
        limit: gate.conditions.max_total_score,
        message: `Total vulnerability score ${summary.total_score} exceeds limit (${gate.conditions.max_total_score})`
      });
    }
    
    // Generate recommendations
    if (summary.medium_count > 0) {
      recommendations.push({
        type: 'medium_vulnerabilities',
        message: `Consider addressing ${summary.medium_count} medium severity vulnerabilities`
      });
    }
    
    return {
      passed: blocking_issues.length === 0,
      blocking_issues,
      recommendations
    };
  }

  /**
   * Generate GitHub Actions workflow
   */
  async generateGitHubActionsWorkflow() {
    const workflow = `
name: Security Testing Pipeline

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main, develop ]

jobs:
  security-tests:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
      with:
        fetch-depth: 0
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'
    
    - name: Install dependencies
      run: npm ci
    
    - name: Commit Gate Security Tests
      if: github.event_name == 'push'
      run: |
        node -e "
          const securityTesting = require('./src/security/automatedSecurityTesting');
          securityTesting.runSecurityGate('commit_gate', { 
            workingDir: process.cwd(),
            branch: process.env.GITHUB_REF_NAME || 'main',
            commit: process.env.GITHUB_SHA || 'local'
          }).then(result => {
            if (result.gate_result !== 'passed') {
              console.error('Security gate failed:', result.blocking_issues);
              process.exit(1);
            }
          }).catch(error => {
            console.error('Security test error:', error);
            process.exit(1);
          });
        "
    
    - name: Pull Request Security Tests
      if: github.event_name == 'pull_request'
      run: |
        node -e "
          const securityTesting = require('./src/security/automatedSecurityTesting');
          securityTesting.runSecurityGate('pr_gate', { 
            workingDir: process.cwd(),
            branch: process.env.GITHUB_HEAD_REF || 'feature',
            baseBranch: process.env.GITHUB_BASE_REF || 'main',
            prNumber: process.env.PR_NUMBER || '1'
          }).then(result => {
            if (result.gate_result !== 'passed') {
              console.error('Security gate failed:', result.blocking_issues);
              process.exit(1);
            }
          }).catch(error => {
            console.error('Security test error:', error);
            process.exit(1);
          });
        "
    
    - name: Upload Security Results
      uses: actions/upload-artifact@v3
      if: always()
      with:
        name: security-results
        path: security-results.json

  build-security:
    needs: security-tests
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Build Gate Security Tests
      run: |
        node -e "
          const securityTesting = require('./src/security/automatedSecurityTesting');
          securityTesting.runSecurityGate('build_gate', { 
            workingDir: process.cwd(),
            buildTarget: 'production'
          }).then(result => {
            if (result.gate_result !== 'passed') {
              console.error('Build security gate failed:', result.blocking_issues);
              process.exit(1);
            }
          }).catch(error => {
            console.error('Security test error:', error);
            process.exit(1);
          });
        "

  deploy-staging:
    needs: build-security
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/develop'
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Deploy to Staging
      run: echo "Deploying to staging..."
    
    - name: Staging Security Tests
      run: |
        node -e "
          const securityTesting = require('./src/security/automatedSecurityTesting');
          securityTesting.runSecurityGate('deploy_staging_gate', { 
            targetUrl: 'https://staging.nanobana.app',
            environment: 'staging'
          }).then(result => {
            if (result.gate_result !== 'passed') {
              console.error('Staging security gate failed:', result.blocking_issues);
              process.exit(1);
            }
          }).catch(error => {
            console.error('Security test error:', error);
            process.exit(1);
          });
        "

  deploy-production:
    needs: build-security
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    environment: production
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Production Security Gate
      run: |
        node -e "
          const securityTesting = require('./src/security/automatedSecurityTesting');
          securityTesting.runSecurityGate('deploy_production_gate', { 
            targetUrl: 'https://nanobana.app',
            environment: 'production'
          }).then(result => {
            if (result.gate_result !== 'passed') {
              console.error('Production security gate failed:', result.blocking_issues);
              process.exit(1);
            }
          }).catch(error => {
            console.error('Security test error:', error);
            process.exit(1);
          });
        "
    
    - name: Deploy to Production
      if: success()
      run: echo "Deploying to production..."
    `;

    // Write workflow file
    const workflowDir = path.join(process.cwd(), '.github', 'workflows');
    await fs.mkdir(workflowDir, { recursive: true });
    await fs.writeFile(path.join(workflowDir, 'security-testing.yml'), workflow.trim());
  }

  /**
   * Generate Jenkins pipeline
   */
  async generateJenkinsPipeline() {
    const pipeline = `
pipeline {
    agent any
    
    environment {
        NODE_VERSION = '18'
    }
    
    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }
        
        stage('Setup') {
            steps {
                sh 'node --version'
                sh 'npm ci'
            }
        }
        
        stage('Commit Gate Security') {
            steps {
                script {
                    def result = sh(
                        script: '''
                            node -e "
                                const securityTesting = require('./src/security/automatedSecurityTesting');
                                securityTesting.runSecurityGate('commit_gate', {
                                    workingDir: process.cwd(),
                                    branch: '\${env.BRANCH_NAME}',
                                    commit: '\${env.GIT_COMMIT}'
                                }).then(result => {
                                    console.log(JSON.stringify(result, null, 2));
                                    if (result.gate_result !== 'passed') {
                                        process.exit(1);
                                    }
                                }).catch(error => {
                                    console.error('Security test error:', error);
                                    process.exit(1);
                                });
                            "
                        ''',
                        returnStatus: true
                    )
                    
                    if (result != 0) {
                        error('Security gate failed')
                    }
                }
            }
        }
        
        stage('Build') {
            steps {
                sh 'npm run build'
            }
        }
        
        stage('Build Gate Security') {
            steps {
                script {
                    def result = sh(
                        script: '''
                            node -e "
                                const securityTesting = require('./src/security/automatedSecurityTesting');
                                securityTesting.runSecurityGate('build_gate', {
                                    workingDir: process.cwd(),
                                    buildTarget: 'production'
                                }).then(result => {
                                    if (result.gate_result !== 'passed') {
                                        process.exit(1);
                                    }
                                }).catch(error => {
                                    console.error('Security test error:', error);
                                    process.exit(1);
                                });
                            "
                        ''',
                        returnStatus: true
                    )
                    
                    if (result != 0) {
                        error('Build security gate failed')
                    }
                }
            }
        }
        
        stage('Deploy to Staging') {
            when {
                branch 'develop'
            }
            steps {
                sh 'echo "Deploying to staging..."'
                
                script {
                    def result = sh(
                        script: '''
                            node -e "
                                const securityTesting = require('./src/security/automatedSecurityTesting');
                                securityTesting.runSecurityGate('deploy_staging_gate', {
                                    targetUrl: 'https://staging.nanobana.app',
                                    environment: 'staging'
                                }).then(result => {
                                    if (result.gate_result !== 'passed') {
                                        process.exit(1);
                                    }
                                }).catch(error => {
                                    console.error('Security test error:', error);
                                    process.exit(1);
                                });
                            "
                        ''',
                        returnStatus: true
                    )
                    
                    if (result != 0) {
                        error('Staging security gate failed')
                    }
                }
            }
        }
        
        stage('Deploy to Production') {
            when {
                branch 'main'
            }
            steps {
                input message: 'Deploy to production?', ok: 'Deploy'
                
                script {
                    def result = sh(
                        script: '''
                            node -e "
                                const securityTesting = require('./src/security/automatedSecurityTesting');
                                securityTesting.runSecurityGate('deploy_production_gate', {
                                    targetUrl: 'https://nanobana.app',
                                    environment: 'production'
                                }).then(result => {
                                    if (result.gate_result !== 'passed') {
                                        process.exit(1);
                                    }
                                }).catch(error => {
                                    console.error('Security test error:', error);
                                    process.exit(1);
                                });
                            "
                        ''',
                        returnStatus: true
                    )
                    
                    if (result != 0) {
                        error('Production security gate failed')
                    }
                }
                
                sh 'echo "Deploying to production..."'
            }
        }
    }
    
    post {
        always {
            archiveArtifacts artifacts: 'security-results.json', allowEmptyArchive: true
        }
    }
}
    `;

    // Write Jenkinsfile
    await fs.writeFile(path.join(process.cwd(), 'Jenkinsfile'), pipeline.trim());
  }

  /**
   * Helper methods
   */
  async createTestingConfigurations() {
    // ESLint security configuration
    const eslintSecurityConfig = {
      extends: ['plugin:security/recommended'],
      plugins: ['security'],
      rules: {
        'security/detect-buffer-noassert': 'error',
        'security/detect-child-process': 'error',
        'security/detect-disable-mustache-escape': 'error',
        'security/detect-eval-with-expression': 'error',
        'security/detect-no-csrf-before-method-override': 'error',
        'security/detect-non-literal-fs-filename': 'error',
        'security/detect-non-literal-regexp': 'error',
        'security/detect-non-literal-require': 'error',
        'security/detect-object-injection': 'error',
        'security/detect-possible-timing-attacks': 'error',
        'security/detect-pseudoRandomBytes': 'error',
        'security/detect-unsafe-regex': 'error'
      }
    };

    await fs.writeFile(
      path.join(process.cwd(), '.eslintrc-security.js'),
      `module.exports = ${JSON.stringify(eslintSecurityConfig, null, 2)};`
    );

    // Semgrep configuration
    const semgrepConfig = `
rules:
  - id: hardcoded-secret
    pattern: |
      password = "..."
    message: Hardcoded secret found
    languages: [javascript]
    severity: ERROR
  
  - id: sql-injection
    patterns:
      - pattern: db.query($QUERY)
      - pattern-not: db.query("...")
    message: Possible SQL injection
    languages: [javascript]
    severity: ERROR
    `;

    await fs.writeFile(path.join(process.cwd(), 'semgrep.yml'), semgrepConfig.trim());

    // TruffleHog configuration
    const truffleHogConfig = `
detectors:
  - name: AWS
    keywords: 
      - "AKIA"
      - "aws_access_key_id"
    regex: 'AKIA[0-9A-Z]{16}'
  
  - name: Generic Secret
    keywords:
      - "secret"
      - "password"
      - "token"
    `;

    await fs.writeFile(path.join(process.cwd(), 'trufflehog.yml'), truffleHogConfig.trim());
  }

  async initializeTestConfigurations() {
    const configs = [
      {
        name: 'static_analysis',
        tools: ['eslint-security', 'semgrep'],
        block_on_critical: true,
        block_on_high: true,
        timeout: 600
      },
      {
        name: 'dependency_scan',
        tools: ['npm-audit', 'retire.js'],
        block_on_critical: true,
        block_on_high: false,
        timeout: 300
      },
      {
        name: 'secrets_scan',
        tools: ['truffleHog', 'gitleaks'],
        block_on_critical: true,
        block_on_high: true,
        timeout: 300
      }
    ];

    configs.forEach(config => {
      this.testConfigurations.set(config.name, config);
    });
  }

  async setupCICDIntegration() {
    // Generate CI/CD configuration files
    await this.generateGitHubActionsWorkflow();
    await this.generateJenkinsPipeline();
  }

  async initializeVulnerabilityTracking() {
    // Setup vulnerability tracking and management
    setInterval(async () => {
      await this.updateVulnerabilityDatabase();
    }, 24 * 60 * 60 * 1000); // Daily update
  }

  async updateVulnerabilityDatabase() {
    // Update vulnerability database from external sources
    auditLogger.logSystem('VULNERABILITY_DATABASE_UPDATED', {
      timestamp: new Date().toISOString()
    });
  }

  mapESLintSeverity(severity) {
    return severity === 2 ? 'HIGH' : 'MEDIUM';
  }

  getESLintFixGuidance(ruleId) {
    const guidance = {
      'security/detect-object-injection': 'Validate and sanitize object keys before use',
      'security/detect-non-literal-fs-filename': 'Use whitelisted filenames or validate file paths',
      'security/detect-eval-with-expression': 'Avoid using eval() with dynamic expressions'
    };
    return guidance[ruleId] || 'Review and fix the security issue';
  }

  isHigherSeverity(severity1, severity2) {
    const levels = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
    return (levels[severity1] || 0) > (levels[severity2] || 0);
  }

  calculateGatePassRate(gateName) {
    // Calculate historical pass rate for the gate
    return 85; // Placeholder
  }

  generateTestRecommendations(result) {
    const recommendations = [];
    
    if (result.vulnerabilities.length > 0) {
      recommendations.push({
        type: 'vulnerability_remediation',
        message: `Address ${result.vulnerabilities.length} security vulnerabilities found`
      });
    }
    
    return recommendations;
  }

  // Additional helper methods would be implemented here...
}

// Export singleton instance
module.exports = new AutomatedSecurityTestingManager();