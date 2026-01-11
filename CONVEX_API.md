# Convex API Documentation

## Overview

This document describes all available Convex queries and mutations for the Akiya Owner Chat Platform.

**Base URL**: Configured in `.env.local` as `CONVEX_URL`

---

## Authentication

All queries and mutations require Convex authentication. Users are identified by their Convex identity.

---

## Owner Profiles

### Queries

#### `ownerProfiles:getPublishedProfiles`
Get all published and approved owner profiles (for buyer browse page).

**Args:**
- `prefecture?: string` - Filter by prefecture
- `propertyType?: string` - Filter by property type
- `availabilityStatus?: string` - Filter by availability (open/limited/closed)

**Returns:** Array of owner profile objects

**Example:**
```typescript
const profiles = await convex.query("ownerProfiles:getPublishedProfiles", {
  prefecture: "長野県",
  availabilityStatus: "open"
});
```

#### `ownerProfiles:getProfileById`
Get a single owner profile by ID.

**Args:**
- `profileId: Id<"ownerProfiles">` - Profile ID

**Returns:** Owner profile object or throws error if not found/published

#### `ownerProfiles:getProfileByUserId`
Get owner profile by user ID (for owner to view their own profile).

**Args:**
- `userId: Id<"users">` - User ID

**Returns:** Owner profile object or null

#### `ownerProfiles:getPendingProfiles`
Get all profiles pending admin approval.

**Args:** None

**Returns:** Array of pending profile objects

### Mutations

#### `ownerProfiles:createProfile`
Create a new owner profile (draft state).

**Args:**
- `userId: Id<"users">` - Owner user ID
- `displayName: string` - Display name
- `prefecture: string` - Prefecture (e.g., "長野県")
- `city?: string` - City (optional)
- `propertyType: string` - Property type in English
- `propertyTypeJa: string` - Property type in Japanese
- `photos: string[]` - Array of photo URLs (1-3 photos)
- `introduction: string` - Introduction text (max 200 chars)
- `profilePhotoUrl?: string` - Profile photo URL (optional)

**Returns:** Profile ID

**Example:**
```typescript
const profileId = await convex.mutation("ownerProfiles:createProfile", {
  userId: ownerId,
  displayName: "Nagano Homeowner",
  prefecture: "長野県",
  city: "松本市",
  propertyType: "Traditional house",
  propertyTypeJa: "古民家",
  photos: ["url1", "url2", "url3"],
  introduction: "I inherited this house..."
});
```

#### `ownerProfiles:updateProfile`
Update an existing owner profile.

**Args:** (all optional except profileId)
- `profileId: Id<"ownerProfiles">` - Profile ID
- `displayName?: string`
- `prefecture?: string`
- `city?: string`
- `propertyType?: string`
- `propertyTypeJa?: string`
- `photos?: string[]`
- `introduction?: string`
- `profilePhotoUrl?: string`

**Returns:** Profile ID

#### `ownerProfiles:togglePublished`
Publish or unpublish an owner profile.

**Args:**
- `profileId: Id<"ownerProfiles">` - Profile ID
- `isPublished: boolean` - Publish status

**Returns:** Profile ID

#### `ownerProfiles:updateAvailability`
Update profile availability status.

**Args:**
- `profileId: Id<"ownerProfiles">` - Profile ID
- `availabilityStatus: "open" | "limited" | "closed"`

**Returns:** Profile ID

#### `ownerProfiles:approveProfile` (Admin only)
Approve an owner profile.

**Args:**
- `profileId: Id<"ownerProfiles">` - Profile ID
- `adminUserId: Id<"users">` - Admin user ID

**Returns:** Profile ID

#### `ownerProfiles:rejectProfile` (Admin only)
Reject an owner profile.

**Args:**
- `profileId: Id<"ownerProfiles">` - Profile ID
- `adminUserId: Id<"users">` - Admin user ID
- `reason: string` - Rejection reason

**Returns:** Profile ID

