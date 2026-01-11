import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * User Management
 *
 * Handles user creation, authentication, and profile management
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get user by ID
 */
export const getUserById = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    return user;
  },
});

/**
 * Get user by email (for buyers and admins)
 */
export const getUserByEmail = query({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();

    return user;
  },
});

/**
 * Get user by LINE user ID (for owners)
 */
export const getUserByLineId = query({
  args: { lineUserId: v.string() },
  handler: async (ctx, { lineUserId }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_lineUserId", (q) => q.eq("lineUserId", lineUserId))
      .first();

    return user;
  },
});

/**
 * Get all users by role (admin only)
 */
export const getUsersByRole = query({
  args: {
    role: v.union(v.literal("owner"), v.literal("buyer"), v.literal("admin")),
  },
  handler: async (ctx, { role }) => {
    const users = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", role))
      .collect();

    return users;
  },
});

/**
 * Get all users by status (admin only)
 */
export const getUsersByStatus = query({
  args: {
    status: v.union(
      v.literal("pending_verification"),
      v.literal("active"),
      v.literal("suspended"),
      v.literal("banned")
    ),
  },
  handler: async (ctx, { status }) => {
    const users = await ctx.db
      .query("users")
      .withIndex("by_status", (q) => q.eq("status", status))
      .collect();

    return users;
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Create a new owner user (LINE OAuth)
 */
export const createOwner = mutation({
  args: {
    lineUserId: v.string(),
    displayName: v.string(),
    preferredLanguage: v.union(v.literal("ja"), v.literal("en")),
    avatarUrl: v.optional(v.string()),
    phoneNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Check if user already exists
    const existing = await ctx.db
      .query("users")
      .withIndex("by_lineUserId", (q) => q.eq("lineUserId", args.lineUserId))
      .first();

    if (existing) {
      throw new Error("User already exists");
    }

    const now = Date.now();

    const userId = await ctx.db.insert("users", {
      role: "owner",
      lineUserId: args.lineUserId,
      displayName: args.displayName,
      preferredLanguage: args.preferredLanguage,
      avatarUrl: args.avatarUrl,
      status: "pending_verification", // Needs admin approval
      ownerProfile: {
        isApproved: false,
        phoneNumber: args.phoneNumber,
      },
      createdAt: now,
      lastActiveAt: now,
    });

    // TODO: Create admin notification for new owner registration

    return userId;
  },
});

/**
 * Create a new buyer user (Email)
 */
export const createBuyer = mutation({
  args: {
    email: v.string(),
    displayName: v.string(),
    preferredLanguage: v.union(v.literal("ja"), v.literal("en")),
    stripeCustomerId: v.string(),
  },
  handler: async (ctx, args) => {
    // Check if user already exists
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();

    if (existing) {
      throw new Error("User already exists");
    }

    const now = Date.now();

    const userId = await ctx.db.insert("users", {
      role: "buyer",
      email: args.email,
      displayName: args.displayName,
      preferredLanguage: args.preferredLanguage,
      status: "pending_verification", // Until email verified
      buyerProfile: {
        subscriptionStatus: "canceled", // Until they subscribe
        stripeCustomerId: args.stripeCustomerId,
      },
      createdAt: now,
      lastActiveAt: now,
    });

    return userId;
  },
});

/**
 * Create a new admin user
 */
export const createAdmin = mutation({
  args: {
    email: v.string(),
    displayName: v.string(),
    preferredLanguage: v.union(v.literal("ja"), v.literal("en")),
  },
  handler: async (ctx, args) => {
    // Check if user already exists
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();

    if (existing) {
      throw new Error("User already exists");
    }

    const now = Date.now();

    const userId = await ctx.db.insert("users", {
      role: "admin",
      email: args.email,
      displayName: args.displayName,
      preferredLanguage: args.preferredLanguage,
      status: "active", // Admins are active immediately
      createdAt: now,
      lastActiveAt: now,
    });

    return userId;
  },
});

/**
 * Update user status (admin action or email verification)
 */
export const updateUserStatus = mutation({
  args: {
    userId: v.id("users"),
    status: v.union(
      v.literal("pending_verification"),
      v.literal("active"),
      v.literal("suspended"),
      v.literal("banned")
    ),
  },
  handler: async (ctx, { userId, status }) => {
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    await ctx.db.patch(userId, {
      status,
      lastActiveAt: Date.now(),
    });

    return userId;
  },
});

/**
 * Approve owner (admin only)
 */
export const approveOwner = mutation({
  args: {
    ownerId: v.id("users"),
    adminUserId: v.id("users"),
  },
  handler: async (ctx, { ownerId, adminUserId }) => {
    // Verify admin
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const owner = await ctx.db.get(ownerId);
    if (!owner || owner.role !== "owner") {
      throw new Error("User is not an owner");
    }

    await ctx.db.patch(ownerId, {
      status: "active",
      ownerProfile: {
        ...(owner.ownerProfile || {}),
        isApproved: true,
        approvedBy: adminUserId,
        approvedAt: Date.now(),
      },
      lastActiveAt: Date.now(),
    });

    // TODO: Send notification to owner

    return ownerId;
  },
});

/**
 * Update buyer subscription status (called by Stripe webhook handler)
 */
export const updateBuyerSubscription = mutation({
  args: {
    userId: v.id("users"),
    subscriptionStatus: v.union(
      v.literal("active"),
      v.literal("past_due"),
      v.literal("canceled"),
      v.literal("trialing")
    ),
    stripeSubscriptionId: v.optional(v.string()),
    subscriptionStartedAt: v.optional(v.number()),
    subscriptionEndsAt: v.optional(v.number()),
  },
  handler: async (ctx, { userId, ...updates }) => {
    const user = await ctx.db.get(userId);
    if (!user || user.role !== "buyer") {
      throw new Error("User is not a buyer");
    }

    await ctx.db.patch(userId, {
      buyerProfile: {
        ...(user.buyerProfile || { stripeCustomerId: "" }),
        subscriptionStatus: updates.subscriptionStatus,
        stripeSubscriptionId: updates.stripeSubscriptionId,
        subscriptionStartedAt: updates.subscriptionStartedAt,
        subscriptionEndsAt: updates.subscriptionEndsAt,
      },
      lastActiveAt: Date.now(),
    });

    return userId;
  },
});

/**
 * Suspend user (admin only)
 */
export const suspendUser = mutation({
  args: {
    userId: v.id("users"),
    adminUserId: v.id("users"),
    reason: v.string(),
  },
  handler: async (ctx, { userId, adminUserId, reason }) => {
    // Verify admin
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const user = await ctx.db.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    await ctx.db.patch(userId, {
      status: "suspended",
      suspendedReason: reason,
      suspendedBy: adminUserId,
      suspendedAt: Date.now(),
      lastActiveAt: Date.now(),
    });

    // TODO: Create audit log entry

    return userId;
  },
});

/**
 * Update last active timestamp
 */
export const updateLastActive = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    await ctx.db.patch(userId, {
      lastActiveAt: Date.now(),
    });
  },
});
