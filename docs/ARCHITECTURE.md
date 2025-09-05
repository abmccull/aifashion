# Architecture Design - Nano-Banana App

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Mobile App                            │
│                    (React Native/Expo)                       │
├─────────────────────────────────────────────────────────────┤
│  • Authentication (Supabase Auth)                           │
│  • Camera/Gallery Integration                               │
│  • Image Preview & Editing                                  │
│  • Subscription Management (StoreKit/Play Billing)          │
└──────────────────┬──────────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────────────┐
│                      API Gateway                             │
│                 (DigitalOcean App Platform)                  │
├─────────────────────────────────────────────────────────────┤
│  • Request routing and validation                           │
│  • Rate limiting and DDoS protection                        │
│  • SSL termination                                          │
└──────────────────┬──────────────────────────────────────────┘
                   │
         ┌─────────┴─────────┬─────────────┬─────────────┐
         ▼                   ▼             ▼             ▼
┌──────────────┐   ┌──────────────┐ ┌──────────┐ ┌──────────┐
│   Backend    │   │   Supabase   │ │  Redis   │ │   AI     │
│   API        │   │   Database   │ │  Queue   │ │  Worker  │
├──────────────┤   ├──────────────┤ ├──────────┤ ├──────────┤
│ • Business   │   │ • User data  │ │ • Job    │ │ • Gemini │
│   logic      │   │ • Storage    │ │   queue  │ │   Nano   │
│ • Image      │   │ • Auth       │ │ • Cache  │ │   Banana │
│   pipeline   │   │ • RLS        │ │          │ │ • GPU    │
└──────────────┘   └──────────────┘ └──────────┘ └──────────┘
```

## Component Architecture

### Mobile App Layer
- **Framework**: React Native with Expo
- **State Management**: Redux Toolkit or Zustand
- **Navigation**: React Navigation v6
- **Image Handling**: expo-camera, expo-image-picker
- **Networking**: Axios with retry logic
- **Storage**: AsyncStorage for local caching

### Backend Services
- **API Server**: Node.js with Express or Python with FastAPI
- **Queue Management**: Bull (Node.js) or Celery (Python) with Redis
- **Image Processing**: Sharp (Node.js) or Pillow (Python)
- **AI Integration**: HTTP client for Gemini API calls

### Database Layer
- **Primary Database**: Supabase (PostgreSQL)
- **Storage**: Supabase Storage for images
- **Caching**: Redis for session and result caching
- **Search**: PostgreSQL full-text search

### AI Pipeline
- **Pre-processing**: OpenCV for pose detection
- **Segmentation**: RemBG or custom model
- **Generation**: Gemini Nano Banana API
- **Post-processing**: Color matching, edge blending

## Data Flow

### Try-On Generation Flow
1. User captures/uploads base photo
2. App uploads to Supabase Storage (signed URL)
3. User captures/uploads garment photo
4. App calls `/v1/renders` endpoint
5. Backend queues job in Redis
6. Worker processes images:
   - Fetch from storage
   - Pre-process (pose, segment, scale)
   - Generate prompt
   - Call Gemini API
   - Post-process result
7. Store result in Supabase
8. Notify client via WebSocket
9. Client displays preview

### Authentication Flow
1. User selects auth method
2. Supabase Auth handles provider
3. App receives session token
4. Token attached to all API calls
5. Backend validates with Supabase

### Subscription Flow
1. User hits paywall
2. Native payment sheet shown
3. Purchase completed
4. Receipt sent to backend
5. Backend validates with store
6. Subscription status updated
7. Client refreshes entitlements

## Security Architecture

### API Security
- JWT token validation on all endpoints
- Rate limiting per user and IP
- Request signing for sensitive operations
- Input validation and sanitization

### Data Security
- TLS 1.3 for all connections
- Encryption at rest in database
- Signed URLs with short expiry
- No AI models or secrets in client

### Privacy Controls
- Row Level Security in Supabase
- User-scoped data access
- Data deletion on request
- Audit logging for compliance

## Scalability Design

### Horizontal Scaling
- Stateless API servers behind load balancer
- Multiple GPU workers for AI processing
- Read replicas for database
- CDN for static assets

### Performance Optimization
- Image compression and resizing
- Lazy loading and pagination
- Background job processing
- Predictive pre-caching

### Monitoring Strategy
- Sentry for error tracking
- Custom metrics in PostgreSQL
- CloudWatch or Datadog for infrastructure
- Real-time dashboards for KPIs

## Deployment Architecture

### Infrastructure as Code
```yaml
# docker-compose.yml for local development
version: '3.8'
services:
  api:
    build: ./backend
    ports:
      - "3000:3000"
    environment:
      - SUPABASE_URL=${SUPABASE_URL}
      - SUPABASE_KEY=${SUPABASE_KEY}
  
  redis:
    image: redis:alpine
    ports:
      - "6379:6379"
  
  worker:
    build: ./backend
    command: npm run worker
    depends_on:
      - redis
