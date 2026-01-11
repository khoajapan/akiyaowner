import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";

/**
 * Moderation System
 *
 * Keyword detection and admin review for chat messages.
 * Prevents price negotiation and off-platform activity.
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get all moderation flags (admin only)
 */
export const getModerationFlags = query({
  args: {
    reviewStatus: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("reviewed_safe"),
        v.literal("reviewed_warning_issued"),
        v.literal("reviewed_user_suspended")
      )
    ),
    severity: v.optional(v.union(v.literal("low"), v.literal("medium"), v.literal("high"))),
  },
  handler: async (ctx, { reviewStatus, severity }) => {
    let flagsQuery = ctx.db.query("moderationFlags");

    const flags = await flagsQuery.collect();

    // Filter by status
    let filteredFlags = flags;
    if (reviewStatus) {
      filteredFlags = filteredFlags.filter((f) => f.reviewStatus === reviewStatus);
    }
    if (severity) {
      filteredFlags = filteredFlags.filter((f) => f.severity === severity);
    }

    // Enrich with message and user info
    const enrichedFlags = await Promise.all(
      filteredFlags.map(async (flag) => {
        const message = await ctx.db.get(flag.messageId);
        const user = await ctx.db.get(flag.flaggedUserId);
        const room = await ctx.db.get(flag.chatRoomId);

        return {
          ...flag,
          message,
          user,
          room,
        };
      })
    );

    // Sort by created date (most recent first)
    enrichedFlags.sort((a, b) => b.createdAt - a.createdAt);

    return enrichedFlags;
  },
});

/**
 * Get moderation flags for a specific user
 */
export const getUserFlags = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const flags = await ctx.db
      .query("moderationFlags")
      .withIndex("by_user", (q) => q.eq("flaggedUserId", userId))
      .collect();

    return flags;
  },
});

/**
 * Get moderation flags for a specific chat room
 */
export const getRoomFlags = query({
  args: { roomId: v.id("chatRooms") },
  handler: async (ctx, { roomId }) => {
    const flags = await ctx.db
      .query("moderationFlags")
      .withIndex("by_room", (q) => q.eq("chatRoomId", roomId))
      .collect();

    return flags;
  },
});

/**
 * Get all active moderation keywords
 */
export const getKeywords = query({
  args: {
    language: v.optional(v.union(v.literal("ja"), v.literal("en"))),
    category: v.optional(v.string()),
  },
  handler: async (ctx, { language, category }) => {
    let query = ctx.db
      .query("moderationKeywords")
      .withIndex("by_active", (q) => q.eq("isActive", true));

    const keywords = await query.collect();

    // Filter by language and category
    let filtered = keywords;
    if (language) {
      filtered = filtered.filter((k) => k.language === language);
    }
    if (category) {
      filtered = filtered.filter((k) => k.category === category);
    }

    return filtered;
  },
});

/**
 * Check message for prohibited keywords (called by frontend before sending)
 */
