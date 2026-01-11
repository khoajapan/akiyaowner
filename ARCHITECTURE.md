# Akiya Owner Platform - Architecture Overview

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         FRONTEND (Next.js)                       │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐   │
│  │ Landing Page │  │ Browse Page  │  │ Owner Profile Form │   │
│  └──────────────┘  └──────────────┘  └────────────────────┘   │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐   │
│  │  Chat Room   │  │ Admin Panel  │  │ Subscription Page  │   │
│  └──────────────┘  └──────────────┘  └────────────────────┘   │
└───────────────┬─────────────────────────────┬──────────────────┘
                │                             │
                │ Real-time Queries           │ REST API
                │ & Mutations                 │ (Auth, Payment)
                ▼                             ▼
┌──────────────────────────┐      ┌───────────────────────────┐
│  CONVEX (Database)       │      │  GO BACKEND (API Server)  │
│                          │      │                           │
│  - Users                 │      │  - LINE OAuth             │
│  - Owner Profiles        │      │  - Email Magic Link       │
│  - Chat Requests         │      │  - JWT Tokens             │
│  - Chat Rooms            │      │  - Stripe Checkout        │
│  - Messages              │      │  - Stripe Webhooks        │
│  - Moderation            │      │  - DeepL Translation      │
│  - Audit Logs            │      │                           │
│                          │◀─────│  HTTP API Calls           │
│  70+ Functions           │      │  (Mutations)              │
│  10 Tables               │      │                           │
│  39 Indexes              │      │                           │
└──────────────────────────┘      └─────────┬─────────────────┘
                                            │
                                            │ Webhooks
                                            ▼
                            ┌───────────────────────────────┐
                            │   EXTERNAL SERVICES           │
                            │                               │
                            │  - Stripe (Payments)          │
                            │  - DeepL (Translation)        │
                            │  - LINE (OAuth)               │
                            │  - Resend/SES (Email)         │
                            └───────────────────────────────┘