```

### Production Deployment
- **API**: DigitalOcean App Platform with auto-scaling
- **Database**: Supabase managed PostgreSQL
- **Queue**: DigitalOcean Managed Redis
- **Storage**: Supabase Storage with CDN
- **Monitoring**: Sentry + Custom dashboards

## Integration Architecture

### External Service Integrations

#### Gemini Nano Banana API
```
Request Flow:
Mobile App → Backend API → Redis Queue → AI Worker → Gemini API
                                              ↓
Result Storage ← Database ← Post-Processing ← Gemini Response
```

**Integration Pattern:**
- Async processing with job queue
- Retry logic with exponential backoff
- Circuit breaker for API failures
- Request/response logging for debugging

#### Payment Processing
```
Native Store APIs:
- iOS: StoreKit 2 with server-side validation
- Android: Google Play Billing Library v5

Validation Flow:
Purchase → Native Receipt → Backend Validation → Store API → Database Update
```

#### Supabase Services
```
Authentication: Supabase Auth with JWT tokens
Database: PostgreSQL with Row Level Security
Storage: Object storage with signed URLs
Realtime: WebSocket subscriptions for live updates
```

### API Design Patterns

#### RESTful Endpoints
```
POST   /v1/auth/login           # User authentication
GET    /v1/user/profile         # User data
POST   /v1/images/upload        # Image upload
POST   /v1/renders/create       # Try-on generation
GET    /v1/renders/{id}         # Result retrieval
POST   /v1/subscriptions/verify # Payment validation
```

#### WebSocket Events
```
connection_established    # Client connected
render_queued            # Job added to queue
render_progress          # Processing updates
render_completed         # Result ready
render_failed           # Error occurred
```

## Technology Stack Rationale

### Frontend (React Native + Expo)
**Chosen for:**
- Cross-platform development efficiency
- Native performance for camera/gallery access
- Strong ecosystem for image processing
- Expo's managed workflow for rapid development

**Trade-offs:**
- Some limitations with native modules
- App store approval process for OTA updates
- Bundle size considerations for AI libraries

### Backend (Node.js/Python Hybrid)
**API Server (Node.js):**
- Excellent async I/O for API endpoints
- Strong JSON/REST ecosystem
- Easy WebSocket integration
- Fast development cycle

**AI Workers (Python):**
- Superior AI/ML library ecosystem
- Better integration with computer vision tools
- Robust image processing capabilities
- Easier GPU utilization

### Database (Supabase PostgreSQL)
**Benefits:**
- Managed service reduces operational overhead
- Built-in authentication and authorization
- Real-time subscriptions out of the box
- Strong consistency guarantees
- Advanced querying capabilities

**Considerations:**
- Vendor lock-in risk
- Limited customization of database layer
- Pricing scales with usage

### Queue System (Redis)
**Advantages:**
- In-memory speed for job processing
- Reliable pub/sub for real-time updates
- Persistence options for durability
- Rich data structures for complex workflows

## Performance Specifications

### Response Time Targets
```
Authentication endpoints:    < 200ms
Image upload (signed URLs):  < 100ms
Render job submission:       < 150ms
Database queries:           < 50ms
Static asset delivery:      < 100ms (CDN)
```

### Throughput Requirements
```
Concurrent users:           10,000+
API requests/second:        1,000+
Image uploads/minute:       500+
Render jobs/hour:          5,000+
Database connections:       100+ (pooled)
```

### Scalability Thresholds
```
Auto-scaling triggers:
- CPU utilization > 70%
- Memory usage > 80%
- Queue depth > 100 jobs
- Response time > 500ms