---

## Users

### Queries

#### `users:getUserById`
Get user by ID.

**Args:**
- `userId: Id<"users">` - User ID

**Returns:** User object or null

#### `users:getUserByEmail`
Get user by email (for buyers and admins).

**Args:**
- `email: string` - Email address

**Returns:** User object or null

#### `users:getUserByLineId`
Get user by LINE user ID (for owners).

**Args:**
- `lineUserId: string` - LINE user ID

**Returns:** User object or null

#### `users:getUsersByRole`
Get all users by role (admin only).

**Args:**
- `role: "owner" | "buyer" | "admin"` - User role

**Returns:** Array of user objects

#### `users:getUsersByStatus`
Get all users by status (admin only).

**Args:**
- `status: "pending_verification" | "active" | "suspended" | "banned"` - User status

**Returns:** Array of user objects

### Mutations

#### `users:createOwner`
Create a new owner user (LINE OAuth).

**Args:**
- `lineUserId: string` - LINE user ID
- `displayName: string` - Display name
- `preferredLanguage: "ja" | "en"` - Preferred language
- `avatarUrl?: string` - Avatar URL (optional)
- `phoneNumber?: string` - Phone number (optional)

**Returns:** User ID

#### `users:createBuyer`
Create a new buyer user (Email).

**Args:**
- `email: string` - Email address
- `displayName: string` - Display name
- `preferredLanguage: "ja" | "en"` - Preferred language
- `stripeCustomerId: string` - Stripe customer ID

**Returns:** User ID

#### `users:createAdmin`
Create a new admin user.

**Args:**
- `email: string` - Email address
- `displayName: string` - Display name
- `preferredLanguage: "ja" | "en"` - Preferred language

**Returns:** User ID

#### `users:updateUserStatus`
Update user status.

**Args:**
- `userId: Id<"users">` - User ID
- `status: "pending_verification" | "active" | "suspended" | "banned"` - New status

**Returns:** User ID

#### `users:approveOwner` (Admin only)
Approve an owner user.

**Args:**
- `ownerId: Id<"users">` - Owner user ID
- `adminUserId: Id<"users">` - Admin user ID

**Returns:** Owner user ID

#### `users:updateBuyerSubscription`
Update buyer subscription status (called by Stripe webhook).

**Args:**
- `userId: Id<"users">` - Buyer user ID
- `subscriptionStatus: "active" | "past_due" | "canceled" | "trialing"`
- `stripeSubscriptionId?: string`
- `subscriptionStartedAt?: number`
- `subscriptionEndsAt?: number`

**Returns:** User ID

#### `users:suspendUser` (Admin only)
Suspend a user.

**Args:**
- `userId: Id<"users">` - User ID to suspend
- `adminUserId: Id<"users">` - Admin user ID
- `reason: string` - Suspension reason

**Returns:** User ID

---

## Chat Access Requests

### Queries

#### `chatAccessRequests:getBuyerRequests`
Get all chat requests for a buyer.

**Args:**
- `buyerId: Id<"users">` - Buyer user ID
- `status?: "pending" | "approved" | "declined" | "expired"` - Filter by status

**Returns:** Array of chat request objects

#### `chatAccessRequests:getOwnerRequests`
Get all chat requests for an owner.

**Args:**
- `ownerId: Id<"users">` - Owner user ID
- `status?: "pending" | "approved" | "declined" | "expired"` - Filter by status

**Returns:** Array of chat request objects

#### `chatAccessRequests:getRequestById`
Get a single chat request by ID.

**Args:**
- `requestId: Id<"chatAccessRequests">` - Request ID

**Returns:** Chat request object or null

### Mutations

#### `chatAccessRequests:createRequest`
Create a new chat access request.

**Args:**
- `buyerId: Id<"users">` - Buyer user ID
- `ownerId: Id<"users">` - Owner user ID
- `ownerProfileId: Id<"ownerProfiles">` - Owner profile ID
- `introductionMessage: string` - Buyer's introduction message
- `buyerLanguage: "ja" | "en"` - Buyer's language

