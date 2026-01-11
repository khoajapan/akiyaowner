# Akiya Owner Chat Platform

> A legally-compliant communication platform connecting Japanese akiya (vacant house) owners with foreign buyers through monitored, translated conversations.

**本サービスは不動産の売買・仲介・交渉を行いません**
(This service does not facilitate real estate sales, brokerage, or negotiation)

## 🎯 Product Purpose

This platform **SELLS PAID ACCESS TO COMMUNICATION**, not houses.

- ✅ Owner profiles (availability signals)
- ✅ Monitored chat with real-time translation
- ✅ Subscription-based buyer access
- ❌ NO property listings
- ❌ NO price negotiation
- ❌ NO transaction facilitation

## 🏗️ Tech Stack

- **Backend**: Golang (API Gateway, Auth, Payment, Moderation)
- **Real-time Database**: Convex.dev (Chat, Presence, Permissions)
- **Frontend**: Next.js 14+ (App Router) + TypeScript + Tailwind + shadcn/ui
- **Payment**: Stripe (monthly subscriptions)
- **Translation**: DeepL API (real-time Japanese ↔ English)
- **Owner Auth**: LINE OAuth
- **Buyer Auth**: Email magic link

## 📦 Project Structure

```
akiyaowner/
├── convex/                    # Real-time database (Convex)
│   ├── schema.ts             # ✅ Database schema (10 tables)
│   └── _generated/           # Auto-generated types
├── backend/                   # Go API server (TBD)
├── frontend/                  # Next.js app (TBD)
├── package.json              # ✅ Node dependencies
├── tsconfig.json             # ✅ TypeScript config
├── SETUP.md                  # ✅ Setup instructions
└── README.md                 # ✅ This file
```

## 🚀 Quick Start

### Step 1: Install Dependencies

```bash
npm install
```

### Step 2: Authenticate with Convex

```bash
npx convex dev
```

This will:
1. Open browser for Convex login
2. Create a new project
3. Generate type definitions
4. Start dev server

**See [SETUP.md](./SETUP.md) for detailed instructions.**

## 📊 Database Schema

### Core Tables
- `users` - User accounts (owner/buyer/admin)
- `ownerProfiles` - Owner profiles (NOT property listings)
- `chatAccessRequests` - Buyer-to-owner chat requests
- `chatRooms` - 1:1 conversations
- `messages` - Chat messages with translation

### Moderation & Compliance
- `moderationFlags` - Flagged content
- `moderationKeywords` - Prohibited terms dictionary
- `auditLogs` - Compliance tracking

### Payment
- `subscriptionEvents` - Stripe webhook sync
- `adminNotifications` - Admin alerts

**See [convex/schema.ts](./convex/schema.ts) for full schema details.**

## ⚖️ Legal Compliance

### Owner Profile (Allowed)
- Display name, prefecture/city
- Property type (e.g., "Traditional house")
- 1-3 photos
- Brief introduction (200 chars)
- Availability status

### Property Listing (Forbidden)
- ❌ Asking prices
- ❌ Exact addresses or map pins
- ❌ Detailed specs (sqm, room count, lot size)
- ❌ "For sale" language
- ❌ Condition reports

## 🔐 Security Features

- **Keyword Detection**: Blocks price negotiation, brokerage references
- **Admin Moderation**: Review flagged conversations
- **Audit Logs**: All actions logged for compliance
- **Translation**: DeepL API for Japanese ↔ English

## 📈 MVP Features

### Phase 1 (Weeks 1-2)
- [x] Convex schema
- [ ] LINE OAuth (owners)
- [ ] Email magic link (buyers)
- [ ] Stripe subscription

### Phase 2 (Weeks 3-4)
- [ ] Owner profile creation
- [ ] Buyer browse page
- [ ] Chat request workflow
- [ ] Real-time messaging

### Phase 3 (Weeks 5-6)
- [ ] Translation integration
- [ ] Keyword moderation
- [ ] Admin panel

### Phase 4 (Weeks 7-8)
- [ ] Testing & compliance review
- [ ] Deployment

## 🛠️ Development Commands

```bash
# Install dependencies
npm install

# Start Convex dev server
npx convex dev

# Run TypeScript compiler
npm run build

# (TBD) Start Next.js frontend
cd frontend && npm run dev

# (TBD) Start Go backend
cd backend && go run cmd/api/main.go
```

## 📝 License

Proprietary - All rights reserved

## 🤝 Contributing

This is a private project. Contributions by invitation only.

---

**Status**: 🟡 Setup Phase - Convex schema ready, awaiting authentication