Scale-out strategy:
- Horizontal API server scaling
- GPU worker pool expansion
- Database read replica addition
- CDN cache warming
```

## Error Handling Strategy

### Client-Side Error Recovery
```javascript
// Retry logic with exponential backoff
const apiCall = async (endpoint, data, retries = 3) => {
  try {
    return await fetch(endpoint, { body: JSON.stringify(data) });
  } catch (error) {
    if (retries > 0 && isRetryableError(error)) {
      await sleep(Math.pow(2, 3 - retries) * 1000);
      return apiCall(endpoint, data, retries - 1);
    }
    throw error;
  }
};
```

### Server-Side Error Classification
```
5xx errors: Infrastructure issues, retry recommended
4xx errors: Client errors, fix required
429: Rate limited, backoff required
503: Service unavailable, circuit breaker open
```

### Error Monitoring
- Real-time alerting via Sentry
- Custom metrics in database
- Performance dashboards
- User impact analysis

## Data Architecture

### Storage Strategy
```
Hot Data (Redis):
- Active user sessions
- Render job queue
- Recent API responses
- Real-time notifications

Warm Data (PostgreSQL):
- User profiles and preferences
- Render history and metadata
- Subscription and billing info
- App analytics and usage

Cold Data (Object Storage):
- Original user images
- Generated renders
- Backup and archived data
- System logs and metrics
```

### Data Retention Policy
```
User-generated images:  Retain until deletion request
Render results:        30 days for free users, unlimited for premium
Session data:          24 hours in Redis
Analytics data:        2 years for business intelligence
System logs:          90 days for debugging
```

## Security Deep Dive

### Authentication Flow
```
1. User initiates login (OAuth/Email)
2. Supabase Auth processes credentials
3. JWT token returned with expiration
4. Refresh token stored securely
5. API calls include Bearer token
6. Server validates JWT signature
7. Token refresh before expiration
```

### Authorization Matrix
```
Role           | Upload | Render | Premium | Admin
Free User      |   ✓    |   3/day|    ✗   |   ✗
Premium User   |   ✓    |Unlimited|   ✓   |   ✗
Admin User     |   ✓    |Unlimited|   ✓   |   ✓
```

### Data Protection
```
Encryption in Transit:  TLS 1.3 for all connections
Encryption at Rest:     AES-256 in database/storage
Key Management:         Supabase managed keys
Access Control:         Row Level Security (RLS)
Audit Logging:          All data access logged
```

## Monitoring and Observability

### Application Metrics
```
Business KPIs:
- Daily/Monthly active users
- Render completion rate
- Subscription conversion rate
- User retention metrics

Technical KPIs:
- API response times
- Error rates by endpoint
- Queue processing time
- Database performance
```

### Health Checks
```
/health/live:   Basic service availability
/health/ready:  Dependencies availability
/health/deep:   Full system health check

Monitoring Stack:
- Uptime: UptimeRobot external monitoring
- APM: Sentry for error tracking
- Metrics: Custom dashboard with Grafana
- Logs: Centralized logging with structured format
```

### Alerting Strategy
```
Critical (Immediate):
- Service completely down
- Database unavailable
- Payment processing failures

Warning (15 minutes):
- High error rates (>5%)
- Slow response times (>1s)
- Queue backup (>50 jobs)

Info (Daily digest):
- Performance trends
- Usage statistics
- Cost optimization opportunities
```

## Disaster Recovery

### Backup Strategy
- **Database**: Automated daily backups with point-in-time recovery
- **Images**: Multi-region replication in object storage
- **Code**: Version control with automated deployment
- **Configuration**: Infrastructure as Code (Terraform/Docker)

### Recovery Procedures
```
RTO (Recovery Time Objective): 30 minutes
RPO (Recovery Point Objective): 1 hour

Failover Sequence:
1. Detect service failure (automated monitoring)
2. Notify on-call engineer (PagerDuty)
3. Assess damage and trigger failover
4. Switch DNS to backup infrastructure
5. Restore services from backups
6. Verify system functionality
7. Communicate status to users
```

### Business Continuity
- **Graceful Degradation**: Core features remain available
- **Offline Capability**: Basic app functionality without server
- **Communication Plan**: Status page and user notifications
- **Data Recovery**: Full user data restoration procedures

## Future Architecture Evolution

### Planned Enhancements
```
Phase 1 (Q2 2024):
- Microservices decomposition
- Advanced caching strategies
- Mobile offline capabilities

Phase 2 (Q3 2024):
- Multi-region deployment
- Advanced AI pipeline
- Real-time collaboration features

Phase 3 (Q4 2024):
- Machine learning personalization
- Advanced analytics platform
- Enterprise features rollout
```

### Scalability Roadmap
```
Current: Single-region, monolithic API
Target:  Multi-region, microservices architecture

Migration Strategy:
- Gradual service extraction
- Database sharding preparation
- CDN optimization
- Performance monitoring enhancement
```