**Returns:** Request ID

**Example:**
```typescript
const requestId = await convex.mutation("chatAccessRequests:createRequest", {
  buyerId: currentUserId,
  ownerId: profileOwnerId,
  ownerProfileId: profileId,
  introductionMessage: "Hello, I'm interested in...",
  buyerLanguage: "en"
});
```

#### `chatAccessRequests:approveRequest`
Approve a chat request (owner action).

**Args:**
- `requestId: Id<"chatAccessRequests">` - Request ID
- `ownerId: Id<"users">` - Owner user ID
- `ownerResponse?: string` - Optional response message

**Returns:** Chat room ID

#### `chatAccessRequests:declineRequest`
Decline a chat request (owner action).

**Args:**
- `requestId: Id<"chatAccessRequests">` - Request ID
- `ownerId: Id<"users">` - Owner user ID
- `declineReason?: string` - Optional decline reason

**Returns:** Request ID

#### `chatAccessRequests:cancelRequest`
Cancel a pending request (buyer action).

**Args:**
- `requestId: Id<"chatAccessRequests">` - Request ID
- `buyerId: Id<"users">` - Buyer user ID

**Returns:** Request ID

---

## Chat Rooms

### Queries

#### `chatRooms:getUserChatRooms`
Get all chat rooms for a user (owner or buyer).

**Args:**
- `userId: Id<"users">` - User ID
- `status?: "active" | "archived_by_owner" | "archived_by_buyer" | "archived_by_both" | "closed_by_admin"`

**Returns:** Array of enriched chat room objects (with participant info, last message, unread count)

#### `chatRooms:getChatRoomById`
Get a single chat room by ID.

**Args:**
- `roomId: Id<"chatRooms">` - Room ID

**Returns:** Enriched chat room object (with owner, buyer, profile info)

#### `chatRooms:validateAccess`
Check if user has access to a chat room.

**Args:**
- `roomId: Id<"chatRooms">` - Room ID
- `userId: Id<"users">` - User ID

**Returns:** `{ canAccess: boolean, reason?: string }`

### Mutations

#### `chatRooms:archiveRoom`
Archive a chat room (user action).

**Args:**
- `roomId: Id<"chatRooms">` - Room ID
- `userId: Id<"users">` - User ID

**Returns:** Room ID

#### `chatRooms:unarchiveRoom`
Unarchive a chat room (user action).

**Args:**
- `roomId: Id<"chatRooms">` - Room ID
- `userId: Id<"users">` - User ID

**Returns:** Room ID

#### `chatRooms:toggleLock` (Admin only)
Lock or unlock a chat room.

**Args:**
- `roomId: Id<"chatRooms">` - Room ID
- `adminUserId: Id<"users">` - Admin user ID
- `lock: boolean` - Lock status
- `reason?: string` - Lock reason

**Returns:** Room ID

#### `chatRooms:closeRoom` (Admin only)
Permanently close a chat room.

**Args:**
- `roomId: Id<"chatRooms">` - Room ID
- `adminUserId: Id<"users">` - Admin user ID
- `reason: string` - Close reason

**Returns:** Room ID

---

## Messages

### Queries

#### `messages:getMessages`
Get messages for a chat room (with pagination).

**Args:**
- `roomId: Id<"chatRooms">` - Chat room ID
- `paginationOpts: PaginationOptions` - Pagination options

**Returns:** Paginated message results

**Example:**
```typescript
const result = await convex.query("messages:getMessages", {
  roomId: chatRoomId,
  paginationOpts: { numItems: 50, cursor: null }
});
```

#### `messages:getUnreadCount`
Get total unread message count for a user.

**Args:**
- `userId: Id<"users">` - User ID

**Returns:** Number of unread messages

### Mutations

#### `messages:sendMessage`
Send a message in a chat room.

