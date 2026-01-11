import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";

/**
 * Chat Access Requests
 *
 * Manages the buyer-to-owner chat request workflow.
 * Owners manually approve/decline each request.
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get all chat requests for a buyer
 */
export const getBuyerRequests = query({
  args: {
    buyerId: v.id("users"),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("declined"),
        v.literal("expired")
      )
    ),
  },
  handler: async (ctx, { buyerId, status }) => {
    let requestsQuery = ctx.db
      .query("chatAccessRequests")
      .withIndex("by_buyer", (q) => q.eq("buyerId", buyerId));

    const requests = await requestsQuery.collect();

    // Filter by status if provided
    if (status) {
      return requests.filter((r) => r.status === status);
    }

    return requests;
  },
});

/**
 * Get all chat requests for an owner
 */
export const getOwnerRequests = query({
  args: {
    ownerId: v.id("users"),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("declined"),
        v.literal("expired")
      )
    ),
  },
  handler: async (ctx, { ownerId, status }) => {
    let requestsQuery = ctx.db
      .query("chatAccessRequests")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId));

    const requests = await requestsQuery.collect();

    // Filter by status if provided
    if (status) {
      return requests.filter((r) => r.status === status);
    }

    return requests;
  },
});

/**
 * Get a single chat request by ID
 */
export const getRequestById = query({
  args: { requestId: v.id("chatAccessRequests") },
  handler: async (ctx, { requestId }) => {
    const request = await ctx.db.get(requestId);
    return request;
  },
});

/**
 * Get all requests for a specific owner profile
 */
