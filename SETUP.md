# Akiya Owner Platform - Setup Instructions

## Phase 1: Convex Setup (Required First)

### Step 1: Install Dependencies

```bash
npm install
```

This will install:
- `convex` - Convex SDK for real-time database
- TypeScript and type definitions

### Step 2: Initialize Convex Project

```bash
npx convex dev
```

This command will:
1. **Open your browser** to login to Convex
2. Prompt you to create a new project or select existing
3. Generate `convex/_generated/` directory with TypeScript types
4. Create `.env.local` with your Convex URL
5. Start the Convex dev server (watches for schema changes)

**Important**: You must complete the browser login step for MCP tools to work.

### Step 3: Verify Convex MCP Connection

After `npx convex dev` completes authentication, you can verify the MCP connection works:

```bash
# This should now return your deployment status (not an auth error)
# The Claude Code MCP tool can check this automatically
```

Expected output:
- Deployment URL
- Project name
- Development/production deployment info

### Step 4: Push Schema to Convex

The schema is already defined in `convex/schema.ts`. Once `npx convex dev` is running, it will automatically:
- Validate the schema
- Push it to your Convex deployment
- Generate TypeScript types in `convex/_generated/`

## Database Schema Overview

The schema includes 10 tables:

### Core Tables
1. **users** - User accounts (owner/buyer/admin roles)
2. **ownerProfiles** - Owner profiles for discovery (NOT property listings)
3. **chatAccessRequests** - Buyer requests to chat with owners
4. **chatRooms** - 1:1 conversations between owner and buyer
5. **messages** - Chat messages with translation and moderation

### Moderation & Compliance
6. **moderationFlags** - Flagged messages for admin review
7. **moderationKeywords** - Dictionary of prohibited terms
8. **auditLogs** - Compliance tracking for all key actions

### Payment & Notifications
9. **subscriptionEvents** - Stripe webhook events
10. **adminNotifications** - Admin dashboard alerts

## Legal Compliance Notes

**Critical**: This platform does NOT function as a real estate marketplace.

### What owner profiles CAN include:
- ✅ Prefecture/City (no exact address)
- ✅ Property type ("Traditional house", "Farm")
- ✅ 1-3 photos
- ✅ Brief introduction (200 chars max)
- ✅ Availability status

### What is FORBIDDEN:
- ❌ Asking prices
- ❌ Exact addresses
- ❌ Detailed specs (sqm, room count)
- ❌ "For sale" language

See `schema.ts` comments for detailed field descriptions.

## Next Steps

After Convex is set up:
1. **Frontend Setup** - Create Next.js app (separate directory or monorepo)
2. **Backend Setup** - Create Go API server
3. **Integration** - Connect all three layers

## Troubleshooting

### "Not Authorized" error
- Run `npx convex dev` to authenticate
- Make sure you completed the browser login flow

### Schema validation errors
- Check `convex/schema.ts` for TypeScript errors
- Run `npx convex dev` to see detailed error messages

### TypeScript errors in generated files
- Delete `convex/_generated/` and restart `npx convex dev`
- Ensure `tsconfig.json` includes `convex/**/*`

## Project Structure (Current)

```
akiyaowner/
├── convex/
│   ├── schema.ts              # ✅ Complete database schema
│   └── _generated/            # Auto-generated (after npx convex dev)
├── package.json               # ✅ Dependencies defined
├── tsconfig.json              # ✅ TypeScript configuration
├── .gitignore                 # ✅ Git ignore rules
├── SETUP.md                   # ✅ This file
└── .env.local                 # Auto-created by npx convex dev
```

## Next Files to Create

After Convex auth is complete:
- `convex/ownerProfiles.ts` - Queries/mutations for owner profiles
- `convex/chatRooms.ts` - Chat room management
- `convex/messages.ts` - Message send/receive
- `convex/moderation.ts` - Keyword detection
- `convex/translation.ts` - DeepL integration

---

**Ready to proceed?** Run `npm install && npx convex dev` now!