**Args:**
- `roomId: Id<"chatRooms">` - Chat room ID
- `senderId: Id<"users">` - Sender user ID
- `text: string` - Message text (max 2000 chars)
- `language: "ja" | "en"` - Message language

**Returns:** Message ID

**Example:**
```typescript
const messageId = await convex.mutation("messages:sendMessage", {
  roomId: chatRoomId,
  senderId: currentUserId,
  text: "Hello!",
  language: "en"
});
```

#### `messages:markAsRead`
Mark all unread messages in a room as read.

**Args:**
- `roomId: Id<"chatRooms">` - Chat room ID
- `userId: Id<"users">` - User ID

**Returns:** Number of messages marked as read

#### `messages:editMessage`
Edit a message (within 5 minutes).

**Args:**
- `messageId: Id<"messages">` - Message ID
- `userId: Id<"users">` - User ID
- `newText: string` - New message text

**Returns:** Message ID

#### `messages:deleteMessage`
Delete a message (soft delete).

**Args:**
- `messageId: Id<"messages">` - Message ID
- `userId: Id<"users">` - User ID

**Returns:** Message ID

---

## Moderation

### Queries

#### `moderation:getModerationFlags` (Admin only)
Get all moderation flags.

**Args:**
- `reviewStatus?: "pending" | "reviewed_safe" | "reviewed_warning_issued" | "reviewed_user_suspended"`
- `severity?: "low" | "medium" | "high"`

**Returns:** Array of enriched moderation flag objects

#### `moderation:getUserFlags` (Admin only)
Get moderation flags for a specific user.

**Args:**
- `userId: Id<"users">` - User ID

**Returns:** Array of moderation flags

#### `moderation:getRoomFlags` (Admin only)
Get moderation flags for a specific chat room.

**Args:**
- `roomId: Id<"chatRooms">` - Chat room ID

**Returns:** Array of moderation flags

#### `moderation:getKeywords`
Get all active moderation keywords.

**Args:**
- `language?: "ja" | "en"` - Filter by language
- `category?: string` - Filter by category

**Returns:** Array of keyword objects

#### `moderation:checkMessage`
Check message for prohibited keywords (called by frontend before sending).

**Args:**
- `text: string` - Message text
- `language: "ja" | "en"` - Message language

**Returns:**
```typescript
{
  detected: boolean,
  keywords: Array<{ keyword: string, category: string, severity: string }>,
  severity: "low" | "medium" | "high",
  warningMessage?: string
}
```

**Example:**
```typescript
const check = await convex.query("moderation:checkMessage", {
  text: "What is the price?",
  language: "en"
});

if (check.detected) {
  // Show warning to user
  alert(check.warningMessage);
} else {
  // Safe to send
  await sendMessage(...);
}
```

### Mutations

#### `moderation:addKeyword` (Admin only)
Add a new moderation keyword.

**Args:**
- `keyword: string` - Keyword text
- `language: "ja" | "en"` - Language
- `category: "price_negotiation" | "broker_reference" | "off_platform" | "personal_info" | "prohibited_content"`
- `severity: "low" | "medium" | "high"` - Severity level
- `matchType: "exact" | "contains" | "regex"` - Match type
- `pattern?: string` - Regex pattern (if matchType is "regex")
- `notes?: string` - Admin notes
- `adminUserId: Id<"users">` - Admin user ID

**Returns:** Keyword ID

#### `moderation:deactivateKeyword` (Admin only)
Deactivate a keyword.

**Args:**
- `keywordId: Id<"moderationKeywords">` - Keyword ID
- `adminUserId: Id<"users">` - Admin user ID

**Returns:** Keyword ID

#### `moderation:reviewFlag` (Admin only)
Review a moderation flag.

**Args:**
- `flagId: Id<"moderationFlags">` - Flag ID
- `adminUserId: Id<"users">` - Admin user ID
- `reviewStatus: "reviewed_safe" | "reviewed_warning_issued" | "reviewed_user_suspended"`
- `actionTaken: "none" | "warning_sent" | "message_deleted" | "chat_locked" | "user_suspended"`
- `reviewNotes?: string` - Admin notes

