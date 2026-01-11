import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * Owner Profiles - Discovery Feature
 *
 * Legal Note: These are OWNER PROFILES, not property listings.
 * Profiles signal availability for conversation, NOT intent to sell.
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get all published and approved owner profiles (for buyer browse page)
 * Supports filtering by prefecture, property type, and availability
 */
export const getPublishedProfiles = query({
  args: {
    prefecture: v.optional(v.string()),
    propertyType: v.optional(v.string()),
    availabilityStatus: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Base query: only published and approved profiles
    let profiles = await ctx.db
      .query("ownerProfiles")
      .withIndex("by_published", (q) =>
        q.eq("isPublished", true).eq("isApproved", true)
      )
      .collect();

    // Client-side filtering (can optimize with compound indexes later if needed)
    if (args.prefecture) {
      profiles = profiles.filter((p) => p.prefecture === args.prefecture);
    }
    if (args.propertyType) {
      profiles = profiles.filter((p) => p.propertyType === args.propertyType);
    }
    if (args.availabilityStatus) {
      profiles = profiles.filter(
        (p) => p.availabilityStatus === args.availabilityStatus
      );
    }

    return profiles;
  },
});

/**
 * Get a single owner profile by ID (for profile detail page)
 */
export const getProfileById = query({
  args: { profileId: v.id("ownerProfiles") },
  handler: async (ctx, { profileId }) => {
    const profile = await ctx.db.get(profileId);

    if (!profile) {
      throw new Error("Profile not found");
    }

    // Only return if published and approved (unless owner is viewing their own)
    if (!profile.isPublished || !profile.isApproved) {
      throw new Error("Profile not available");
    }

    return profile;
  },
});

/**
 * Get owner profile by user ID (for owner to view/edit their own profile)
 */
export const getProfileByUserId = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const profile = await ctx.db
      .query("ownerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    return profile; // Can be null if not created yet
  },
});

/**
 * Get all profiles pending admin approval
 */