```

## Tech Stack Summary

### Frontend
- **Framework**: Next.js 14.2.0 (App Router)
- **UI**: React 18.3.0 + Tailwind CSS + shadcn/ui
- **Real-time**: Convex React Client
- **Language**: TypeScript 5.3.3

### Backend
- **API Server**: Go 1.21
- **Database**: Convex (TypeScript)
- **Router**: Chi v5
- **Authentication**: JWT (golang-jwt/jwt)
- **Payments**: Stripe Go SDK v76
- **Translation**: DeepL REST API

### External Services
- **Database**: Convex.dev (Real-time TypeScript)
- **Payments**: Stripe (Subscription billing)
- **Translation**: DeepL API (Japanese ↔ English)
- **Auth**: LINE Login (OAuth 2.0)
- **Email**: TBD (Resend or AWS SES)

## Data Flow

### Owner Registration Flow
```
1. Owner clicks "Register as Owner"
2. Frontend → Go Backend: GET /auth/line
3. Go Backend → LINE: OAuth authorization
4. LINE → User: Approval screen
5. User → LINE: Approve
6. LINE → Go Backend: GET /auth/line/callback?code=xxx
7. Go Backend → LINE: Exchange code for access token
8. LINE → Go Backend: Access token + user profile
9. Go Backend → Convex: POST /api/mutation/users/createOwner
10. Convex: Insert user with role="owner", status="pending_verification"
11. Go Backend → Frontend: Set httpOnly cookie with JWT
12. Frontend: Redirect to /owner/dashboard
```

### Buyer Subscription Flow
```
1. Buyer enters email on /subscribe
2. Frontend → Go Backend: POST /api/subscription/create-checkout
3. Go Backend → Stripe: Create checkout session
4. Stripe → Go Backend: Checkout session URL
5. Go Backend → Frontend: Return checkout URL
6. Frontend → Stripe: Redirect to checkout
7. User → Stripe: Enter payment details
8. Stripe → Go Backend: POST /webhooks/stripe (checkout.session.completed)
9. Go Backend → Convex: POST /api/mutation/users/updateBuyerSubscription
10. Convex: Update subscriptionStatus = "active"
11. Frontend: Real-time subscription status update via Convex
```

### Chat Request Flow
```
1. Buyer browses owner profiles on /browse
2. Frontend → Convex: Query ownerProfiles.getPublishedProfiles
3. Convex → Frontend: Return published profiles
4. Buyer clicks "Request Chat" on profile
5. Frontend → Convex: Mutation chatAccessRequests.createRequest
6. Convex: Validate subscription, create request with status="pending"
7. Owner sees request in dashboard (real-time via Convex subscription)
8. Owner clicks "Approve"
9. Frontend → Convex: Mutation chatAccessRequests.approveRequest
10. Convex: Create chat room, update stats, set request status="approved"
11. Both users redirected to /chat/[roomId]
```

### Real-time Chat Flow
```
1. Buyer types message in chat UI
2. Frontend → Convex: Query moderation.checkMessage
3. Convex: Check against 40 keywords, return severity
4. If high severity: Show warning overlay, block send
5. If low/medium: Show warning, allow send
6. Frontend → Convex: Mutation messages.sendMessage
7. Convex: Insert message with moderationStatus="clean", translationStatus="pending"
8. Frontend: Message appears immediately (Convex real-time subscription)
9. Go Backend Worker → Convex: Query messages with translationStatus="pending"
10. Go Backend → DeepL: POST /v2/translate
11. DeepL → Go Backend: Translated text
12. Go Backend → Convex: Mutation messages.updateTranslation
13. Convex: Update message with translated text, translationStatus="completed"
14. Frontend: Translation appears (real-time update)
```

## Security Architecture

### Authentication Layers
1. **Frontend**: JWT in httpOnly cookie (prevents XSS)
2. **API Gateway**: JWT validation middleware
3. **Convex**: Role-based access control in every function
4. **Stripe**: Webhook signature verification

### Legal Compliance
1. **Schema Enforcement**: No pricing fields in database
2. **Keyword Detection**: 40 prohibited terms (exact/contains/regex)
3. **Pre-send Moderation**: Frontend checks before sending
4. **Post-send Review**: Admin can review flagged messages
5. **Audit Logging**: 6 categories of compliance logs

### Data Protection
- No exact addresses stored (prefecture/city only)
- No pricing information anywhere
- No direct contact exchange (moderated)
- Encrypted JWT tokens (HS256)
- Stripe PCI compliance for payments

## Deployment Architecture (Recommended)

```
┌────────────────────────────────────────────────────────┐
│                      PRODUCTION                         │
│                                                         │
│  ┌──────────────┐    ┌──────────────┐                 │
│  │  Vercel      │    │  Fly.io      │                 │
│  │  (Frontend)  │    │  (Go API)    │                 │
│  │              │    │              │                 │
│  │  Next.js     │───▶│  Go Backend  │                 │
│  │  Static      │    │  4 Regions   │                 │
│  │  Edge CDN    │    │  Auto-scale  │                 │
│  └──────────────┘    └──────┬───────┘                 │
│         │                    │                         │
│         │                    │                         │
│         ▼                    ▼                         │
│  ┌──────────────────────────────────┐                 │
│  │      Convex Cloud                │                 │
│  │      (Production Deployment)     │                 │
│  │      - Database                  │                 │
│  │      - Real-time subscriptions   │                 │
│  │      - Automatic scaling         │                 │
│  └──────────────────────────────────┘                 │
│                                                         │
│  External Services:                                    │
│  - Stripe (Subscription billing)                       │
│  - DeepL (Translation API)                             │
│  - LINE (OAuth)                                        │
│  - Resend (Email delivery)                             │
└────────────────────────────────────────────────────────┘
```

### Environment Separation
- **Development**: Local Next.js + Go + Convex dev deployment
- **Staging**: Vercel preview + Fly.io staging + Convex staging deployment
- **Production**: Vercel production + Fly.io production + Convex production deployment

## File Structure

```
akiyaowner/
├── convex/                          # Convex Database (TypeScript)
│   ├── schema.ts                    # 10 tables, 39 indexes
│   ├── ownerProfiles.ts             # 13 functions
│   ├── users.ts                     # 13 functions
│   ├── chatAccessRequests.ts        # 9 functions
│   ├── chatRooms.ts                 # 13 functions
│   ├── messages.ts                  # 11 functions
│   ├── moderation.ts                # 8 functions
│   ├── auditLogs.ts                 # 12 functions
│   ├── seed.ts                      # Database seeding
│   └── crons.ts                     # Scheduled tasks
│
├── frontend/                        # Next.js Frontend
│   ├── app/                         # App Router
│   │   ├── layout.tsx               # Root layout + Convex provider
│   │   ├── page.tsx                 # Landing page
│   │   ├── browse/page.tsx          # Browse owner profiles
│   │   ├── owner/profile/create/    # Owner profile creation
│   │   └── chat/[roomId]/page.tsx   # Real-time chat
│   ├── components/
│   │   ├── ui/                      # shadcn/ui components
│   │   └── ConvexClientProvider.tsx # Convex React provider
│   ├── lib/
│   │   ├── convex.ts                # Convex configuration
│   │   └── utils.ts                 # Utility functions
│   ├── package.json                 # Dependencies
│   ├── tsconfig.json                # TypeScript config
│   └── tailwind.config.ts           # Tailwind config
│
├── backend/                         # Go API Server
│   ├── cmd/api/main.go              # Application entry point
│   ├── internal/
│   │   ├── auth/service.go          # LINE OAuth + Email magic link
│   │   ├── stripe/service.go        # Stripe checkout + webhooks
│   │   ├── deepl/service.go         # DeepL translation
│   │   └── middleware/auth.go       # JWT authentication
│   ├── go.mod                       # Go dependencies
│   └── .env.example                 # Environment variables
│
├── ARCHITECTURE.md                  # This file
├── CONVEX_API.md                    # Convex API documentation
├── PROGRESS.md                      # Implementation progress
├── README.md                        # Project overview
└── SETUP.md                         # Setup instructions
```

## Performance Characteristics

### Real-time Updates
- **Convex subscriptions**: ~50ms latency for database changes
- **Message delivery**: Sub-second with Convex real-time
- **Translation**: 1-3 seconds via DeepL API
- **Moderation check**: <100ms (local keyword matching)

### Scalability
- **Convex**: Automatic scaling, no manual configuration
- **Frontend**: Edge CDN, static generation where possible
- **Go Backend**: Horizontal scaling on Fly.io (4+ regions)
- **Stripe**: Handles millions of transactions

### Cost Estimates (Monthly)
- **Convex**: Free tier → $25/month (10k+ users)
- **Vercel**: Free tier → $20/month (hobby)
- **Fly.io**: $0 → $10/month (1 instance)
- **DeepL**: Free tier (500k chars) → $25/month (10M chars)
- **Stripe**: 3.6% + ¥40 per transaction
- **Total**: $0-$80/month for MVP → $200-500/month for production

## Legal Positioning (Critical)

### What This Platform IS:
✅ Communication platform
✅ Paid access to conversation
✅ Real-time translation service
✅ Owner availability signaling
✅ Buyer discovery tool

### What This Platform IS NOT:
❌ Real estate marketplace
❌ Property listing service
❌ Brokerage service
❌ Transaction facilitator
❌ Price negotiation platform

### Compliance Measures:
1. **Schema-level**: No pricing fields
2. **UI-level**: Legal disclaimers on every page
3. **Moderation-level**: Keyword detection (40 terms)
4. **Audit-level**: Comprehensive logging
5. **User agreement**: Terms requiring licensed agent for actual transactions

## Future Enhancements (Post-MVP)

### Phase 3: Advanced Features
- [ ] Photo upload for owner profiles (Convex file storage)
- [ ] Video call integration (WebRTC)
- [ ] Document sharing (contracts, inspection reports)
- [ ] Multi-language support (Korean, Chinese)
- [ ] Mobile apps (React Native + Convex)

### Phase 4: Analytics & Insights
- [ ] Owner dashboard analytics
- [ ] Buyer engagement metrics
- [ ] Geographic heatmaps
- [ ] Conversion tracking
- [ ] A/B testing framework

### Phase 5: Marketplace Features
- [ ] Verified agent directory
- [ ] Legal service integrations
- [ ] Property inspection booking
- [ ] Mortgage calculator tools
- [ ] Regional government resources

## Development Workflow

### Local Development
```bash
# Terminal 1: Convex
cd convex
npm run dev

# Terminal 2: Frontend
cd frontend
npm run dev

# Terminal 3: Backend
cd backend
go run cmd/api/main.go
```

### Testing
```bash
# Convex functions
npx convex dev --once
npx convex run seed:seedAll

# Frontend
cd frontend
npm run build
npm run lint

# Backend
cd backend
go test ./...
go build cmd/api/main.go
```

### Deployment
```bash
# Convex
npx convex deploy --prod

# Frontend (Vercel)
vercel --prod

# Backend (Fly.io)
fly deploy --app akiyaowner-api
```

## Support & Resources

- **Convex Docs**: https://docs.convex.dev
- **Next.js Docs**: https://nextjs.org/docs
- **Stripe Docs**: https://stripe.com/docs
- **DeepL API**: https://www.deepl.com/docs-api
- **LINE Developers**: https://developers.line.biz/en/docs/line-login/

## License

This platform is designed for legal compliance with Japanese Real Estate Transaction Act (宅地建物取引業法). All actual property transactions must involve licensed real estate agents.