**Returns:** Flag ID

---

## Audit Logs

### Queries

#### `auditLogs:getLogs` (Admin only)
Get audit logs with filtering.

**Args:**
- `category?: "user_auth" | "payment" | "chat_access" | "moderation" | "admin_action" | "profile_management"`
- `actorId?: Id<"users">` - Filter by actor
- `action?: string` - Filter by action
- `startTime?: number` - Filter by start timestamp
- `endTime?: number` - Filter by end timestamp
- `limit?: number` - Limit results

**Returns:** Array of audit log objects

#### `auditLogs:getUserLogs`
Get logs for a specific user (their own actions).

**Args:**
- `userId: Id<"users">` - User ID
- `limit?: number` - Limit results (default 100)

**Returns:** Array of audit log objects

#### `auditLogs:getLogsByAction` (Admin only)
Get logs by action type.

**Args:**
- `action: string` - Action name
- `limit?: number` - Limit results

**Returns:** Array of audit log objects

#### `auditLogs:getLogsByCategory` (Admin only)
Get logs by compliance category.

**Args:**
- `category: "user_auth" | "payment" | "chat_access" | "moderation" | "admin_action" | "profile_management"`
- `limit?: number` - Limit results

**Returns:** Array of audit log objects

### Mutations

#### `auditLogs:createLog`
Create an audit log entry.

**Args:**
- `actorId?: Id<"users">` - Actor user ID (null for system actions)
- `actorRole?: string` - Actor role
- `action: string` - Action name
- `complianceCategory: "user_auth" | "payment" | "chat_access" | "moderation" | "admin_action" | "profile_management"`
- `targetUserId?: Id<"users">` - Target user ID
- `targetChatRoomId?: Id<"chatRooms">` - Target chat room ID
- `targetMessageId?: Id<"messages">` - Target message ID
- `targetProfileId?: Id<"ownerProfiles">` - Target profile ID
- `metadata?: any` - Additional metadata (JSON)
- `ipAddress?: string` - IP address
- `userAgent?: string` - User agent

**Returns:** Log ID

---

## Seed Data

### Test Users Created by Seed Script

1. **Admin User**
   - Email: `admin@akiyaowner.com`
   - Role: `admin`

2. **Test Owner**
   - LINE User ID: `test_line_owner_123`
   - Display Name: `山田太郎 (Test Owner)`
   - Has approved owner profile

3. **Test Buyer**
   - Email: `buyer@test.com`
   - Display Name: `John Smith (Test Buyer)`
   - Has active subscription

### Moderation Keywords Seeded

- **40 keywords total** (English + Japanese)
- Categories: price_negotiation, broker_reference, off_platform, personal_info
- All keywords are active and ready for moderation

---

## Error Handling

All mutations and queries may throw errors with descriptive messages:

```typescript
try {
  const result = await convex.mutation("...", args);
} catch (error) {
  console.error("Error:", error.message);
  // Handle error (show to user, retry, etc.)
}
```

Common error messages:
- `"User not found"`
- `"Unauthorized"`
- `"Active subscription required"`
- `"Profile not available"`
- `"Message too long (max 2000 characters)"`
- `"Can only edit within 5 minutes of sending"`

---

## Real-Time Subscriptions

All queries support real-time subscriptions. When data changes, subscribed components re-render automatically:

```typescript
// React component example
const profiles = useQuery(api.ownerProfiles.getPublishedProfiles, {});

// profiles will automatically update when data changes
```

---

## Next Steps

- **Go Backend**: Integrate with Convex using the Convex HTTP API
- **Next.js Frontend**: Use `@convex-dev/react` for real-time queries
- **Translation Service**: Implement DeepL integration for message translation
- **File Storage**: Set up Convex file storage or S3 for profile photos