export const checkMessage = query({
  args: {
    text: v.string(),
    language: v.union(v.literal("ja"), v.literal("en")),
  },
  handler: async (ctx, { text, language }) => {
    // Get active keywords for this language
    const keywords = await ctx.db
      .query("moderationKeywords")
      .withIndex("by_language", (q) =>
        q.eq("language", language).eq("isActive", true)
      )
      .collect();

    const detectedKeywords: Array<{
      keyword: string;
      category: string;
      severity: string;
    }> = [];

    const textLower = text.toLowerCase();

    for (const kw of keywords) {
      let matched = false;

      if (kw.matchType === "exact") {
        // Exact word match (with word boundaries)
        const regex = new RegExp(`\\b${escapeRegex(kw.keyword.toLowerCase())}\\b`);
        matched = regex.test(textLower);
      } else if (kw.matchType === "contains") {
        // Substring match
        matched = textLower.includes(kw.keyword.toLowerCase());
      } else if (kw.matchType === "regex" && kw.pattern) {
        // Regex pattern match
        try {
          const regex = new RegExp(kw.pattern, "i");
          matched = regex.test(text);
        } catch (e) {
          // Invalid regex, skip
          continue;
        }
      }

      if (matched) {
        detectedKeywords.push({
          keyword: kw.keyword,
          category: kw.category,
          severity: kw.severity,
        });
      }
    }

    // Determine highest severity
    let highestSeverity = "low";
    if (detectedKeywords.some((k) => k.severity === "high")) {
      highestSeverity = "high";
    } else if (detectedKeywords.some((k) => k.severity === "medium")) {
      highestSeverity = "medium";
    }

    return {
      detected: detectedKeywords.length > 0,
      keywords: detectedKeywords,
      severity: highestSeverity,
      warningMessage:
        detectedKeywords.length > 0
          ? getWarningMessage(detectedKeywords, language)
          : undefined,
    };
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Add a new moderation keyword (admin only)
 */
export const addKeyword = mutation({
  args: {
    keyword: v.string(),
    language: v.union(v.literal("ja"), v.literal("en")),
    category: v.union(
      v.literal("price_negotiation"),
      v.literal("broker_reference"),
      v.literal("off_platform"),
      v.literal("personal_info"),
      v.literal("prohibited_content")
    ),
    severity: v.union(v.literal("low"), v.literal("medium"), v.literal("high")),
    matchType: v.union(v.literal("exact"), v.literal("contains"), v.literal("regex")),
    pattern: v.optional(v.string()),
    notes: v.optional(v.string()),
    adminUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    // Verify admin
    const admin = await ctx.db.get(args.adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const { adminUserId, ...keywordData } = args;

    const keywordId = await ctx.db.insert("moderationKeywords", {
      ...keywordData,
      isActive: true,
      addedBy: adminUserId,
      addedAt: Date.now(),
    });

    // TODO: Create audit log entry

    return keywordId;
  },
});

/**
 * Deactivate a keyword (admin only)
 */
export const deactivateKeyword = mutation({
  args: {
    keywordId: v.id("moderationKeywords"),
    adminUserId: v.id("users"),
  },
  handler: async (ctx, { keywordId, adminUserId }) => {
    // Verify admin
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    await ctx.db.patch(keywordId, {
      isActive: false,
    });

    return keywordId;
  },
});

/**
 * Review a moderation flag (admin only)
 */
export const reviewFlag = mutation({
  args: {
    flagId: v.id("moderationFlags"),
    adminUserId: v.id("users"),
    reviewStatus: v.union(
      v.literal("reviewed_safe"),
      v.literal("reviewed_warning_issued"),
      v.literal("reviewed_user_suspended")
    ),
    actionTaken: v.union(
      v.literal("none"),
      v.literal("warning_sent"),
      v.literal("message_deleted"),
      v.literal("chat_locked"),
      v.literal("user_suspended")
    ),
    reviewNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Verify admin
    const admin = await ctx.db.get(args.adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const flag = await ctx.db.get(args.flagId);
    if (!flag) {
      throw new Error("Flag not found");
    }

    const now = Date.now();

    await ctx.db.patch(args.flagId, {
      reviewStatus: args.reviewStatus,
      reviewedBy: args.adminUserId,
      reviewedAt: now,
      reviewNotes: args.reviewNotes,
      actionTaken: args.actionTaken,
    });

    // Execute actions
    if (args.actionTaken === "message_deleted") {
      await ctx.db.patch(flag.messageId, {
        deletedAt: now,
        deletedBy: args.adminUserId,
      });
    }

    if (args.actionTaken === "chat_locked") {
      await ctx.db.patch(flag.chatRoomId, {
        isLockedByAdmin: true,
        lockedBy: args.adminUserId,
        lockedAt: now,
        lockedReason: "Moderation violation",
      });
    }

    if (args.actionTaken === "user_suspended") {
      const user = await ctx.db.get(flag.flaggedUserId);
      if (user) {
        await ctx.db.patch(flag.flaggedUserId, {
          status: "suspended",
          suspendedBy: args.adminUserId,
          suspendedAt: now,
          suspendedReason: "Moderation violation: " + flag.detectedKeywords.join(", "),
        });
      }
    }

    // TODO: Create audit log entry
    // TODO: Send notification to flagged user if warning/suspension

    return args.flagId;
  },
});

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getWarningMessage(
  keywords: Array<{ keyword: string; category: string; severity: string }>,
  language: string
): string {
  if (language === "ja") {
    return `このメッセージには禁止されている内容が含まれています。本サービスは不動産の売買・仲介・交渉を行いません。`;
  }

  return `This message contains prohibited content. This service does not facilitate real estate sales, brokerage, or price negotiation.`;
}
