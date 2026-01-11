# Akiya Owner Platform - Go Backend

REST API backend for authentication, payments, and translation services.

## Architecture

This Go backend handles:
- **LINE OAuth** - Owner authentication via LINE Login
- **Email Magic Link** - Buyer authentication via email
- **JWT Token** - Session management with httpOnly cookies
- **Stripe Integration** - Subscription checkout and webhook handling
- **DeepL Translation** - Real-time message translation (Japanese ↔ English)

The backend integrates with Convex database for all data operations.

## Tech Stack

- **Go 1.21+**
- **Chi Router** - HTTP routing and middleware
- **Stripe Go SDK** - Payment processing
- **DeepL API** - Translation service
- **JWT** - Authentication tokens
- **Convex** - Database integration (via HTTP API)

## Project Structure

```
backend/
├── cmd/
│   └── api/
│       └── main.go                  # Application entry point
├── internal/
│   ├── auth/
│   │   └── service.go               # LINE OAuth & Email magic link
│   ├── stripe/
│   │   └── service.go               # Stripe checkout & webhooks
│   ├── deepl/
│   │   └── service.go               # DeepL translation API
│   ├── middleware/
│   │   └── auth.go                  # JWT authentication middleware
│   └── models/
│       └── user.go                  # User models
├── pkg/
│   └── convex/
│       └── client.go                # Convex HTTP client
├── go.mod
├── go.sum
├── .env.example
└── README.md
```

## Setup

### 1. Install Dependencies

```bash
cd backend
go mod download
```

### 2. Configure Environment

```bash
cp .env.example .env
# Edit .env with your credentials
```

### 3. Required API Keys

- **LINE Developers**: https://developers.line.biz/console/
  - Create a LINE Login channel
  - Get Channel ID and Channel Secret

- **Stripe**: https://dashboard.stripe.com/
  - Get Secret Key (test mode)
  - Set up webhook endpoint
  - Create subscription product and get Price ID

- **DeepL**: https://www.deepl.com/pro-api
  - Get API key (free tier available)

### 4. Run Server

```bash
# Development
go run cmd/api/main.go

# Build
go build -o bin/api cmd/api/main.go

# Run binary
./bin/api
```

Server starts on port 8080 (configurable via PORT env var).

## API Endpoints

### Authentication

#### LINE OAuth (Owners)
```
GET  /auth/line           - Initiate LINE OAuth flow
GET  /auth/line/callback  - LINE OAuth callback
```

#### Email Magic Link (Buyers)
```
POST /auth/email/send     - Send magic link to email
POST /auth/email/verify   - Verify magic link token
```

#### Token Management
```
POST /auth/refresh        - Refresh JWT token
GET  /api/me              - Get current user (protected)
```

### Subscription (Buyers Only)

```
POST /api/subscription/create-checkout  - Create Stripe checkout session
POST /api/subscription/create-portal    - Create billing portal session
GET  /api/subscription/status           - Get subscription status
```

### Translation (Authenticated)

```
POST /api/translate       - Translate text (Japanese ↔ English)
```

### Webhooks

```
POST /webhooks/stripe     - Stripe webhook endpoint
```

## Implementation Status

### ✅ Completed
- [x] Project structure
- [x] Chi router setup with CORS
- [x] JWT authentication scaffolding
- [x] LINE OAuth scaffolding
- [x] Email magic link scaffolding
- [x] Stripe checkout session creation
- [x] Stripe webhook handling
- [x] DeepL translation service
- [x] Auth middleware
- [x] Role-based access control

### 🚧 TODO
- [ ] Complete LINE OAuth token exchange
- [ ] Complete LINE profile fetch
- [ ] Email sending integration (Resend/SES)
- [ ] Convex HTTP client integration
- [ ] Update Convex users via mutations
- [ ] Subscription status sync with Convex
- [ ] Message translation worker
- [ ] Error handling improvements
- [ ] Rate limiting
- [ ] Request logging
- [ ] Unit tests
- [ ] Integration tests

## Convex Integration

