const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger } = require('./index');

/**
 * Security Training Materials and Procedures Manager
 * Comprehensive security awareness training, procedures documentation, and assessment system
 */
class SecurityTrainingManager {
  constructor() {
    this.trainingModules = new Map();
    this.procedures = new Map();
    this.assessments = new Map();
    this.userProgress = new Map();
    this.certifications = new Map();
    this.securityPolicies = new Map();
    
    this.trainingCategories = [
      'security_awareness',
      'data_protection',
      'incident_response',
      'secure_coding',
      'compliance_training',
      'threat_recognition',
      'password_security',
      'phishing_prevention',
      'social_engineering',
      'mobile_security'
    ];
    
    this.initializeTrainingProgram();
  }

  /**
   * Initialize comprehensive training program
   */
  async initializeTrainingProgram() {
    try {
      // Create training modules
      await this.createTrainingModules();
      
      // Create security procedures
      await this.createSecurityProcedures();
      
      // Create security policies
      await this.createSecurityPolicies();
      
      // Create assessments
      await this.createSecurityAssessments();
      
      // Setup training tracking
      await this.setupTrainingTracking();
      
      // Create documentation
      await this.generateTrainingDocumentation();
      
      auditLogger.logSystem('SECURITY_TRAINING_SYSTEM_INITIALIZED', {
        modules: this.trainingModules.size,
        procedures: this.procedures.size,
        policies: this.securityPolicies.size,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      logger.error('Failed to initialize security training program:', error);
      throw error;
    }
  }

  /**
   * Create comprehensive training modules
   */
  async createTrainingModules() {
    const modules = [
      {
        id: 'SEC-001',
        title: 'Security Awareness Fundamentals',
        category: 'security_awareness',
        duration: 45, // minutes
        difficulty: 'beginner',
        mandatory: true,
        frequency: 'annual',
        content: {
          introduction: 'Understanding cybersecurity basics and organizational security posture',
          sections: [
            {
              title: 'Introduction to Cybersecurity',
              content: `
                # Introduction to Cybersecurity

                ## What is Cybersecurity?
                Cybersecurity is the practice of protecting systems, networks, and programs from digital attacks. These attacks are usually aimed at accessing, changing, or destroying sensitive information; extorting money from users; or interrupting normal business processes.

                ## Why Security Matters
                - **Data Protection**: Safeguarding sensitive customer and business information
                - **Business Continuity**: Preventing disruptions to operations
                - **Reputation Management**: Maintaining customer trust and confidence
                - **Regulatory Compliance**: Meeting legal and industry requirements
                - **Financial Protection**: Avoiding costs associated with breaches

                ## Common Threats
                1. **Malware**: Software designed to harm or exploit systems
                2. **Phishing**: Fraudulent attempts to obtain sensitive information
                3. **Social Engineering**: Manipulating people to divulge information
                4. **Ransomware**: Malicious software that encrypts data for ransom
                5. **Data Breaches**: Unauthorized access to confidential data

                ## Your Role in Security
                Every employee plays a critical role in maintaining organizational security:
                - Following security policies and procedures
                - Reporting suspicious activities immediately
                - Keeping software and systems updated
                - Using strong, unique passwords
                - Being cautious with emails and links
              `,
              quiz: [
                {
                  question: 'What is the primary goal of cybersecurity?',
                  options: [
                    'To make systems run faster',
                    'To protect systems, networks, and data from digital attacks',
                    'To reduce IT costs',
                    'To improve user experience'
                  ],
                  correct: 1,
                  explanation: 'Cybersecurity focuses on protecting against digital attacks and threats.'
                }
              ]
            },
            {
              title: 'NanoBana Security Framework',
              content: `
                # NanoBana Security Framework

                ## Our Security Principles
                1. **Zero Trust Architecture**: Never trust, always verify
                2. **Defense in Depth**: Multiple layers of security controls
                3. **Least Privilege Access**: Minimum necessary access rights
                4. **Continuous Monitoring**: 24/7 security surveillance
                5. **Incident Response**: Rapid detection and response to threats

                ## Security Controls
                - **Technical Controls**: Firewalls, encryption, access controls
                - **Administrative Controls**: Policies, procedures, training
                - **Physical Controls**: Facility security, device management

                ## Compliance Requirements
                - **SOC 2 Type II**: Annual compliance audit
                - **GDPR**: Data protection and privacy regulations
                - **PCI DSS**: Payment card security standards
                - **ISO 27001**: Information security management
              `
            }
          ]
        },
        assessment: 'SEC-001-QUIZ',
        certificate: 'Security Awareness Fundamentals Certificate'
      },
      
      {
        id: 'SEC-002',
        title: 'Data Protection and Privacy',
        category: 'data_protection',
        duration: 60,
        difficulty: 'intermediate',
        mandatory: true,
        frequency: 'annual',
        content: {
          introduction: 'Comprehensive data protection practices and privacy regulations',
          sections: [
            {
              title: 'Data Classification and Handling',
              content: `
                # Data Classification and Handling

                ## Data Classification Levels
                1. **Public**: Information available to the general public
                2. **Internal**: Information for internal use only
                3. **Confidential**: Sensitive information requiring protection
                4. **Restricted**: Highly sensitive information with strict access controls

                ## Personal Data Categories
                - **Identity Data**: Name, address, phone, email
                - **Financial Data**: Payment information, bank details
                - **Biometric Data**: Facial recognition, fingerprints
                - **Health Data**: Medical records, health conditions
                - **Behavioral Data**: Usage patterns, preferences

                ## Data Handling Requirements
                - Encrypt sensitive data at rest and in transit
                - Implement access controls based on need-to-know
                - Log all access to sensitive data
                - Regularly review and update data inventories
                - Follow data retention and deletion policies
              `,
              quiz: [
                {
                  question: 'Which data classification level requires the strictest access controls?',
                  options: ['Public', 'Internal', 'Confidential', 'Restricted'],
                  correct: 3,
                  explanation: 'Restricted data requires the highest level of protection and access controls.'
                }
              ]
            },
            {
              title: 'GDPR Compliance',
              content: `
                # GDPR Compliance

                ## Key Principles
                1. **Lawfulness**: Valid legal basis for processing
                2. **Fairness**: Transparent and reasonable processing
                3. **Transparency**: Clear communication about processing
                4. **Purpose Limitation**: Process only for specified purposes
                5. **Data Minimization**: Collect only necessary data
                6. **Accuracy**: Keep data accurate and up-to-date
                7. **Storage Limitation**: Retain data only as long as necessary
                8. **Security**: Implement appropriate security measures

                ## Data Subject Rights
                - Right of access to personal data
                - Right to rectification of inaccurate data
                - Right to erasure (right to be forgotten)
                - Right to restrict processing
                - Right to data portability
                - Right to object to processing
                - Rights related to automated decision making

                ## Processing Personal Data
                - Always have a valid legal basis
                - Document processing activities
                - Implement privacy by design and default
                - Conduct privacy impact assessments when required
                - Respond to data subject requests within 30 days
              `
            }
          ]
        },
        assessment: 'SEC-002-QUIZ'
      },

      {
        id: 'SEC-003',
        title: 'Phishing and Social Engineering Prevention',
        category: 'phishing_prevention',
        duration: 30,
        difficulty: 'beginner',
        mandatory: true,
        frequency: 'semi-annual',
        content: {
          introduction: 'Recognizing and preventing phishing attacks and social engineering tactics',
          sections: [
            {
              title: 'Identifying Phishing Attempts',
              content: `
                # Identifying Phishing Attempts

                ## Common Phishing Indicators
                - **Urgent or threatening language**: "Act now or account will be closed"
                - **Generic greetings**: "Dear Customer" instead of your name
                - **Suspicious sender addresses**: Look-alike domains or misspellings
                - **Requests for sensitive information**: Passwords, SSN, credit cards
                - **Unexpected attachments**: Especially executable files
                - **Mismatched URLs**: Hover over links to see actual destination

                ## Types of Phishing
                1. **Email Phishing**: Mass emails to steal credentials
                2. **Spear Phishing**: Targeted attacks on specific individuals
                3. **Whaling**: Attacks targeting high-profile executives
                4. **Smishing**: SMS/text message phishing
                5. **Vishing**: Voice call phishing

                ## Red Flags to Watch For
                - Poor grammar and spelling
                - Mismatched or suspicious URLs
                - Unexpected requests for information
                - Creates sense of urgency or fear
                - Requests to bypass security procedures
              `
            },
            {
              title: 'Social Engineering Tactics',
              content: `
                # Social Engineering Tactics

                ## Common Techniques
                1. **Pretexting**: Creating false scenarios to gain trust
                2. **Baiting**: Offering something enticing to hook victims
                3. **Tailgating**: Following someone into a secure area
                4. **Quid Pro Quo**: Offering a service in exchange for information
                5. **Authority**: Impersonating authority figures
                6. **Urgency**: Creating time pressure to bypass thinking

                ## Protection Strategies
                - Verify identity through independent channels
                - Be skeptical of unsolicited contact
                - Never provide sensitive information unless verified
                - Follow established procedures for information sharing
                - Report suspicious contacts immediately
                - Trust your instincts if something feels wrong
              `
            }
          ]
        },
        assessment: 'SEC-003-QUIZ'
      },

      {
        id: 'SEC-004',
        title: 'Secure Coding Practices',
        category: 'secure_coding',
        duration: 90,
        difficulty: 'advanced',
        mandatory: false,
        targetRoles: ['developer', 'tech_lead', 'devops'],
        frequency: 'annual',
        content: {
          introduction: 'Best practices for writing secure code and preventing vulnerabilities',
          sections: [
            {
              title: 'OWASP Top 10 Prevention',
              content: `
                # OWASP Top 10 Security Risks and Prevention

                ## 1. Injection Attacks
                **Prevention:**
                - Use parameterized queries and prepared statements
                - Input validation and sanitization
                - Escape special characters
                - Use ORM frameworks properly
                - Implement least privilege database access

                ## 2. Broken Authentication
                **Prevention:**
                - Implement multi-factor authentication
                - Use strong password policies
                - Secure session management
                - Account lockout mechanisms
                - Proper logout functionality

                ## 3. Sensitive Data Exposure
                **Prevention:**
                - Encrypt data at rest and in transit
                - Use strong encryption algorithms
                - Proper key management
                - Minimize data collection
                - Secure data transmission (HTTPS)

                ## 4. XML External Entities (XXE)
                **Prevention:**
                - Disable XML external entity processing
                - Use secure XML parsers
                - Input validation for XML data
                - Implement allow-lists for XML content

                ## 5. Broken Access Control
                **Prevention:**
                - Implement proper authorization checks
                - Use role-based access control
                - Deny by default principle
                - Regular access reviews
                - Secure direct object references
              `
            },
            {
              title: 'Secure Development Lifecycle',
              content: `
                # Secure Development Lifecycle (SDLC)

                ## Planning Phase
                - Threat modeling and risk assessment
                - Security requirements definition
                - Compliance requirement analysis
                - Security architecture design

                ## Development Phase
                - Secure coding standards
                - Code reviews with security focus
                - Static Application Security Testing (SAST)
                - Dependency vulnerability scanning

                ## Testing Phase
                - Dynamic Application Security Testing (DAST)
                - Interactive Application Security Testing (IAST)
                - Penetration testing
                - Security regression testing

                ## Deployment Phase
                - Security configuration reviews
                - Infrastructure security testing
                - Runtime Application Self-Protection (RASP)
                - Continuous security monitoring

                ## Maintenance Phase
                - Vulnerability management
                - Security patch management
                - Incident response procedures
                - Regular security assessments
              `
            }
          ]
        },
        assessment: 'SEC-004-QUIZ'
      },

      {
        id: 'SEC-005',
        title: 'Incident Response Procedures',
        category: 'incident_response',
        duration: 60,
        difficulty: 'intermediate',
        mandatory: true,
        targetRoles: ['all'],
        frequency: 'annual',
        content: {
          introduction: 'Understanding and executing proper incident response procedures',
          sections: [
            {
              title: 'Incident Response Framework',
              content: `
                # Incident Response Framework

                ## NIST Incident Response Lifecycle
                1. **Preparation**: Policies, procedures, tools, training
                2. **Detection and Analysis**: Identify and assess incidents
                3. **Containment, Eradication, and Recovery**: Respond to incidents
                4. **Post-Incident Activity**: Lessons learned and improvements

                ## Incident Classification
                - **Low**: Minor security events with minimal impact
                - **Medium**: Security events with moderate impact
                - **High**: Security events with significant impact
                - **Critical**: Security events with severe impact or data breach

                ## Response Timeline Requirements
                - **Critical**: 15 minutes initial response
                - **High**: 1 hour initial response
                - **Medium**: 4 hours initial response
                - **Low**: 24 hours initial response

                ## Key Response Activities
                - Immediate containment of the threat
                - Evidence collection and preservation
                - Communication with stakeholders
                - System recovery and restoration
                - Documentation of all activities
              `
            },
            {
              title: 'Your Role in Incident Response',
              content: `
                # Your Role in Incident Response

                ## Detection and Reporting
                - Monitor for unusual system behavior
                - Report suspicious activities immediately
                - Document what you observed
                - Preserve evidence when possible
                - Don't attempt to investigate on your own

                ## During an Incident
                - Follow instructions from incident response team
                - Assist with containment efforts as directed
                - Provide information about affected systems
                - Maintain confidentiality about the incident
                - Continue to monitor for related activities

                ## Communication Guidelines
                - Use only approved communication channels
                - Don't discuss incidents on social media
                - Refer media inquiries to PR team
                - Keep customers informed through official channels
                - Document all communications

                ## Recovery Support
                - Assist with system restoration activities
                - Verify system functionality after recovery
                - Monitor for signs of ongoing compromise
                - Update security measures as recommended
                - Participate in lessons learned sessions
              `
            }
          ]
        },
        assessment: 'SEC-005-QUIZ'
      }
    ];

    // Store training modules
    modules.forEach(module => {
      this.trainingModules.set(module.id, {
        ...module,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        version: '1.0',
        status: 'active'
      });
    });
  }

  /**
   * Create comprehensive security procedures
   */
  async createSecurityProcedures() {
    const procedures = [
      {
        id: 'PROC-001',
        title: 'Password Management Procedure',
        category: 'access_control',
        content: `
          # Password Management Procedure

          ## Purpose
          This procedure establishes requirements for creating, managing, and protecting passwords used to access NanoBana systems and applications.

          ## Scope
          This procedure applies to all employees, contractors, and third parties with access to NanoBana systems.

          ## Password Requirements
          - Minimum 12 characters in length
          - Must include uppercase letters, lowercase letters, numbers, and special characters
          - Cannot contain common words or personal information
          - Cannot be reused for the last 12 passwords
          - Must be unique for each system or application

          ## Password Management
          - Use approved password managers for storing passwords
          - Enable multi-factor authentication wherever possible
          - Change passwords immediately if compromise is suspected
          - Report password policy violations to security team

          ## Prohibited Practices
          - Sharing passwords with others
          - Writing passwords down in unsecured locations
          - Using the same password for multiple systems
          - Storing passwords in browsers on shared computers
          - Including passwords in emails or documents

          ## Compliance
          Failure to comply with this procedure may result in disciplinary action.
        `,
        approval_required: true,
        review_frequency: 'annual',
        owner: 'Security Team',
        effective_date: new Date().toISOString()
      },

      {
        id: 'PROC-002',
        title: 'Data Breach Response Procedure',
        category: 'incident_response',
        content: `
          # Data Breach Response Procedure

          ## Purpose
          This procedure outlines the steps to be taken when a data breach is suspected or confirmed.

          ## Immediate Response (Within 30 minutes)
          1. **Contain the breach** - Stop further data exposure
          2. **Assess the scope** - Determine what data was affected
          3. **Notify the incident response team** - security@nanobana.app
          4. **Preserve evidence** - Don't delete logs or alter systems
          5. **Document everything** - Record all actions taken

          ## Investigation Phase (Within 2 hours)
          1. **Conduct forensic analysis** - Determine breach method and scope
          2. **Identify affected individuals** - Create list of impacted users
          3. **Assess regulatory requirements** - Determine notification obligations
          4. **Coordinate response activities** - Assign roles and responsibilities
          5. **Update containment measures** - Implement additional controls

          ## Notification Requirements
          - **Regulatory notifications**: Within 72 hours (GDPR)
          - **Affected individuals**: Without undue delay
          - **Law enforcement**: If criminal activity suspected
          - **Insurance provider**: As required by policy
          - **Business partners**: As required by contracts

          ## Communication Guidelines
          - All communications must be approved by legal counsel
          - Use pre-approved templates for notifications
          - Coordinate with PR team for media responses
          - Maintain detailed communication logs

          ## Recovery and Lessons Learned
          - Implement remediation measures
          - Monitor for additional compromise
          - Conduct post-incident review
          - Update procedures based on lessons learned
        `,
        approval_required: true,
        review_frequency: 'annual',
        owner: 'Security Team',
        effective_date: new Date().toISOString()
      },

      {
        id: 'PROC-003',
        title: 'Secure Development Procedure',
        category: 'development',
        content: `
          # Secure Development Procedure

          ## Purpose
          This procedure defines security requirements and practices for software development activities.

          ## Security Requirements
          - All code must undergo security code review
          - Static analysis tools must be used for vulnerability detection
          - Dependencies must be scanned for known vulnerabilities
          - Security testing must be performed before deployment
          - All data inputs must be validated and sanitized

          ## Code Review Process
          1. **Author review** - Developer reviews their own code
          2. **Peer review** - Another developer reviews the code
          3. **Security review** - Security team reviews for vulnerabilities
          4. **Final approval** - Tech lead approves for merge

          ## Security Testing
          - **Unit tests** - Include security-focused test cases
          - **Integration tests** - Test security controls integration
          - **SAST scanning** - Static application security testing
          - **DAST scanning** - Dynamic application security testing
          - **Dependency scanning** - Check for vulnerable dependencies

          ## Deployment Requirements
          - All deployments must be approved by security team
          - Production systems must have monitoring and alerting
          - Security configurations must be verified
          - Rollback procedures must be tested and documented

          ## Compliance
          All development activities must comply with this procedure before production deployment.
        `,
        approval_required: true,
        review_frequency: 'annual',
        owner: 'Security Team',
        effective_date: new Date().toISOString()
      }
    ];

    procedures.forEach(procedure => {
      this.procedures.set(procedure.id, {
        ...procedure,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        version: '1.0',
        status: 'active'
      });
    });
  }

  /**
   * Create security policies
   */
  async createSecurityPolicies() {
    const policies = [
      {
        id: 'POL-001',
        title: 'Information Security Policy',
        category: 'governance',
        content: `
          # Information Security Policy

          ## Policy Statement
          NanoBana is committed to protecting the confidentiality, integrity, and availability of all information assets. This policy establishes the framework for managing information security risks and ensuring compliance with applicable laws and regulations.

          ## Scope
          This policy applies to all employees, contractors, vendors, and third parties who have access to NanoBana information systems and data.

          ## Roles and Responsibilities
          - **Executive Management**: Provides oversight and resources for information security
          - **Security Team**: Implements and maintains security controls
          - **IT Team**: Maintains secure infrastructure and systems
          - **All Personnel**: Follow security policies and report security incidents

          ## Security Principles
          1. **Confidentiality**: Protect sensitive information from unauthorized disclosure
          2. **Integrity**: Ensure accuracy and completeness of information
          3. **Availability**: Ensure authorized users have access when needed
          4. **Non-repudiation**: Prevent denial of actions or transactions
          5. **Authentication**: Verify the identity of users and systems
          6. **Authorization**: Grant appropriate access based on roles and responsibilities

          ## Compliance and Enforcement
          Violations of this policy may result in disciplinary action, up to and including termination of employment or contract.

          ## Review and Updates
          This policy will be reviewed annually and updated as necessary to address emerging threats and business requirements.
        `,
        approval_authority: 'CEO',
        effective_date: new Date().toISOString(),
        review_frequency: 'annual',
        owner: 'CISO'
      },

      {
        id: 'POL-002',
        title: 'Acceptable Use Policy',
        category: 'usage',
        content: `
          # Acceptable Use Policy

          ## Purpose
          This policy defines acceptable and unacceptable use of NanoBana information systems and resources.

          ## Acceptable Use
          - Business-related activities that support organizational objectives
          - Limited personal use that does not interfere with work duties
          - Educational activities that enhance job skills
          - Communications that maintain professional standards

          ## Prohibited Activities
          - Accessing, modifying, or destroying data without authorization
          - Sharing login credentials or allowing unauthorized system access
          - Installing unauthorized software or hardware
          - Engaging in activities that could damage the organization's reputation
          - Using systems for illegal activities or personal financial gain
          - Bypassing security controls or monitoring systems

          ## Internet and Email Use
          - Internet access is primarily for business purposes
          - Personal use should be limited and not interfere with productivity
          - Email systems are company property and may be monitored
          - Inappropriate content is prohibited in all communications
          - Software downloads must be approved by IT department

          ## Monitoring and Privacy
          - NanoBana reserves the right to monitor system usage
          - Users should have no expectation of privacy on company systems
          - Monitoring will be conducted in accordance with applicable laws
          - Personal information will be protected according to privacy policies

          ## Consequences
          Violations may result in disciplinary action, including termination and legal action.
        `,
        approval_authority: 'CISO',
        effective_date: new Date().toISOString(),
        review_frequency: 'annual',
        owner: 'Security Team'
      }
    ];

    policies.forEach(policy => {
      this.securityPolicies.set(policy.id, {
        ...policy,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        version: '1.0',
        status: 'active'
      });
    });
  }

  /**
   * Create security assessments and quizzes
   */
  async createSecurityAssessments() {
    const assessments = [
      {
        id: 'SEC-001-QUIZ',
        title: 'Security Awareness Fundamentals Assessment',
        module: 'SEC-001',
        passingScore: 80,
        timeLimit: 20, // minutes
        questions: [
          {
            id: 'Q001',
            type: 'multiple_choice',
            question: 'What is the primary purpose of cybersecurity?',
            options: [
              'To make computers run faster',
              'To protect systems, networks, and data from digital attacks',
              'To reduce IT costs',
              'To improve user interfaces'
            ],
            correct: 1,
            explanation: 'Cybersecurity is specifically designed to protect against digital threats and attacks.',
            points: 10
          },
          {
            id: 'Q002',
            type: 'multiple_choice',
            question: 'Which of the following is NOT a common type of cyber threat?',
            options: [
              'Malware',
              'Phishing',
              'Software updates',
              'Ransomware'
            ],
            correct: 2,
            explanation: 'Software updates are security measures, not threats.',
            points: 10
          },
          {
            id: 'Q003',
            type: 'true_false',
            question: 'It is acceptable to share your password with a trusted colleague to help with urgent work.',
            correct: false,
            explanation: 'Passwords should never be shared under any circumstances.',
            points: 15
          },
          {
            id: 'Q004',
            type: 'scenario',
            question: 'You receive an email claiming to be from IT asking you to click a link to verify your account. The email has your name but uses a generic greeting. What should you do?',
            options: [
              'Click the link immediately to verify your account',
              'Forward the email to colleagues to warn them',
              'Delete the email and report it to the security team',
              'Reply asking for more information'
            ],
            correct: 2,
            explanation: 'This is likely a phishing attempt. Report suspicious emails to the security team.',
            points: 15
          },
          {
            id: 'Q005',
            type: 'multiple_select',
            question: 'Which of the following are components of the NanoBana security framework? (Select all that apply)',
            options: [
              'Zero Trust Architecture',
              'Defense in Depth',
              'Unrestricted Access',
              'Continuous Monitoring',
              'Incident Response'
            ],
            correct: [0, 1, 3, 4],
            explanation: 'All except unrestricted access are components of our security framework.',
            points: 20
          }
        ]
      },

      {
        id: 'SEC-002-QUIZ',
        title: 'Data Protection and Privacy Assessment',
        module: 'SEC-002',
        passingScore: 85,
        timeLimit: 25,
        questions: [
          {
            id: 'Q001',
            type: 'multiple_choice',
            question: 'Which data classification level requires the highest security controls?',
            options: ['Public', 'Internal', 'Confidential', 'Restricted'],
            correct: 3,
            explanation: 'Restricted data requires the most stringent security controls.',
            points: 10
          },
          {
            id: 'Q002',
            type: 'scenario',
            question: 'A customer requests access to all personal data you have about them. Under GDPR, how long do you have to respond?',
            options: ['7 days', '15 days', '30 days', '90 days'],
            correct: 2,
            explanation: 'GDPR requires responses to data subject requests within 30 days.',
            points: 15
          },
          {
            id: 'Q003',
            type: 'true_false',
            question: 'Biometric data is considered a special category of personal data under GDPR.',
            correct: true,
            explanation: 'Biometric data requires additional protections under GDPR.',
            points: 10
          }
        ]
      },

      {
        id: 'PHISH-SIM-001',
        title: 'Phishing Simulation Test',
        type: 'simulation',
        category: 'phishing_prevention',
        description: 'Simulated phishing emails to test user awareness',
        scenarios: [
          {
            id: 'PHISH-001',
            type: 'email',
            subject: 'Urgent: Verify Your Account',
            sender: 'security@nanobana-app.com', // Note the typo
            content: `
              Dear Employee,
              
              We have detected suspicious activity on your account. Please click the link below to verify your identity immediately.
              
              [Verify Account Now]
              
              If you do not verify within 24 hours, your account will be suspended.
              
              IT Security Team
            `,
            expectedAction: 'report_phishing',
            indicators: [
              'Urgent language',
              'Generic greeting',
              'Suspicious domain',
              'Threat of account suspension'
            ]
          }
        ]
      }
    ];

    assessments.forEach(assessment => {
      this.assessments.set(assessment.id, {
        ...assessment,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        version: '1.0',
        status: 'active'
      });
    });
  }

  /**
   * Start training assignment for user
   */
  async assignTraining(userId, moduleId, dueDate = null) {
    try {
      const module = this.trainingModules.get(moduleId);
      if (!module) {
        throw new Error(`Training module ${moduleId} not found`);
      }

      const assignmentId = crypto.randomUUID();
      const assignment = {
        id: assignmentId,
        user_id: userId,
        module_id: moduleId,
        status: 'assigned',
        assigned_at: new Date().toISOString(),
        due_date: dueDate || this.calculateDueDate(module),
        started_at: null,
        completed_at: null,
        score: null,
        attempts: 0,
        max_attempts: 3,
        progress: {
          current_section: 0,
          completed_sections: [],
          time_spent: 0 // minutes
        }
      };

      // Initialize user progress if not exists
      if (!this.userProgress.has(userId)) {
        this.userProgress.set(userId, new Map());
      }

      this.userProgress.get(userId).set(assignmentId, assignment);

      auditLogger.logSystem('TRAINING_ASSIGNED', {
        assignmentId,
        userId,
        moduleId,
        dueDate: assignment.due_date
      });

      return assignment;

    } catch (error) {
      logger.error('Failed to assign training:', error);
      throw error;
    }
  }

  /**
   * Start training module
   */
  async startTraining(userId, assignmentId) {
    try {
      const userAssignments = this.userProgress.get(userId);
      if (!userAssignments || !userAssignments.has(assignmentId)) {
        throw new Error('Training assignment not found');
      }

      const assignment = userAssignments.get(assignmentId);
      assignment.status = 'in_progress';
      assignment.started_at = new Date().toISOString();

      auditLogger.logSystem('TRAINING_STARTED', {
        assignmentId,
        userId,
        moduleId: assignment.module_id
      });

      return assignment;

    } catch (error) {
      logger.error('Failed to start training:', error);
      throw error;
    }
  }

  /**
   * Submit assessment answers
   */
  async submitAssessment(userId, assignmentId, answers) {
    try {
      const userAssignments = this.userProgress.get(userId);
      if (!userAssignments || !userAssignments.has(assignmentId)) {
        throw new Error('Training assignment not found');
      }

      const assignment = userAssignments.get(assignmentId);
      const module = this.trainingModules.get(assignment.module_id);
      const assessment = this.assessments.get(module.assessment);

      if (!assessment) {
        throw new Error('Assessment not found');
      }

      // Increment attempts
      assignment.attempts++;

      // Grade assessment
      const results = this.gradeAssessment(assessment, answers);
      
      // Update assignment
      assignment.score = results.score;
      assignment.last_attempt_at = new Date().toISOString();
      assignment.last_attempt_results = results;

      // Check if passed
      if (results.score >= assessment.passingScore) {
        assignment.status = 'completed';
        assignment.completed_at = new Date().toISOString();
        
        // Generate certificate
        const certificate = await this.generateCertificate(userId, module);
        assignment.certificate_id = certificate.id;

        auditLogger.logSystem('TRAINING_COMPLETED', {
          assignmentId,
          userId,
          moduleId: assignment.module_id,
          score: results.score,
          attempts: assignment.attempts
        });
      } else if (assignment.attempts >= assignment.max_attempts) {
        assignment.status = 'failed';
        
        auditLogger.logSystem('TRAINING_FAILED', {
          assignmentId,
          userId,
          moduleId: assignment.module_id,
          score: results.score,
          attempts: assignment.attempts
        });
      } else {
        assignment.status = 'needs_retry';
      }

      return {
        assignment,
        results
      };

    } catch (error) {
      logger.error('Failed to submit assessment:', error);
      throw error;
    }
  }

  /**
   * Grade assessment
   */
  gradeAssessment(assessment, answers) {
    let totalPoints = 0;
    let earnedPoints = 0;
    const questionResults = [];

    assessment.questions.forEach((question, index) => {
      const userAnswer = answers[index];
      totalPoints += question.points;

      let correct = false;
      if (question.type === 'multiple_choice' || question.type === 'true_false') {
        correct = userAnswer === question.correct;
      } else if (question.type === 'multiple_select') {
        correct = Array.isArray(userAnswer) && 
          userAnswer.length === question.correct.length &&
          userAnswer.every(answer => question.correct.includes(answer));
      }

      if (correct) {
        earnedPoints += question.points;
      }

      questionResults.push({
        question_id: question.id,
        user_answer: userAnswer,
        correct: correct,
        points_earned: correct ? question.points : 0,
        explanation: question.explanation
      });
    });

    const score = Math.round((earnedPoints / totalPoints) * 100);

    return {
      score,
      total_points: totalPoints,
      earned_points: earnedPoints,
      questions: questionResults,
      passed: score >= assessment.passingScore
    };
  }

  /**
   * Generate training certificate
   */
  async generateCertificate(userId, module) {
    try {
      const certificateId = crypto.randomUUID();
      const certificate = {
        id: certificateId,
        user_id: userId,
        module_id: module.id,
        title: module.certificate || `${module.title} Certificate`,
        issued_at: new Date().toISOString(),
        expires_at: this.calculateExpirationDate(module),
        verification_code: this.generateVerificationCode(),
        status: 'valid'
      };

      this.certifications.set(certificateId, certificate);

      auditLogger.logSystem('CERTIFICATE_ISSUED', {
        certificateId,
        userId,
        moduleId: module.id,
        title: certificate.title
      });

      return certificate;

    } catch (error) {
      logger.error('Failed to generate certificate:', error);
      throw error;
    }
  }

  /**
   * Get user training dashboard
   */
  getUserTrainingDashboard(userId) {
    const userAssignments = this.userProgress.get(userId) || new Map();
    const assignments = Array.from(userAssignments.values());
    
    const dashboard = {
      user_id: userId,
      summary: {
        total_assignments: assignments.length,
        completed: assignments.filter(a => a.status === 'completed').length,
        in_progress: assignments.filter(a => a.status === 'in_progress').length,
        overdue: assignments.filter(a => 
          a.due_date && new Date(a.due_date) < new Date() && a.status !== 'completed'
        ).length,
        average_score: this.calculateAverageScore(assignments)
      },
      assignments: assignments.sort((a, b) => new Date(b.assigned_at) - new Date(a.assigned_at)),
      certificates: this.getUserCertificates(userId),
      upcoming_deadlines: this.getUpcomingDeadlines(assignments),
      recommended_training: this.getRecommendedTraining(userId)
    };

    return dashboard;
  }

  /**
   * Generate training compliance report
   */
  async generateComplianceReport(options = {}) {
    try {
      const reportId = crypto.randomUUID();
      
      // Collect training statistics
      const allAssignments = [];
      for (const userAssignments of this.userProgress.values()) {
        allAssignments.push(...userAssignments.values());
      }

      const report = {
        id: reportId,
        generated_at: new Date().toISOString(),
        period: options.period || 'current',
        
        summary: {
          total_users: this.userProgress.size,
          total_assignments: allAssignments.length,
          completion_rate: this.calculateCompletionRate(allAssignments),
          average_score: this.calculateAverageScore(allAssignments),
          overdue_assignments: allAssignments.filter(a => 
            a.due_date && new Date(a.due_date) < new Date() && a.status !== 'completed'
          ).length
        },
        
        by_module: this.getModuleStatistics(allAssignments),
        by_department: options.includeDepartments ? this.getDepartmentStatistics(allAssignments) : null,
        compliance_status: this.getComplianceStatus(allAssignments),
        recommendations: this.generateRecommendations(allAssignments)
      };

      auditLogger.logCompliance('TRAINING_COMPLIANCE_REPORT_GENERATED', {
        reportId,
        completionRate: report.summary.completion_rate,
        totalUsers: report.summary.total_users
      });

      return report;

    } catch (error) {
      logger.error('Failed to generate compliance report:', error);
      throw error;
    }
  }

  /**
   * Helper methods
   */
  calculateDueDate(module) {
    const now = new Date();
    if (module.mandatory) {
      now.setDate(now.getDate() + 30); // 30 days for mandatory training
    } else {
      now.setDate(now.getDate() + 60); // 60 days for optional training
    }
    return now.toISOString();
  }

  calculateExpirationDate(module) {
    const now = new Date();
    switch (module.frequency) {
      case 'annual':
        now.setFullYear(now.getFullYear() + 1);
        break;
      case 'semi-annual':
        now.setMonth(now.getMonth() + 6);
        break;
      case 'quarterly':
        now.setMonth(now.getMonth() + 3);
        break;
      default:
        now.setFullYear(now.getFullYear() + 1);
    }
    return now.toISOString();
  }

  generateVerificationCode() {
    return crypto.randomBytes(8).toString('hex').toUpperCase();
  }

  calculateAverageScore(assignments) {
    const scoredAssignments = assignments.filter(a => a.score !== null);
    if (scoredAssignments.length === 0) return 0;
    
    const totalScore = scoredAssignments.reduce((sum, a) => sum + a.score, 0);
    return Math.round(totalScore / scoredAssignments.length);
  }

  calculateCompletionRate(assignments) {
    if (assignments.length === 0) return 0;
    
    const completedCount = assignments.filter(a => a.status === 'completed').length;
    return Math.round((completedCount / assignments.length) * 100);
  }

  getUserCertificates(userId) {
    return Array.from(this.certifications.values()).filter(cert => cert.user_id === userId);
  }

  getUpcomingDeadlines(assignments) {
    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    
    return assignments.filter(a => 
      a.due_date && 
      new Date(a.due_date) > now &&
      new Date(a.due_date) <= sevenDaysFromNow &&
      a.status !== 'completed'
    );
  }

  getRecommendedTraining(userId) {
    // Logic to recommend training based on role, completed training, etc.
    return [];
  }

  getModuleStatistics(assignments) {
    const moduleStats = new Map();
    
    for (const assignment of assignments) {
      if (!moduleStats.has(assignment.module_id)) {
        moduleStats.set(assignment.module_id, {
          module_id: assignment.module_id,
          total_assignments: 0,
          completed: 0,
          average_score: 0,
          average_attempts: 0
        });
      }
      
      const stats = moduleStats.get(assignment.module_id);
      stats.total_assignments++;
      
      if (assignment.status === 'completed') {
        stats.completed++;
      }
      
      if (assignment.score !== null) {
        stats.average_score = (stats.average_score + assignment.score) / 2;
      }
      
      stats.average_attempts = (stats.average_attempts + assignment.attempts) / 2;
    }
    
    return Array.from(moduleStats.values());
  }

  getDepartmentStatistics(assignments) {
    // Would implement department-based statistics
    return {};
  }

  getComplianceStatus(assignments) {
    const mandatoryModules = Array.from(this.trainingModules.values()).filter(m => m.mandatory);
    const complianceStatus = {
      overall: 'compliant',
      modules: []
    };
    
    for (const module of mandatoryModules) {
      const moduleAssignments = assignments.filter(a => a.module_id === module.id);
      const completionRate = this.calculateCompletionRate(moduleAssignments);
      
      complianceStatus.modules.push({
        module_id: module.id,
        title: module.title,
        completion_rate: completionRate,
        status: completionRate >= 95 ? 'compliant' : 'non_compliant'
      });
    }
    
    return complianceStatus;
  }

  generateRecommendations(assignments) {
    const recommendations = [];
    
    // Low completion rate recommendation
    const completionRate = this.calculateCompletionRate(assignments);
    if (completionRate < 80) {
      recommendations.push({
        type: 'completion_rate',
        priority: 'high',
        message: 'Overall training completion rate is below 80%. Consider implementing mandatory deadlines and follow-up procedures.'
      });
    }
    
    return recommendations;
  }

  /**
   * Setup training tracking and notifications
   */
  async setupTrainingTracking() {
    // Schedule daily checks for overdue training
    setInterval(async () => {
      await this.checkOverdueTraining();
    }, 24 * 60 * 60 * 1000); // Daily

    // Schedule weekly compliance reports
    setInterval(async () => {
      await this.generateWeeklyComplianceReport();
    }, 7 * 24 * 60 * 60 * 1000); // Weekly
  }

  async checkOverdueTraining() {
    const now = new Date();
    let overdueCount = 0;
    
    for (const [userId, userAssignments] of this.userProgress.entries()) {
      for (const assignment of userAssignments.values()) {
        if (assignment.due_date && 
            new Date(assignment.due_date) < now && 
            assignment.status !== 'completed') {
          
          // Send reminder notification
          await this.sendTrainingReminder(userId, assignment);
          overdueCount++;
        }
      }
    }
    
    if (overdueCount > 0) {
      auditLogger.logCompliance('OVERDUE_TRAINING_DETECTED', {
        count: overdueCount,
        timestamp: new Date().toISOString()
      });
    }
  }

  async sendTrainingReminder(userId, assignment) {
    // Implementation would send actual notification
    logger.info(`Training reminder sent to user ${userId} for assignment ${assignment.id}`);
  }

  async generateWeeklyComplianceReport() {
    const report = await this.generateComplianceReport({ period: 'weekly' });
    
    auditLogger.logCompliance('WEEKLY_TRAINING_REPORT', {
      reportId: report.id,
      completionRate: report.summary.completion_rate
    });
  }

  /**
   * Generate training documentation
   */
  async generateTrainingDocumentation() {
    const docsDir = path.join(process.cwd(), 'docs', 'security-training');
    await fs.mkdir(docsDir, { recursive: true });

    // Generate module documentation
    for (const module of this.trainingModules.values()) {
      const moduleDoc = this.generateModuleDocumentation(module);
      const filePath = path.join(docsDir, `${module.id}-${module.title.replace(/\s+/g, '-')}.md`);
      await fs.writeFile(filePath, moduleDoc);
    }

    // Generate procedures documentation
    for (const procedure of this.procedures.values()) {
      const filePath = path.join(docsDir, 'procedures', `${procedure.id}-${procedure.title.replace(/\s+/g, '-')}.md`);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, procedure.content);
    }

    // Generate policies documentation
    for (const policy of this.securityPolicies.values()) {
      const filePath = path.join(docsDir, 'policies', `${policy.id}-${policy.title.replace(/\s+/g, '-')}.md`);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, policy.content);
    }
  }

  generateModuleDocumentation(module) {
    return `
# ${module.title}

**Category:** ${module.category}
**Duration:** ${module.duration} minutes
**Difficulty:** ${module.difficulty}
**Mandatory:** ${module.mandatory ? 'Yes' : 'No'}
**Frequency:** ${module.frequency}

## Introduction
${module.content.introduction}

## Sections
${module.content.sections.map(section => `
### ${section.title}
${section.content}
`).join('\n')}

## Assessment
- Assessment ID: ${module.assessment}
- Format: Quiz and practical exercises
- Passing Score: 80%

## Certification
Upon successful completion, participants will receive: ${module.certificate}

---
*Last Updated: ${module.updated_at}*
*Version: ${module.version}*
    `.trim();
  }
}

// Export singleton instance
module.exports = new SecurityTrainingManager();