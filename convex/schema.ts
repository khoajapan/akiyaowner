import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Akiya Owner Chat Platform - Database Schema
 *
 * Legal Positioning: This platform facilitates COMMUNICATION ONLY.
 * NOT a real estate marketplace or brokerage.
 * 本サービスは不動産の売買・仲介・交渉を行いません
 */

export default defineSchema({
  // ============================================================
  // USER MANAGEMENT
  // ============================================================
  users: defineTable({
    // Identity
    role: v.union(v.literal("owner"), v.literal("buyer"), v.literal("admin")),
    email: v.optional(v.string()), // For buyers and admins
    lineUserId: v.optional(v.string()), // For owners (LINE OAuth)

    // Profile
    displayName: v.string(),
    preferredLanguage: v.union(v.literal("ja"), v.literal("en")),
    timezone: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),

    // Status
    status: v.union(
      v.literal("pending_verification"),
      v.literal("active"),
      v.literal("suspended"),
      v.literal("banned")
    ),

    // Buyer-specific fields
    buyerProfile: v.optional(v.object({
      subscriptionStatus: v.union(
        v.literal("active"),
        v.literal("past_due"),
        v.literal("canceled"),
        v.literal("trialing")
      ),
      stripeCustomerId: v.string(),
      stripeSubscriptionId: v.optional(v.string()),
      subscriptionStartedAt: v.optional(v.number()),
      subscriptionEndsAt: v.optional(v.number()),
      nationality: v.optional(v.string()),
    })),

    // Owner-specific fields (minimal - main profile in ownerProfiles table)
    ownerProfile: v.optional(v.object({
      isApproved: v.boolean(), // Admin approval status
      approvedBy: v.optional(v.id("users")),
      approvedAt: v.optional(v.number()),
      phoneNumber: v.optional(v.string()), // For emergencies only
    })),

    // Moderation
    suspendedReason: v.optional(v.string()),
    suspendedBy: v.optional(v.id("users")),
    suspendedAt: v.optional(v.number()),

    // Metadata
    createdAt: v.number(),
    lastActiveAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_lineUserId", ["lineUserId"])
    .index("by_role", ["role"])
    .index("by_status", ["status"]),

  // ============================================================
  // OWNER PROFILES (Discovery Feature)
  // ============================================================
  ownerProfiles: defineTable({
    // Reference
    userId: v.id("users"), // Must be role: "owner"

    // Profile Content (MINIMAL - NOT property listings)
    displayName: v.string(), // e.g., "Nagano Homeowner" or real name
    prefecture: v.string(), // e.g., "長野県" (Nagano Prefecture)
    city: v.optional(v.string()), // e.g., "松本市" (Matsumoto City)

    // Property Context (minimal, non-listing)
    propertyType: v.string(), // "Traditional house", "Farm", "Mountain property"
    propertyTypeJa: v.string(), // "古民家", "農家", "山林物件"

    // Visual
    profilePhotoUrl: v.optional(v.string()), // Can be house exterior
    photos: v.array(v.string()), // 1-3 photos max (Convex file storage IDs)

    // Introduction
    introduction: v.string(), // Max 200 chars, in owner's language
    introductionTranslated: v.optional(v.string()), // Auto-translated

    // Availability
    availabilityStatus: v.union(
      v.literal("open"), // Accepting chat requests
      v.literal("limited"), // Only accepting requests occasionally
      v.literal("closed") // Not accepting requests now
    ),

    // Moderation
    isPublished: v.boolean(), // Owner controls visibility
    isApproved: v.boolean(), // Admin approval before first publish
    approvedBy: v.optional(v.id("users")),
    approvedAt: v.optional(v.number()),
    rejectedReason: v.optional(v.string()),

    // Stats (for owner dashboard)
    chatRequestCount: v.number(), // Total requests received
    activeChatCount: v.number(), // Currently active chats

    // Metadata
    createdAt: v.number(),
    updatedAt: v.number(),
    lastPublishedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_published", ["isPublished", "isApproved"])
    .index("by_prefecture", ["prefecture", "availabilityStatus"])
    .index("by_property_type", ["propertyType"])
    .index("by_availability", ["availabilityStatus", "isPublished"]),

  // ============================================================
  // CHAT ACCESS REQUESTS
  // ============================================================
  chatAccessRequests: defineTable({
    buyerId: v.id("users"),
    ownerId: v.id("users"),
    ownerProfileId: v.id("ownerProfiles"), // NEW: Link to profile

    // Request details
    introductionMessage: v.string(), // Buyer's initial message (original language)
    introductionMessageTranslated: v.string(), // Auto-translated for owner
    buyerLanguage: v.union(v.literal("ja"), v.literal("en")),

    // Approval workflow
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("expired")
    ),

    // Owner response
    ownerResponse: v.optional(v.string()),
    declineReason: v.optional(v.string()),
    respondedAt: v.optional(v.number()),

    // Auto-expiration (e.g., 7 days)
    expiresAt: v.number(),

    // Resulting chat room (if approved)
    chatRoomId: v.optional(v.id("chatRooms")),

    // Metadata
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_buyer", ["buyerId", "status"])
    .index("by_owner", ["ownerId", "status"])
    .index("by_profile", ["ownerProfileId", "status"])
    .index("by_status", ["status"])
    .index("by_expiration", ["expiresAt", "status"]),

  // ============================================================
  // CHAT ROOMS
  // ============================================================
  chatRooms: defineTable({
    // Participants (always 1:1)
    ownerId: v.id("users"),
    buyerId: v.id("users"),
    ownerProfileId: v.id("ownerProfiles"), // Reference to profile

    // Origin
    createdFromRequestId: v.id("chatAccessRequests"),

    // Status
    status: v.union(
      v.literal("active"),
      v.literal("archived_by_owner"),
      v.literal("archived_by_buyer"),
      v.literal("archived_by_both"),
      v.literal("closed_by_admin")
    ),

    // Moderation state
    hasModerationFlags: v.boolean(),
    moderationFlagCount: v.number(),
    isLockedByAdmin: v.boolean(), // Admin can freeze conversation
    lockedReason: v.optional(v.string()),
    lockedBy: v.optional(v.id("users")),
    lockedAt: v.optional(v.number()),

    // Metadata
    createdAt: v.number(),
    lastMessageAt: v.number(),
    archivedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId", "status"])
    .index("by_buyer", ["buyerId", "status"])
    .index("by_status", ["status"])
    .index("by_moderation", ["hasModerationFlags", "status"])
    .index("by_last_message", ["lastMessageAt"]),

  // ============================================================
  // MESSAGES
  // ============================================================
  messages: defineTable({
    chatRoomId: v.id("chatRooms"),
    senderId: v.id("users"),

    // Content
    originalText: v.string(),
    originalLanguage: v.union(v.literal("ja"), v.literal("en")),

    // Translation
    translatedText: v.optional(v.string()), // Cached translation
    translationLanguage: v.optional(v.union(v.literal("ja"), v.literal("en"))),
    translationStatus: v.union(
      v.literal("pending"),
      v.literal("completed"),
      v.literal("failed")
    ),
    translationError: v.optional(v.string()),

    // Moderation
    moderationStatus: v.union(
      v.literal("clean"),
      v.literal("flagged"),
      v.literal("blocked")
    ),
    detectedKeywords: v.optional(v.array(v.string())), // Which keywords triggered
    showedWarningToSender: v.boolean(), // Did user see warning overlay?

    // Read receipts
    readByOwner: v.boolean(),
    readByBuyer: v.boolean(),
    readAt: v.optional(v.number()),

    // Metadata
    createdAt: v.number(),
    editedAt: v.optional(v.number()), // If edited within 5 min window
    deletedAt: v.optional(v.number()), // Soft delete
    deletedBy: v.optional(v.id("users")),
  })
    .index("by_room", ["chatRoomId", "createdAt"])
    .index("by_moderation", ["moderationStatus", "chatRoomId"])
    .index("by_sender", ["senderId", "createdAt"]),

  // ============================================================
  // MODERATION FLAGS
  // ============================================================
  moderationFlags: defineTable({
    // Context
    messageId: v.id("messages"),
    chatRoomId: v.id("chatRooms"),
    flaggedUserId: v.id("users"),

    // Detection
    flagType: v.union(
      v.literal("keyword_match"),
      v.literal("manual_report"),
      v.literal("admin_review")
    ),
    detectedKeywords: v.array(v.string()),
    severity: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),

    // Admin review
    reviewStatus: v.union(
      v.literal("pending"),
      v.literal("reviewed_safe"),
      v.literal("reviewed_warning_issued"),
      v.literal("reviewed_user_suspended")
    ),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    reviewNotes: v.optional(v.string()),

    // Actions taken
    actionTaken: v.optional(v.union(
      v.literal("none"),
      v.literal("warning_sent"),
      v.literal("message_deleted"),
      v.literal("chat_locked"),
      v.literal("user_suspended")
    )),

    // Metadata
    createdAt: v.number(),
  })
    .index("by_status", ["reviewStatus", "createdAt"])
    .index("by_severity", ["severity", "reviewStatus"])
    .index("by_user", ["flaggedUserId", "createdAt"])
    .index("by_room", ["chatRoomId", "createdAt"]),

  // ============================================================
  // AUDIT LOGS (Compliance)
  // ============================================================
  auditLogs: defineTable({
    // Who/What/When
    actorId: v.optional(v.id("users")), // Null for system actions
    actorRole: v.optional(v.string()),
    action: v.string(), // e.g., "chat_request_approved", "message_flagged"

    // Target entities
    targetUserId: v.optional(v.id("users")),
    targetChatRoomId: v.optional(v.id("chatRooms")),
    targetMessageId: v.optional(v.id("messages")),
    targetProfileId: v.optional(v.id("ownerProfiles")),

    // Details
    metadata: v.optional(v.any()), // JSON blob for additional context
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),

    // Compliance tags
    complianceCategory: v.union(
      v.literal("user_auth"),
      v.literal("payment"),
      v.literal("chat_access"),
      v.literal("moderation"),
      v.literal("admin_action"),
      v.literal("profile_management")
    ),

    // Timestamp
    createdAt: v.number(),
  })
    .index("by_actor", ["actorId", "createdAt"])
    .index("by_action", ["action", "createdAt"])
    .index("by_category", ["complianceCategory", "createdAt"])
    .index("by_timestamp", ["createdAt"]),

  // ============================================================
  // SUBSCRIPTION EVENTS (Stripe sync)
  // ============================================================
  subscriptionEvents: defineTable({
    userId: v.id("users"),
    stripeEventId: v.string(), // Idempotency key
    eventType: v.string(), // e.g., "customer.subscription.created"

    // Status change
    oldStatus: v.optional(v.string()),
    newStatus: v.string(),

    // Details
    subscriptionId: v.optional(v.string()),
    priceId: v.optional(v.string()),
    amount: v.optional(v.number()),
    currency: v.optional(v.string()),
    periodStart: v.optional(v.number()),
    periodEnd: v.optional(v.number()),

    // Metadata
    rawEventData: v.optional(v.any()), // Full Stripe event
    processedAt: v.number(),
  })
    .index("by_user", ["userId", "processedAt"])
    .index("by_stripe_event", ["stripeEventId"])
    .index("by_event_type", ["eventType", "processedAt"]),

  // ============================================================
  // KEYWORD DICTIONARY (Moderation)
  // ============================================================
  moderationKeywords: defineTable({
    keyword: v.string(),
    language: v.union(v.literal("ja"), v.literal("en")),

    // Classification
    category: v.union(
      v.literal("price_negotiation"), // e.g., "price", "discount", "値段"
      v.literal("broker_reference"), // e.g., "agent", "realtor", "仲介"
      v.literal("off_platform"), // e.g., "WhatsApp", "direct payment"
      v.literal("personal_info"), // e.g., "phone number", "bank account"
      v.literal("prohibited_content") // Other banned terms
    ),
    severity: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),

    // Pattern matching
    matchType: v.union(
      v.literal("exact"), // Exact match
      v.literal("contains"), // Substring match
      v.literal("regex") // Advanced pattern
    ),
    pattern: v.optional(v.string()), // For regex mode

    // Status
    isActive: v.boolean(),

    // Metadata
    addedBy: v.id("users"), // Admin who added it
    addedAt: v.number(),
    notes: v.optional(v.string()),
  })
    .index("by_category", ["category", "isActive"])
    .index("by_language", ["language", "isActive"])
    .index("by_active", ["isActive"]),

  // ============================================================
  // ADMIN NOTIFICATIONS
  // ============================================================
  adminNotifications: defineTable({
    type: v.union(
      v.literal("new_moderation_flag"),
      v.literal("subscription_failed"),
      v.literal("new_owner_registration"),
      v.literal("new_owner_profile"),
      v.literal("high_severity_keyword")
    ),

    // Related entities
    relatedUserId: v.optional(v.id("users")),
    relatedFlagId: v.optional(v.id("moderationFlags")),
    relatedProfileId: v.optional(v.id("ownerProfiles")),

    // Content
    title: v.string(),
    message: v.string(),
    severity: v.union(v.literal("info"), v.literal("warning"), v.literal("critical")),

    // Status
    isRead: v.boolean(),
    readBy: v.optional(v.id("users")),
    readAt: v.optional(v.number()),

    // Metadata
    createdAt: v.number(),
  })
    .index("by_read", ["isRead", "createdAt"])
    .index("by_severity", ["severity", "isRead"])
    .index("by_type", ["type", "isRead"]),
});
