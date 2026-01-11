import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * Audit Logs
 *
 * Comprehensive compliance tracking for all key actions.
 * Required for legal compliance and regulatory review.
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get audit logs with filtering (admin only)
 */
export const getLogs = query({
  args: {
    category: v.optional(
      v.union(
        v.literal("user_auth"),
        v.literal("payment"),
        v.literal("chat_access"),
        v.literal("moderation"),
        v.literal("admin_action"),
        v.literal("profile_management")
      )
    ),
    actorId: v.optional(v.id("users")),
    action: v.optional(v.string()),
    startTime: v.optional(v.number()),
    endTime: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let logsQuery = ctx.db.query("auditLogs");

    let logs = await logsQuery.collect();

    // Apply filters
    if (args.category) {
      logs = logs.filter((l) => l.complianceCategory === args.category);
    }
    if (args.actorId) {
      logs = logs.filter((l) => l.actorId === args.actorId);
    }
    if (args.action) {
      logs = logs.filter((l) => l.action === args.action);
    }
    if (args.startTime) {
      logs = logs.filter((l) => l.createdAt >= args.startTime!);
    }
    if (args.endTime) {
      logs = logs.filter((l) => l.createdAt <= args.endTime!);
    }

    // Sort by timestamp (most recent first)
    logs.sort((a, b) => b.createdAt - a.createdAt);

    // Apply limit
    if (args.limit) {
      logs = logs.slice(0, args.limit);
    }

    return logs;
  },
});

/**
 * Get logs for a specific user (their own actions)
 */