export const getRequestsByProfile = query({
  args: {
    ownerProfileId: v.id("ownerProfiles"),
    status: v.optional(v.string()),
  },
  handler: async (ctx, { ownerProfileId, status }) => {
    let requestsQuery = ctx.db
      .query("chatAccessRequests")
      .withIndex("by_profile", (q) => q.eq("ownerProfileId", ownerProfileId));

    const requests = await requestsQuery.collect();

    if (status) {
      return requests.filter((r) => r.status === status);
    }

    return requests;
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Create a new chat access request
 */
export const createRequest = mutation({
  args: {
    buyerId: v.id("users"),
    ownerId: v.id("users"),
    ownerProfileId: v.id("ownerProfiles"),
    introductionMessage: v.string(),
    buyerLanguage: v.union(v.literal("ja"), v.literal("en")),
  },
  handler: async (ctx, args) => {
    // Verify buyer exists and has active subscription
    const buyer = await ctx.db.get(args.buyerId);
    if (!buyer || buyer.role !== "buyer") {
      throw new Error("Invalid buyer");
    }

    if (
      !buyer.buyerProfile ||
      buyer.buyerProfile.subscriptionStatus !== "active"
    ) {
      throw new Error("Active subscription required");
    }

    // Verify owner exists and is active
    const owner = await ctx.db.get(args.ownerId);
    if (!owner || owner.role !== "owner") {
      throw new Error("Invalid owner");
    }

    if (owner.status !== "active") {
      throw new Error("Owner account not active");
    }

    // Verify profile exists and is published
    const profile = await ctx.db.get(args.ownerProfileId);
    if (!profile || !profile.isPublished || !profile.isApproved) {
      throw new Error("Profile not available");
    }

    // Check if closed to requests
    if (profile.availabilityStatus === "closed") {
      throw new Error("Owner is not accepting chat requests at this time");
    }

    // Check for existing pending request
    const existing = await ctx.db
      .query("chatAccessRequests")
      .withIndex("by_buyer", (q) => q.eq("buyerId", args.buyerId))
      .filter((q) =>
        q.and(
          q.eq(q.field("ownerId"), args.ownerId),
          q.eq(q.field("status"), "pending")
        )
      )
      .first();

    if (existing) {
      throw new Error("You already have a pending request to this owner");
    }

    // Check for existing approved request (active chat)
    const approved = await ctx.db
      .query("chatAccessRequests")
      .withIndex("by_buyer", (q) => q.eq("buyerId", args.buyerId))
      .filter((q) =>
        q.and(
          q.eq(q.field("ownerId"), args.ownerId),
          q.eq(q.field("status"), "approved")
        )
      )
      .first();

    if (approved) {
      throw new Error("You already have an active chat with this owner");
    }

    const now = Date.now();
    const expiresAt = now + 7 * 24 * 60 * 60 * 1000; // 7 days

    // Create request
    const requestId = await ctx.db.insert("chatAccessRequests", {
      buyerId: args.buyerId,
      ownerId: args.ownerId,
      ownerProfileId: args.ownerProfileId,
      introductionMessage: args.introductionMessage,
      introductionMessageTranslated: "", // Will be set by translation service
      buyerLanguage: args.buyerLanguage,
      status: "pending",
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });

    // Increment profile's chat request count
    await ctx.db.patch(args.ownerProfileId, {
      chatRequestCount: profile.chatRequestCount + 1,
    });

    // TODO: Schedule translation of introduction message
    // TODO: Send email notification to owner
    // TODO: Create admin notification if needed
    // TODO: Create audit log entry

    return requestId;
  },
});

/**
 * Approve a chat request (owner action)
 */
export const approveRequest = mutation({
  args: {
    requestId: v.id("chatAccessRequests"),
    ownerId: v.id("users"),
    ownerResponse: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, ownerId, ownerResponse }) => {
    const request = await ctx.db.get(requestId);
    if (!request) {
      throw new Error("Request not found");
    }

    // Verify owner matches
    if (request.ownerId !== ownerId) {
      throw new Error("Unauthorized");
    }

    // Can only approve pending requests
    if (request.status !== "pending") {
      throw new Error("Request is not pending");
    }

    // Check if expired
    if (Date.now() > request.expiresAt) {
      await ctx.db.patch(requestId, {
        status: "expired",
        updatedAt: Date.now(),
      });
      throw new Error("Request has expired");
    }

    const now = Date.now();

    // Update request status
    await ctx.db.patch(requestId, {
      status: "approved",
      ownerResponse,
      respondedAt: now,
      updatedAt: now,
    });

    // Create chat room
    const chatRoomId = await ctx.db.insert("chatRooms", {
      ownerId: request.ownerId,
      buyerId: request.buyerId,
      ownerProfileId: request.ownerProfileId,
      createdFromRequestId: requestId,
      status: "active",
      hasModerationFlags: false,
      moderationFlagCount: 0,
      isLockedByAdmin: false,
      createdAt: now,
      lastMessageAt: now,
    });

    // Link chat room to request
    await ctx.db.patch(requestId, {
      chatRoomId,
    });

    // Update profile's active chat count
    const profile = await ctx.db.get(request.ownerProfileId);
    if (profile) {
      await ctx.db.patch(request.ownerProfileId, {
        activeChatCount: profile.activeChatCount + 1,
      });
    }

    // TODO: Send notification to buyer
    // TODO: Create audit log entry

    return chatRoomId;
  },
});

/**
 * Decline a chat request (owner action)
 */
export const declineRequest = mutation({
  args: {
    requestId: v.id("chatAccessRequests"),
    ownerId: v.id("users"),
    declineReason: v.optional(v.string()),
  },
  handler: async (ctx, { requestId, ownerId, declineReason }) => {
    const request = await ctx.db.get(requestId);
    if (!request) {
      throw new Error("Request not found");
    }

    // Verify owner matches
    if (request.ownerId !== ownerId) {
      throw new Error("Unauthorized");
    }

    // Can only decline pending requests
    if (request.status !== "pending") {
      throw new Error("Request is not pending");
    }

    const now = Date.now();

    await ctx.db.patch(requestId, {
      status: "declined",
      declineReason,
      respondedAt: now,
      updatedAt: now,
    });

    // TODO: Send notification to buyer (optional, depending on UX)
    // TODO: Create audit log entry

    return requestId;
  },
});

/**
 * Expire old pending requests (called by cron job)
 */
export const expirePendingRequests = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    // Find all pending requests that have expired
    const expiredRequests = await ctx.db
      .query("chatAccessRequests")
      .withIndex("by_expiration")
      .filter((q) =>
        q.and(
          q.lt(q.field("expiresAt"), now),
          q.eq(q.field("status"), "pending")
        )
      )
      .collect();

    // Update them to expired status
    for (const request of expiredRequests) {
      await ctx.db.patch(request._id, {
        status: "expired",
        updatedAt: now,
      });
    }

    return expiredRequests.length;
  },
});

/**
 * Cancel a pending request (buyer action)
 */
export const cancelRequest = mutation({
  args: {
    requestId: v.id("chatAccessRequests"),
    buyerId: v.id("users"),
  },
  handler: async (ctx, { requestId, buyerId }) => {
    const request = await ctx.db.get(requestId);
    if (!request) {
      throw new Error("Request not found");
    }

    // Verify buyer matches
    if (request.buyerId !== buyerId) {
      throw new Error("Unauthorized");
    }

    // Can only cancel pending requests
    if (request.status !== "pending") {
      throw new Error("Can only cancel pending requests");
    }

    await ctx.db.patch(requestId, {
      status: "declined",
      declineReason: "Canceled by buyer",
      respondedAt: Date.now(),
      updatedAt: Date.now(),
    });

    return requestId;
  },
});
