import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";

/**
 * Messages
 *
 * Handles real-time chat messages with translation and moderation.
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get messages for a chat room (with pagination)
 */
export const getMessages = query({
  args: {
    roomId: v.id("chatRooms"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { roomId, paginationOpts }) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_room", (q) => q.eq("chatRoomId", roomId))
      .order("desc") // Most recent first
      .filter((q) => q.eq(q.field("deletedAt"), undefined)) // Exclude deleted
      .paginate(paginationOpts);
  },
});

/**
 * Get a single message by ID
 */
export const getMessageById = query({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get(messageId);
    return message;
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Send a message (with pre-moderation check)
 */
export const sendMessage = mutation({
  args: {
    roomId: v.id("chatRooms"),
    senderId: v.id("users"),
    text: v.string(),
    language: v.union(v.literal("ja"), v.literal("en")),
  },
  handler: async (ctx, { roomId, senderId, text, language }) => {
    // Validate room access
    const room = await ctx.db.get(roomId);
    if (!room) {
      throw new Error("Chat room not found");
    }

    if (room.status !== "active") {
      throw new Error("Chat room is not active");
    }

    if (room.ownerId !== senderId && room.buyerId !== senderId) {
      throw new Error("Not a participant in this chat");
    }

    if (room.isLockedByAdmin) {
      throw new Error("Chat room is locked by admin");
    }

    // Validate sender
    const sender = await ctx.db.get(senderId);
    if (!sender) {
      throw new Error("Sender not found");
    }

    if (sender.status === "suspended" || sender.status === "banned") {
      throw new Error("Your account is suspended");
    }

    // If buyer, verify subscription
    if (room.buyerId === senderId) {
      if (
        !sender.buyerProfile ||
        sender.buyerProfile.subscriptionStatus !== "active"
      ) {
        throw new Error("Active subscription required");
      }
    }

    // Validate message text
    if (text.trim().length === 0) {
      throw new Error("Message cannot be empty");
    }

    if (text.length > 2000) {
      throw new Error("Message too long (max 2000 characters)");
    }

    const now = Date.now();

    // Create message
    const messageId = await ctx.db.insert("messages", {
      chatRoomId: roomId,
      senderId,
      originalText: text,
      originalLanguage: language,
      translationStatus: "pending",
      moderationStatus: "clean", // Will be updated by moderation check
      showedWarningToSender: false,
      readByOwner: room.ownerId === senderId,
      readByBuyer: room.buyerId === senderId,
      createdAt: now,
    });

    // Update room's last message timestamp
    await ctx.db.patch(roomId, {
      lastMessageAt: now,
    });

    // TODO: Schedule translation job (internal mutation)
    // TODO: Schedule moderation check (internal mutation)

    return messageId;
  },
});

/**
 * Mark messages as read
 */
export const markAsRead = mutation({
  args: {
    roomId: v.id("chatRooms"),
    userId: v.id("users"),
  },
  handler: async (ctx, { roomId, userId }) => {
    const room = await ctx.db.get(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    const isOwner = room.ownerId === userId;
    const isBuyer = room.buyerId === userId;

    if (!isOwner && !isBuyer) {
      throw new Error("Not authorized");
    }

    // Get unread messages
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_room", (q) => q.eq("chatRoomId", roomId))
      .filter((q) =>
        isOwner
          ? q.eq(q.field("readByOwner"), false)
          : q.eq(q.field("readByBuyer"), false)
      )
      .collect();

    const now = Date.now();

    // Mark as read
    for (const message of messages) {
      await ctx.db.patch(message._id, {
        ...(isOwner ? { readByOwner: true } : { readByBuyer: true }),
        readAt: now,
      });
    }

    return messages.length;
  },
});

/**
 * Edit a message (within 5 minutes)
 */
export const editMessage = mutation({
  args: {
    messageId: v.id("messages"),
    userId: v.id("users"),
    newText: v.string(),
  },
  handler: async (ctx, { messageId, userId, newText }) => {
    const message = await ctx.db.get(messageId);
    if (!message) {
      throw new Error("Message not found");
    }

    // Verify sender
    if (message.senderId !== userId) {
      throw new Error("Can only edit your own messages");
    }

    // Check if message is deleted
    if (message.deletedAt) {
      throw new Error("Cannot edit deleted message");
    }

    // Check 5 minute window
    const fiveMinutes = 5 * 60 * 1000;
    if (Date.now() - message.createdAt > fiveMinutes) {
      throw new Error("Can only edit within 5 minutes of sending");
    }

    // Validate new text
    if (newText.trim().length === 0) {
      throw new Error("Message cannot be empty");
    }

    if (newText.length > 2000) {
      throw new Error("Message too long (max 2000 characters)");
    }

    await ctx.db.patch(messageId, {
      originalText: newText,
      editedAt: Date.now(),
      translationStatus: "pending", // Need to re-translate
      translatedText: undefined,
    });

    // TODO: Schedule re-translation
    // TODO: Re-run moderation check

    return messageId;
  },
});

/**
 * Delete a message (soft delete)
 */
export const deleteMessage = mutation({
  args: {
    messageId: v.id("messages"),
    userId: v.id("users"),
  },
  handler: async (ctx, { messageId, userId }) => {
    const message = await ctx.db.get(messageId);
    if (!message) {
      throw new Error("Message not found");
    }

    // User can only delete their own messages
    // Admin can delete any message (checked in admin functions)
    if (message.senderId !== userId) {
      const user = await ctx.db.get(userId);
      if (!user || user.role !== "admin") {
        throw new Error("Can only delete your own messages");
      }
    }

    await ctx.db.patch(messageId, {
      deletedAt: Date.now(),
      deletedBy: userId,
    });

    return messageId;
  },
});

// ============================================================
// INTERNAL MUTATIONS (Called by scheduled jobs)
// ============================================================

/**
 * Update message translation (called by translation service)
 */
export const updateTranslation = internalMutation({
  args: {
    messageId: v.id("messages"),
    translatedText: v.string(),
    translationLanguage: v.union(v.literal("ja"), v.literal("en")),
    status: v.union(v.literal("completed"), v.literal("failed")),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { messageId, ...updates } = args;

    await ctx.db.patch(messageId, {
      translatedText: updates.translatedText,
      translationLanguage: updates.translationLanguage,
      translationStatus: updates.status,
      translationError: updates.error,
    });

    return messageId;
  },
});

/**
 * Update message moderation status (called by moderation service)
 */
export const updateModeration = internalMutation({
  args: {
    messageId: v.id("messages"),
    moderationStatus: v.union(
      v.literal("clean"),
      v.literal("flagged"),
      v.literal("blocked")
    ),
    detectedKeywords: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { messageId, moderationStatus, detectedKeywords }) => {
    const message = await ctx.db.get(messageId);
    if (!message) {
      throw new Error("Message not found");
    }

    await ctx.db.patch(messageId, {
      moderationStatus,
      detectedKeywords,
    });

    // If flagged, create moderation flag and update room
    if (moderationStatus === "flagged" && detectedKeywords && detectedKeywords.length > 0) {
      // Determine severity based on keywords
      const severity = "medium"; // TODO: Calculate from keyword severity

      // Create moderation flag
      await ctx.db.insert("moderationFlags", {
        messageId,
        chatRoomId: message.chatRoomId,
        flaggedUserId: message.senderId,
        flagType: "keyword_match",
        detectedKeywords,
        severity,
        reviewStatus: "pending",
        createdAt: Date.now(),
      });

      // Update chat room moderation status
      const room = await ctx.db.get(message.chatRoomId);
      if (room) {
        await ctx.db.patch(message.chatRoomId, {
          hasModerationFlags: true,
          moderationFlagCount: room.moderationFlagCount + 1,
        });
      }

      // TODO: Create admin notification
    }

    return messageId;
  },
});

/**
 * Get unread message count for a user
 */
export const getUnreadCount = query({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user) {
      return 0;
    }

    const isOwner = user.role === "owner";
    const isBuyer = user.role === "buyer";

    if (!isOwner && !isBuyer) {
      return 0;
    }

    // Get all active rooms for user
    const rooms = await ctx.db
      .query("chatRooms")
      .withIndex(isOwner ? "by_owner" : "by_buyer")
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();

    let totalUnread = 0;

    for (const room of rooms) {
      if ((isOwner && room.ownerId === userId) || (isBuyer && room.buyerId === userId)) {
        const unreadMessages = await ctx.db
          .query("messages")
          .withIndex("by_room", (q) => q.eq("chatRoomId", room._id))
          .filter((q) =>
            q.and(
              isOwner
                ? q.eq(q.field("readByOwner"), false)
                : q.eq(q.field("readByBuyer"), false),
              q.neq(q.field("senderId"), userId), // Don't count own messages
              q.eq(q.field("deletedAt"), undefined) // Don't count deleted
            )
          )
          .collect();

        totalUnread += unreadMessages.length;
      }
    }

    return totalUnread;
  },
});