export const getUserLogs = query({
  args: {
    userId: v.id("users"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { userId, limit }) => {
    const logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_actor", (q) => q.eq("actorId", userId))
      .order("desc")
      .take(limit || 100);

    return logs;
  },
});

/**
 * Get logs by action type
 */
export const getLogsByAction = query({
  args: {
    action: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { action, limit }) => {
    const logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_action", (q) => q.eq("action", action))
      .order("desc")
      .take(limit || 100);

    return logs;
  },
});

/**
 * Get logs by compliance category
 */
export const getLogsByCategory = query({
  args: {
    category: v.union(
      v.literal("user_auth"),
      v.literal("payment"),
      v.literal("chat_access"),
      v.literal("moderation"),
      v.literal("admin_action"),
      v.literal("profile_management")
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { category, limit }) => {
    const logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_category", (q) => q.eq("complianceCategory", category))
      .order("desc")
      .take(limit || 100);

    return logs;
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Create an audit log entry
 */
export const createLog = mutation({
  args: {
    actorId: v.optional(v.id("users")), // Null for system actions
    actorRole: v.optional(v.string()),
    action: v.string(),
    complianceCategory: v.union(
      v.literal("user_auth"),
      v.literal("payment"),
      v.literal("chat_access"),
      v.literal("moderation"),
      v.literal("admin_action"),
      v.literal("profile_management")
    ),
    targetUserId: v.optional(v.id("users")),
    targetChatRoomId: v.optional(v.id("chatRooms")),
    targetMessageId: v.optional(v.id("messages")),
    targetProfileId: v.optional(v.id("ownerProfiles")),
    metadata: v.optional(v.any()), // JSON blob for additional context
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const logId = await ctx.db.insert("auditLogs", {
      ...args,
      createdAt: Date.now(),
    });

    return logId;
  },
});

/**
 * Batch create audit logs (for bulk operations)
 */
export const createBatchLogs = mutation({
  args: {
    logs: v.array(
      v.object({
        actorId: v.optional(v.id("users")),
        actorRole: v.optional(v.string()),
        action: v.string(),
        complianceCategory: v.union(
          v.literal("user_auth"),
          v.literal("payment"),
          v.literal("chat_access"),
          v.literal("moderation"),
          v.literal("admin_action"),
          v.literal("profile_management")
        ),
        targetUserId: v.optional(v.id("users")),
        targetChatRoomId: v.optional(v.id("chatRooms")),
        targetMessageId: v.optional(v.id("messages")),
        targetProfileId: v.optional(v.id("ownerProfiles")),
        metadata: v.optional(v.any()),
        ipAddress: v.optional(v.string()),
        userAgent: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, { logs }) => {
    const now = Date.now();
    const logIds: any[] = [];

    for (const log of logs) {
      const logId = await ctx.db.insert("auditLogs", {
        ...log,
        createdAt: now,
      });
      logIds.push(logId);
    }

    return logIds;
  },
});

// ============================================================
// HELPER FUNCTIONS FOR SPECIFIC AUDIT EVENTS
// ============================================================

/**
 * Log user authentication event
 */
export const logAuth = mutation({
  args: {
    userId: v.id("users"),
    action: v.string(), // "login", "logout", "signup", "email_verified"
    method: v.string(), // "line_oauth", "email_magic_link"
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);

    return await ctx.db.insert("auditLogs", {
      actorId: args.userId,
      actorRole: user?.role,
      action: args.action,
      complianceCategory: "user_auth",
      metadata: { method: args.method },
      ipAddress: args.ipAddress,
      userAgent: args.userAgent,
      createdAt: Date.now(),
    });
  },
});

/**
 * Log payment event
 */
export const logPayment = mutation({
  args: {
    userId: v.id("users"),
    action: v.string(), // "subscription_created", "payment_success", "payment_failed"
    subscriptionId: v.optional(v.string()),
    amount: v.optional(v.number()),
    currency: v.optional(v.string()),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const { userId, action, metadata: additionalMetadata, ...paymentData } = args;
    const user = await ctx.db.get(userId);

    return await ctx.db.insert("auditLogs", {
      actorId: userId,
      actorRole: user?.role,
      action,
      complianceCategory: "payment",
      targetUserId: userId,
      metadata: {
        ...paymentData,
        ...additionalMetadata,
      },
      createdAt: Date.now(),
    });
  },
});

/**
 * Log chat access event
 */
export const logChatAccess = mutation({
  args: {
    actorId: v.id("users"),
    action: v.string(), // "request_created", "request_approved", "request_declined", "room_archived"
    targetUserId: v.optional(v.id("users")),
    chatRoomId: v.optional(v.id("chatRooms")),
    profileId: v.optional(v.id("ownerProfiles")),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.actorId);

    return await ctx.db.insert("auditLogs", {
      actorId: args.actorId,
      actorRole: user?.role,
      action: args.action,
      complianceCategory: "chat_access",
      targetUserId: args.targetUserId,
      targetChatRoomId: args.chatRoomId,
      targetProfileId: args.profileId,
      metadata: args.metadata,
      createdAt: Date.now(),
    });
  },
});

/**
 * Log moderation event
 */
export const logModeration = mutation({
  args: {
    actorId: v.optional(v.id("users")), // System or admin
    action: v.string(), // "keyword_detected", "flag_created", "flag_reviewed", "user_suspended"
    targetUserId: v.id("users"),
    messageId: v.optional(v.id("messages")),
    chatRoomId: v.optional(v.id("chatRooms")),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const actor = args.actorId ? await ctx.db.get(args.actorId) : null;

    return await ctx.db.insert("auditLogs", {
      actorId: args.actorId,
      actorRole: actor?.role || "system",
      action: args.action,
      complianceCategory: "moderation",
      targetUserId: args.targetUserId,
      targetMessageId: args.messageId,
      targetChatRoomId: args.chatRoomId,
      metadata: args.metadata,
      createdAt: Date.now(),
    });
  },
});

/**
 * Log admin action
 */
export const logAdminAction = mutation({
  args: {
    adminUserId: v.id("users"),
    action: v.string(), // "owner_approved", "profile_approved", "user_suspended", etc.
    targetUserId: v.optional(v.id("users")),
    targetProfileId: v.optional(v.id("ownerProfiles")),
    targetChatRoomId: v.optional(v.id("chatRooms")),
    metadata: v.optional(v.any()),
    ipAddress: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await ctx.db.get(args.adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized");
    }

    return await ctx.db.insert("auditLogs", {
      actorId: args.adminUserId,
      actorRole: "admin",
      action: args.action,
      complianceCategory: "admin_action",
      targetUserId: args.targetUserId,
      targetProfileId: args.targetProfileId,
      targetChatRoomId: args.targetChatRoomId,
      metadata: args.metadata,
      ipAddress: args.ipAddress,
      createdAt: Date.now(),
    });
  },
});

/**
 * Log profile management event
 */
export const logProfileManagement = mutation({
  args: {
    ownerId: v.id("users"),
    action: v.string(), // "profile_created", "profile_updated", "profile_published", etc.
    profileId: v.id("ownerProfiles"),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const owner = await ctx.db.get(args.ownerId);

    return await ctx.db.insert("auditLogs", {
      actorId: args.ownerId,
      actorRole: owner?.role,
      action: args.action,
      complianceCategory: "profile_management",
      targetUserId: args.ownerId,
      targetProfileId: args.profileId,
      metadata: args.metadata,
      createdAt: Date.now(),
    });
  },
});
