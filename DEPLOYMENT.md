# Deployment Guide - Akiya Owner Platform

## Quick Start Deployment

### Prerequisites
- Node.js 18+ and npm
- Go 1.21+
- Convex account (https://convex.dev)
- Stripe account (https://stripe.com)
- DeepL API key (https://www.deepl.com/pro-api)
- LINE Developers account (https://developers.line.biz)

## Step 1: Deploy Convex Database

```bash
# Install Convex CLI
npm install -g convex

# Navigate to project root
cd /path/to/akiyaowner

# Login to Convex
npx convex dev

# This will:
# 1. Open browser for authentication
# 2. Create a new project
# 3. Deploy schema and functions
# 4. Generate _generated/ types
```

### Seed Database
```bash
# Run seed script to create initial data
npx convex run seed:seedAll

# Expected output:
# ✅ Admin user: k976pth8gbbyzs6rnc61nsrn317z03c0
# ✅ Test owner: k973g55c1eqwrvjthsas8e6w9h7z0h28
# ✅ Test buyer: k97bsand9ernqjevvnfqcfsp557z1190
# ✅ Test profile: k17fr6sd9w9agygp6mjfqjn97d7z0151
# ✅ 40 moderation keywords
```

### Note Your Convex URL
After deployment, note the Convex URL from the terminal:
```
Deployment URL: https://your-deployment.convex.cloud
```

## Step 2: Set Up LINE OAuth

### Create LINE Login Channel
1. Go to https://developers.line.biz/console/
2. Create new provider (or use existing)
3. Create new channel → LINE Login
4. Note **Channel ID** and **Channel Secret**
5. Set callback URL: `http://localhost:8080/auth/line/callback` (dev) or `https://your-domain.com/auth/line/callback` (prod)

## Step 3: Set Up Stripe

### Create Subscription Product
1. Go to https://dashboard.stripe.com/test/products
2. Create new product: "Akiya Owner Buyer Subscription"
3. Set price: ¥9,800/month recurring
4. Note the **Price ID** (starts with `price_`)
5. Get your **Secret Key** from API keys page
6. Set up webhook endpoint:
   - URL: `http://localhost:8080/webhooks/stripe` (dev)
   - Events: `checkout.session.completed`, `customer.subscription.*`
   - Note **Webhook Secret** (starts with `whsec_`)

## Step 4: Deploy Go Backend

### Local Development

```bash
cd backend

# Create .env file
cp .env.example .env

# Edit .env with your credentials
nano .env
```

**.env configuration:**
```env
PORT=8080
ENVIRONMENT=development

CONVEX_URL=https://your-deployment.convex.cloud
CONVEX_DEPLOY_KEY=your_convex_deploy_key

LINE_CHANNEL_ID=1234567890
LINE_CHANNEL_SECRET=abc123def456
LINE_CALLBACK_URL=http://localhost:8080/auth/line/callback

STRIPE_SECRET_KEY=sk_test_xxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
STRIPE_PRICE_ID=price_xxxxx

DEEPL_API_KEY=your_deepl_api_key

JWT_SECRET=your_super_secret_jwt_key_min_32_characters
JWT_EXPIRY_HOURS=168

FRONTEND_URL=http://localhost:3000
```

### Run Backend
```bash
# Install dependencies
go mod download

# Run server
go run cmd/api/main.go

# Expected output:
# 🚀 Server starting on port 8080
# 🌍 Frontend URL: http://localhost:3000
# 📦 Environment: development
```

### Production Deployment (Fly.io)

```bash
# Install Fly CLI
curl -L https://fly.io/install.sh | sh

# Login
fly auth login

# Create app
fly launch --name akiyaowner-api --region nrt

# Set secrets
fly secrets set \
  CONVEX_URL="https://your-prod-deployment.convex.cloud" \
  CONVEX_DEPLOY_KEY="your_prod_key" \
  LINE_CHANNEL_ID="your_prod_id" \
  LINE_CHANNEL_SECRET="your_prod_secret" \
  LINE_CALLBACK_URL="https://api.akiyaowner.com/auth/line/callback" \
  STRIPE_SECRET_KEY="sk_live_xxxxx" \
  STRIPE_WEBHOOK_SECRET="whsec_xxxxx" \
  STRIPE_PRICE_ID="price_xxxxx" \
  DEEPL_API_KEY="your_key" \
  JWT_SECRET="your_production_secret" \
  FRONTEND_URL="https://akiyaowner.com"

# Deploy
fly deploy
```

## Step 5: Deploy Next.js Frontend

### Local Development

```bash
cd frontend

# Install dependencies
npm install

# Create .env.local
cp .env.local.example .env.local

# Edit .env.local
nano .env.local
```

**.env.local configuration:**
```env
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
NEXT_PUBLIC_API_URL=http://localhost:8080
NEXT_PUBLIC_LINE_CLIENT_ID=1234567890
```

### Run Frontend
```bash
npm run dev

# Open browser: http://localhost:3000
```

### Production Deployment (Vercel)

```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Deploy
cd frontend
vercel --prod

# Set environment variables in Vercel dashboard:
# - NEXT_PUBLIC_CONVEX_URL
# - NEXT_PUBLIC_API_URL
# - NEXT_PUBLIC_LINE_CLIENT_ID
```

## Step 6: Configure Stripe Webhooks (Production)

1. Go to https://dashboard.stripe.com/webhooks
2. Add endpoint: `https://api.akiyaowner.com/webhooks/stripe`
3. Select events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
4. Update `STRIPE_WEBHOOK_SECRET` in Fly.io secrets

## Step 7: Test Deployment

### Test Convex
```bash
# Query published profiles
npx convex run ownerProfiles:getPublishedProfiles

# Should return test profile from seed
```

### Test Backend
```bash
# Health check
curl http://localhost:8080/health
# Expected: OK

# Test translation endpoint (requires auth)
curl -X POST http://localhost:8080/api/translate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{"text":"こんにちは","source_lang":"JA","target_lang":"EN"}'
```

### Test Frontend
1. Open http://localhost:3000
2. Click "Browse Owner Profiles"
3. Should see test profile from seed data
4. Navigate to http://localhost:3000/owner/profile/create
5. Form should render correctly

### Test Stripe Webhooks (Local)
```bash
# Install Stripe CLI
brew install stripe/stripe-cli/stripe

# Login
stripe login

# Forward webhooks to local backend
stripe listen --forward-to localhost:8080/webhooks/stripe

# Test webhook
stripe trigger checkout.session.completed
```

## Environment-Specific Configuration

### Development
- Convex: Dev deployment
- Backend: Local Go server (port 8080)
- Frontend: Local Next.js (port 3000)
- Stripe: Test mode keys
- LINE: Test channel

### Staging
- Convex: Staging deployment
- Backend: Fly.io staging app
- Frontend: Vercel preview deployment
- Stripe: Test mode keys
- LINE: Test channel

### Production
- Convex: Production deployment
- Backend: Fly.io production app (multi-region)
- Frontend: Vercel production (edge CDN)
- Stripe: Live mode keys
- LINE: Production channel

## Monitoring & Debugging

### Convex Logs
```bash
# View real-time function logs
npx convex logs --watch

# View specific function
npx convex logs --function ownerProfiles:getPublishedProfiles
```

### Backend Logs
```bash
# Local
# Logs appear in terminal

# Fly.io production
fly logs
fly logs --region nrt
```

### Frontend Logs
- Vercel Dashboard → Deployments → View Function Logs
- Browser DevTools → Console

## Rollback Procedures

### Convex
```bash
# Deploy previous version
npx convex deploy --version <previous-version>
```

### Backend (Fly.io)
```bash
# List releases
fly releases

# Rollback to previous release
fly releases rollback <release-number>
```

### Frontend (Vercel)
- Vercel Dashboard → Deployments → Promote to Production

## Security Checklist

### Before Production:
- [ ] Change JWT_SECRET to strong random value (min 32 chars)
- [ ] Use Stripe live keys, not test keys
- [ ] Use LINE production channel, not dev channel
- [ ] Set ENVIRONMENT=production
- [ ] Enable Stripe webhook signature verification
- [ ] Configure CORS for production domains only
- [ ] Set secure httpOnly cookies (SameSite=Strict)
- [ ] Enable rate limiting on auth endpoints
- [ ] Set up SSL certificates (automatic with Vercel/Fly.io)
- [ ] Review audit log retention policy

## Cost Breakdown (Monthly Estimates)

### Free Tier (MVP)
- Convex: $0 (Free tier: 1GB storage, 1M function calls)
- Vercel: $0 (Hobby: 100GB bandwidth)
- Fly.io: $0 (Free tier: 1 instance)
- Stripe: Transaction fees only (3.6% + ¥40)
- DeepL: $0 (Free tier: 500k characters/month)
- **Total: $0** (excluding transaction fees)

### Production (1000 users, 10k messages/day)
- Convex: $25 (Pro: 10GB storage, 10M function calls)
- Vercel: $20 (Pro: 1TB bandwidth)
- Fly.io: $10 (1 instance, 256MB RAM)
- DeepL: $25 (10M characters/month)
- Stripe: ~¥300,000 in transactions → ~¥11,000 in fees
- **Total: ~$80/month + Stripe fees**

### Scale (10k users, 100k messages/day)
- Convex: $100 (Scale: 50GB storage, 100M function calls)
- Vercel: $20 (Pro: sufficient)
- Fly.io: $50 (Multiple regions, auto-scaling)
- DeepL: $100 (100M characters/month)
- Stripe: ~¥3,000,000 in transactions → ~¥110,000 in fees
- **Total: ~$270/month + Stripe fees**

## Troubleshooting

### Convex connection issues
```bash
# Check deployment status
npx convex deployment status

# Re-authenticate
npx convex dev --once
```

### Backend auth failures
- Check JWT_SECRET matches between generations and validations
- Verify token hasn't expired (168 hours default)
- Check Authorization header format: "Bearer <token>"

### Stripe webhook failures
- Verify webhook signature secret is correct
- Check endpoint URL is publicly accessible
- Use `stripe listen` for local testing
- Check Stripe dashboard → Webhooks → Event logs

### Translation errors
- Verify DeepL API key is valid
- Check character limit (Free: 500k/month)
- Ensure source/target language codes are valid ("JA", "EN")

## Support & Resources

- **Convex Discord**: https://discord.gg/convex
- **Stripe Support**: https://support.stripe.com
- **Fly.io Community**: https://community.fly.io
- **LINE Developers**: https://developers.line.biz/en/support/

## Post-Deployment Tasks

1. **Monitor Error Rates**: Set up alerts for 5xx errors
2. **Track Usage**: Monitor Convex/Stripe dashboards daily
3. **Review Logs**: Check moderation flags weekly
4. **Update Keywords**: Add new prohibited terms as needed
5. **User Feedback**: Set up feedback form for beta users
6. **Legal Review**: Ensure disclaimers are visible on all pages
7. **Performance Testing**: Load test with 100+ concurrent users
8. **Backup Strategy**: Export Convex data weekly (via `convex export`)

## Next Steps

After successful deployment:
1. Complete LINE OAuth implementation (token exchange)
2. Integrate email service (Resend or SES)
3. Implement photo upload for owner profiles
4. Create admin dashboard for moderation
5. Add user analytics tracking
6. Implement automated tests (E2E with Playwright)
7. Set up CI/CD pipeline (GitHub Actions)
8. Create mobile apps (React Native + Convex)
