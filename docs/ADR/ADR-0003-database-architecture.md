# ADR-0003: Database Architecture and Provider

**Status:** Accepted  
**Date:** 2024-01-20  
**Decision Makers:** Technical Lead, Backend Lead, CTO  
**Consulted:** Senior Engineers, DevOps team  
**Informed:** Full development team, Product team  

## Context and Problem Statement

We need to select a database solution that can handle our application's data requirements effectively. Our data needs include:

- **User management**: Authentication, profiles, preferences, subscriptions
- **Fashion data**: User photos, clothing items, try-on results, metadata
- **Analytics**: Usage patterns, performance metrics, user behavior
- **Real-time features**: Live updates, notifications, collaborative features
- **File storage**: Images, videos, processed results
- **Compliance**: GDPR, data privacy, user data protection

The database choice will impact development velocity, scalability, operational complexity, and long-term maintenance costs.

## Decision Drivers

- **Development Speed**: Minimize backend development time
- **Scalability**: Handle 100k+ users with good performance
- **Real-time Capabilities**: Support live updates and notifications
- **File Storage**: Integrated solution for images and media
- **Authentication**: Built-in user management and security
- **Type Safety**: Strong integration with TypeScript
- **Operational Overhead**: Minimize database administration tasks
- **Cost Effectiveness**: Reasonable pricing as we scale
- **GDPR Compliance**: Built-in privacy and compliance features
- **Backup/Recovery**: Reliable data protection and recovery options

## Considered Options

1. **Supabase**: Open-source Firebase alternative with PostgreSQL
2. **Firebase**: Google's Backend-as-a-Service platform
3. **Self-managed PostgreSQL**: Traditional database on cloud infrastructure
4. **PlanetScale**: Serverless MySQL platform
5. **MongoDB Atlas**: Managed document database
6. **AWS RDS + S3**: Traditional cloud database with separate storage

## Decision Outcome

**Chosen option: Supabase**, because:
- PostgreSQL foundation provides ACID guarantees and complex query capabilities
- Built-in authentication system reduces development time by weeks
- Integrated file storage eliminates need for separate storage service
- Real-time subscriptions perfect for live updates
- Excellent TypeScript support with auto-generated types
- Row Level Security (RLS) provides fine-grained data protection
- Cost-effective pricing structure
- Open-source foundation reduces vendor lock-in risk

### Positive Consequences

- **Rapid Development**: Built-in auth, storage, and real-time features accelerate development
- **Type Safety**: Auto-generated TypeScript types prevent runtime errors
- **Security**: Row Level Security provides robust data protection out of the box
- **PostgreSQL Power**: Access to advanced SQL features, indexing, and performance optimization
- **Single Platform**: Database, auth, storage, and real-time in one integrated solution
- **Developer Experience**: Excellent dashboard, documentation, and tooling
- **Open Source**: Can self-host if needed, reducing vendor lock-in risk
- **Cost Predictable**: Clear pricing based on usage metrics

### Negative Consequences

- **Platform Dependency**: Significant integration with Supabase-specific features
- **Newer Platform**: Less mature than alternatives like Firebase or AWS
- **Limited Customization**: Some database optimizations require PostgreSQL expertise
- **Pricing Uncertainty**: Costs may increase significantly with scale
- **Feature Limitations**: Some advanced PostgreSQL features may not be available

## Pros and Cons of the Options

### Supabase

**Good:**
- PostgreSQL foundation with ACID guarantees and complex queries
- Built-in authentication with social providers, magic links, and phone auth
- Integrated file storage with automatic optimization and CDN
- Real-time subscriptions with WebSocket connections
- Row Level Security for fine-grained data protection
- Auto-generated TypeScript types from schema
- Excellent developer experience with dashboard and CLI tools
- Open-source with self-hosting options
- Reasonable pricing: $25/month for production tier

**Bad:**
- Relatively new platform (founded 2020) with evolving features
- Limited control over PostgreSQL optimization and configuration
- Vendor lock-in despite open-source foundation
- May become expensive at very large scale
- Some advanced PostgreSQL features not accessible through dashboard

### Firebase

**Good:**
- Mature platform with proven scalability (used by major apps)
- Excellent real-time database capabilities
- Strong mobile SDK integration
- Comprehensive authentication system
- Generous free tier for development
- Google's reliability and infrastructure

**Bad:**
- NoSQL document model less suitable for complex relational data
- Vendor lock-in with Google-specific APIs
- More expensive at scale compared to alternatives
- Less flexibility for complex queries and data modeling
- No built-in SQL capabilities for reporting and analytics

### Self-managed PostgreSQL

**Good:**
- Complete control over database configuration and optimization
- No vendor lock-in or platform dependencies
- Potentially lower costs at scale
- Access to all PostgreSQL features and extensions
- Can optimize specifically for our use case

**Bad:**
- Requires significant DevOps expertise and time investment
- Need to build authentication, file storage, and real-time features from scratch
- Higher operational overhead for backups, monitoring, scaling
- Security and compliance becomes our full responsibility
- Slower development velocity due to infrastructure overhead

### PlanetScale