The backend calls Convex mutations via HTTP API to:

1. **Create/Update Users** (`users.createOwner`, `users.createBuyer`)
2. **Update Subscriptions** (`users.updateBuyerSubscription`)
3. **Translate Messages** (`messages.updateTranslation`)
4. **Log Events** (`auditLogs.createLog`)

Example Convex HTTP call:
```go
POST https://your-deployment.convex.cloud/api/mutation/users/createBuyer
Authorization: Convex <DEPLOY_KEY>
Content-Type: application/json

{
  "email": "buyer@example.com",
  "stripeCustomerId": "cus_xxxxx",
  "language": "en"
}
```

## Security

### Authentication Flow

**Owners (LINE OAuth)**:
1. User clicks "Register as Owner" → Redirect to LINE
2. User approves → LINE redirects to `/auth/line/callback`
3. Backend exchanges code for access token
4. Backend fetches LINE profile
5. Backend calls `users.createOwner` Convex mutation
6. Backend generates JWT token
7. Backend sets httpOnly cookie
8. Redirect to frontend dashboard

**Buyers (Email Magic Link)**:
1. User enters email → Backend generates token
2. Backend sends email with magic link
3. User clicks link → Frontend calls `/auth/email/verify`
4. Backend validates token
5. Backend calls `users.createBuyer` Convex mutation
6. Backend generates JWT token
7. Backend sets httpOnly cookie
8. Redirect to frontend

### JWT Claims

```json
{
  "user_id": "k97bsand9ernqjevvnfqcfsp557z1190",
  "role": "buyer",
  "exp": 1234567890,
  "iat": 1234560000
}
```

### Stripe Webhooks

Webhook signature verification is required for all events:
- `checkout.session.completed` - After successful checkout
- `customer.subscription.created` - New subscription
- `customer.subscription.updated` - Status change (payment failure, cancellation)
- `customer.subscription.deleted` - Subscription ended

## Translation Service

DeepL API is used for all translations with automatic language detection:

```json
// Request
{
  "text": "こんにちは、家について質問があります",
  "source_lang": "JA",
  "target_lang": "EN"
}

// Response
{
  "text": "Hello, I have a question about the house",
  "detected_lang": "JA"
}
```

### Background Translation Worker (TODO)

A background worker should:
1. Poll Convex for messages with `translationStatus: "pending"`
2. Call DeepL API to translate
3. Call `messages.updateTranslation` mutation
4. Repeat for all pending translations

## Deployment

### Environment Variables (Production)

```bash
ENVIRONMENT=production
PORT=8080
CONVEX_URL=https://your-production-deployment.convex.cloud
CONVEX_DEPLOY_KEY=<production_deploy_key>
LINE_CHANNEL_ID=<production_channel_id>
LINE_CHANNEL_SECRET=<production_channel_secret>
LINE_CALLBACK_URL=https://api.akiyaowner.com/auth/line/callback
STRIPE_SECRET_KEY=sk_live_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
STRIPE_PRICE_ID=price_xxxxx
DEEPL_API_KEY=<production_api_key>
JWT_SECRET=<strong_random_secret>
JWT_EXPIRY_HOURS=168
FRONTEND_URL=https://akiyaowner.com
```

### Docker (TODO)

```dockerfile
FROM golang:1.21-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN go build -o bin/api cmd/api/main.go

FROM alpine:latest
RUN apk --no-cache add ca-certificates
WORKDIR /root/
COPY --from=builder /app/bin/api .
EXPOSE 8080
CMD ["./api"]
```

## Legal Compliance

The backend enforces legal compliance through:
- No pricing data in any API responses
- Audit logging of all sensitive operations
- Stripe subscription validation before chat access
- Moderation enforcement via DeepL context analysis (future)

## Support

For issues or questions:
- Backend issues: Review error logs
- Convex integration: Check `CONVEX_API.md` in root directory
- Stripe webhooks: Use Stripe CLI for local testing: `stripe listen --forward-to localhost:8080/webhooks/stripe`