export const getPendingProfiles = query({
  args: {},
  handler: async (ctx) => {
    const profiles = await ctx.db
      .query("ownerProfiles")
      .withIndex("by_published", (q) => q.eq("isPublished", false).eq("isApproved", false))
      .collect();

    return profiles;
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Create a new owner profile (draft state)
 */
export const createProfile = mutation({
  args: {
    userId: v.id("users"),
    displayName: v.string(),
    prefecture: v.string(),
    city: v.optional(v.string()),
    propertyType: v.string(),
    propertyTypeJa: v.string(),
    photos: v.array(v.string()),
    introduction: v.string(),
    profilePhotoUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Verify user exists and is an owner
    const user = await ctx.db.get(args.userId);
    if (!user || user.role !== "owner") {
      throw new Error("User must be an owner");
    }

    // Check if profile already exists
    const existing = await ctx.db
      .query("ownerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();

    if (existing) {
      throw new Error("Profile already exists. Use updateProfile instead.");
    }

    // Validate photos array (1-3 photos required)
    if (args.photos.length < 1 || args.photos.length > 3) {
      throw new Error("Must provide 1-3 photos");
    }

    // Validate introduction length (max 200 chars)
    if (args.introduction.length > 200) {
      throw new Error("Introduction must be 200 characters or less");
    }

    const now = Date.now();

    const profileId = await ctx.db.insert("ownerProfiles", {
      userId: args.userId,
      displayName: args.displayName,
      prefecture: args.prefecture,
      city: args.city,
      propertyType: args.propertyType,
      propertyTypeJa: args.propertyTypeJa,
      photos: args.photos,
      introduction: args.introduction,
      profilePhotoUrl: args.profilePhotoUrl,
      introductionTranslated: undefined, // Will be set by translation service
      availabilityStatus: "closed", // Start as closed until published
      isPublished: false, // Draft
      isApproved: false, // Needs admin approval
      chatRequestCount: 0,
      activeChatCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    // TODO: Schedule translation of introduction

    return profileId;
  },
});

/**
 * Update an existing owner profile
 */
export const updateProfile = mutation({
  args: {
    profileId: v.id("ownerProfiles"),
    displayName: v.optional(v.string()),
    prefecture: v.optional(v.string()),
    city: v.optional(v.string()),
    propertyType: v.optional(v.string()),
    propertyTypeJa: v.optional(v.string()),
    photos: v.optional(v.array(v.string())),
    introduction: v.optional(v.string()),
    profilePhotoUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { profileId, ...updates } = args;

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    // Validate photos if provided
    if (updates.photos && (updates.photos.length < 1 || updates.photos.length > 3)) {
      throw new Error("Must provide 1-3 photos");
    }

    // Validate introduction length if provided
    if (updates.introduction && updates.introduction.length > 200) {
      throw new Error("Introduction must be 200 characters or less");
    }

    // If introduction changed, clear translation (will be re-translated)
    const patches: any = {
      ...updates,
      updatedAt: Date.now(),
    };

    if (updates.introduction && updates.introduction !== profile.introduction) {
      patches.introductionTranslated = undefined;
      // TODO: Schedule translation
    }

    await ctx.db.patch(profileId, patches);

    return profileId;
  },
});

/**
 * Toggle profile published status (owner control)
 */
export const togglePublished = mutation({
  args: {
    profileId: v.id("ownerProfiles"),
    isPublished: v.boolean(),
  },
  handler: async (ctx, { profileId, isPublished }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    // Can only publish if approved
    if (isPublished && !profile.isApproved) {
      throw new Error("Profile must be approved before publishing");
    }

    await ctx.db.patch(profileId, {
      isPublished,
      lastPublishedAt: isPublished ? Date.now() : profile.lastPublishedAt,
      updatedAt: Date.now(),
    });

    return profileId;
  },
});

/**
 * Update availability status (owner control)
 */
export const updateAvailability = mutation({
  args: {
    profileId: v.id("ownerProfiles"),
    availabilityStatus: v.union(
      v.literal("open"),
      v.literal("limited"),
      v.literal("closed")
    ),
  },
  handler: async (ctx, { profileId, availabilityStatus }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    await ctx.db.patch(profileId, {
      availabilityStatus,
      updatedAt: Date.now(),
    });

    return profileId;
  },
});

/**
 * Admin: Approve owner profile
 */
export const approveProfile = mutation({
  args: {
    profileId: v.id("ownerProfiles"),
    adminUserId: v.id("users"),
  },
  handler: async (ctx, { profileId, adminUserId }) => {
    // Verify admin user
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    await ctx.db.patch(profileId, {
      isApproved: true,
      approvedBy: adminUserId,
      approvedAt: Date.now(),
      updatedAt: Date.now(),
    });

    // TODO: Send notification to owner that profile is approved

    return profileId;
  },
});

/**
 * Admin: Reject owner profile
 */
export const rejectProfile = mutation({
  args: {
    profileId: v.id("ownerProfiles"),
    adminUserId: v.id("users"),
    reason: v.string(),
  },
  handler: async (ctx, { profileId, adminUserId, reason }) => {
    // Verify admin user
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    await ctx.db.patch(profileId, {
      isApproved: false,
      rejectedReason: reason,
      updatedAt: Date.now(),
    });

    // TODO: Send notification to owner with rejection reason

    return profileId;
  },
});

/**
 * Increment chat request count (called when new chat request created)
 */
export const incrementChatRequestCount = mutation({
  args: { profileId: v.id("ownerProfiles") },
  handler: async (ctx, { profileId }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    await ctx.db.patch(profileId, {
      chatRequestCount: profile.chatRequestCount + 1,
    });
  },
});

/**
 * Update active chat count (called when chat room created/closed)
 */
export const updateActiveChatCount = mutation({
  args: {
    profileId: v.id("ownerProfiles"),
    delta: v.number(), // +1 or -1
  },
  handler: async (ctx, { profileId, delta }) => {
    const profile = await ctx.db.get(profileId);
    if (!profile) {
      throw new Error("Profile not found");
    }

    await ctx.db.patch(profileId, {
      activeChatCount: Math.max(0, profile.activeChatCount + delta),
    });
  },
});