**Good:**
- Serverless scaling with excellent performance
- Git-like branching for database schema changes
- Strong TypeScript integration with Prisma
- No connection limits or connection pooling issues
- Excellent developer experience

**Bad:**
- MySQL-based, lacks some PostgreSQL features we need
- No built-in authentication or file storage
- More expensive than traditional database options
- Relatively new platform with unknown long-term viability
- Limited real-time capabilities compared to Supabase

### MongoDB Atlas

**Good:**
- Document model good for flexible, evolving schemas
- Excellent scaling and performance capabilities
- Strong aggregation pipeline for analytics
- Mature platform with good tooling and support
- Good integration with Node.js ecosystem

**Bad:**
- NoSQL model less suitable for relational fashion data
- Need separate services for auth, storage, and real-time features
- More complex to ensure data consistency
- TypeScript integration requires additional tooling
- Higher operational complexity for complex queries

## Implementation Details

### Schema Design

```sql
-- Core user management
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  first_name TEXT,
  last_name TEXT,
  height DECIMAL(5,2), -- in centimeters
  subscription_status TEXT DEFAULT 'free',
  subscription_plan TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User photos for try-on
CREATE TABLE user_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  thumbnail_url TEXT,
  angle TEXT CHECK (angle IN ('front', 'side', 'back', 'three-quarter')),
  photo_type TEXT CHECK (photo_type IN ('full-body', 'upper-body', 'lower-body')),
  is_default BOOLEAN DEFAULT FALSE,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Wardrobe items
CREATE TABLE wardrobe_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  thumbnail_url TEXT,
  category TEXT NOT NULL,
  brand TEXT,
  name TEXT,
  colors TEXT[],
  size TEXT,
  price DECIMAL(10,2),
  purchase_link TEXT,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Try-on renders
CREATE TABLE renders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  user_photo_id UUID REFERENCES user_photos(id),
  wardrobe_item_id UUID REFERENCES wardrobe_items(id),
  result_image_url TEXT,
  thumbnail_url TEXT,
  status TEXT DEFAULT 'processing',
  processing_time_ms INTEGER,
  quality_score DECIMAL(3,2),
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  completed_at TIMESTAMP WITH TIME ZONE
);
```

### Row Level Security Setup

```sql
-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE wardrobe_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE renders ENABLE ROW LEVEL SECURITY;

-- Users can only access their own data
CREATE POLICY user_policy ON users 
  FOR ALL USING (auth.uid() = id);

CREATE POLICY user_photos_policy ON user_photos 
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY wardrobe_items_policy ON wardrobe_items 
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY renders_policy ON renders 
  FOR ALL USING (auth.uid() = user_id);
```

### TypeScript Integration

```typescript
// Auto-generated types from Supabase
export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          first_name: string | null;
          last_name: string | null;
          height: number | null;
          subscription_status: string;
          subscription_plan: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          first_name?: string | null;
          last_name?: string | null;
          height?: number | null;
          subscription_status?: string;
          subscription_plan?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          first_name?: string | null;
          last_name?: string | null;
          height?: number | null;
          subscription_status?: string;
          subscription_plan?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      // ... other tables
    };
  };
}
```

### Performance Optimization

```sql
-- Indexes for common query patterns
CREATE INDEX idx_user_photos_user_id ON user_photos(user_id);
CREATE INDEX idx_user_photos_default ON user_photos(user_id, is_default) WHERE is_default = true;

CREATE INDEX idx_wardrobe_items_user_id ON wardrobe_items(user_id);
CREATE INDEX idx_wardrobe_items_category ON wardrobe_items(user_id, category);

CREATE INDEX idx_renders_user_id ON renders(user_id);
CREATE INDEX idx_renders_status ON renders(user_id, status);
CREATE INDEX idx_renders_created_at ON renders(created_at DESC);

-- Partial indexes for better performance
CREATE INDEX idx_renders_processing ON renders(user_id, created_at) 
  WHERE status = 'processing';
```

## Migration Strategy

If we need to migrate away from Supabase:

1. **Data Export**: Use pg_dump for complete PostgreSQL backup
2. **Schema Migration**: Convert PostgreSQL schema to target database
3. **Application Changes**: Update authentication and storage integrations
4. **Testing**: Comprehensive testing with production data volume
5. **Gradual Cutover**: Blue-green deployment with data sync

## Monitoring and Maintenance

### Key Metrics to Monitor
- Database connection pool utilization
- Query performance and slow query identification  
- Storage usage and growth patterns
- Authentication success/failure rates
- Real-time subscription connection counts

### Regular Maintenance Tasks
- Monitor and optimize slow queries
- Review and update indexes based on usage patterns
- Clean up unused files in storage buckets
- Review and audit Row Level Security policies
- Monitor costs and usage against budgets

## Links

- [ADR-0001: Technology Stack Selection](./ADR-0001-technology-stack-selection.md) - Overall technology decisions
- [ADR-0005: Authentication Strategy](./ADR-0005-authentication-strategy.md) - Detailed authentication implementation
- [ADR-0007: Caching Strategy](./ADR-0007-caching-strategy.md) - Database performance optimization