import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { paginationOptsValidator } from "convex/server";

/**
 * Chat Rooms
 *
 * Manages 1:1 chat rooms between owners and buyers.
 * Created when owner approves a chat request.
 */

// ============================================================
// QUERIES
// ============================================================

/**
 * Get all chat rooms for a user (owner or buyer)
 */
export const getUserChatRooms = query({
  args: {
    userId: v.id("users"),
    status: v.optional(
      v.union(
        v.literal("active"),
        v.literal("archived_by_owner"),
        v.literal("archived_by_buyer"),
        v.literal("archived_by_both"),
        v.literal("closed_by_admin")
      )
    ),
  },
  handler: async (ctx, { userId, status }) => {
    // Get user to determine role
    const user = await ctx.db.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const isOwner = user.role === "owner";
    const isBuyer = user.role === "buyer";

    if (!isOwner && !isBuyer) {
      throw new Error("Only owners and buyers can have chat rooms");
    }

    // Query based on role
    let roomsQuery = ctx.db
      .query("chatRooms")
      .withIndex(isOwner ? "by_owner" : "by_buyer");

    const rooms = await roomsQuery.collect();

    // Filter by user ID and status
    let filteredRooms = rooms.filter((room) => {
      if (isOwner && room.ownerId !== userId) return false;
      if (isBuyer && room.buyerId !== userId) return false;
      if (status && room.status !== status) return false;
      return true;
    });

    // Enrich with participant info and last message
    const enrichedRooms = await Promise.all(
      filteredRooms.map(async (room) => {
        const otherUserId = isOwner ? room.buyerId : room.ownerId;
        const otherUser = await ctx.db.get(otherUserId);

        // Get last message
        const lastMessage = await ctx.db
          .query("messages")
          .withIndex("by_room", (q) => q.eq("chatRoomId", room._id))
          .order("desc")
          .first();

        // Count unread messages
        const unreadCount = await getUnreadCount(ctx, room._id, userId, isOwner);

        return {
          ...room,
          otherUser,
          lastMessage,
          unreadCount,
        };
      })
    );

    // Sort by last message time (most recent first)
    enrichedRooms.sort((a, b) => b.lastMessageAt - a.lastMessageAt);

    return enrichedRooms;
  },
});

/**
 * Get a single chat room by ID
 */
export const getChatRoomById = query({
  args: { roomId: v.id("chatRooms") },
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get(roomId);
    if (!room) {
      throw new Error("Chat room not found");
    }

    // Get participants
    const owner = await ctx.db.get(room.ownerId);
    const buyer = await ctx.db.get(room.buyerId);
    const profile = await ctx.db.get(room.ownerProfileId);

    return {
      ...room,
      owner,
      buyer,
      profile,
    };
  },
});

/**
 * Check if user has access to a chat room
 */
export const validateAccess = query({
  args: {
    roomId: v.id("chatRooms"),
    userId: v.id("users"),
  },
  handler: async (ctx, { roomId, userId }) => {
    const room = await ctx.db.get(roomId);
    if (!room) {
      return { canAccess: false, reason: "Room not found" };
    }

    // Check if user is a participant
    if (room.ownerId !== userId && room.buyerId !== userId) {
      return { canAccess: false, reason: "Not a participant" };
    }

    // Check if room is locked
    if (room.isLockedByAdmin) {
      return { canAccess: false, reason: "Room locked by admin" };
    }

    // Check room status
    if (room.status === "closed_by_admin") {
      return { canAccess: false, reason: "Room closed by admin" };
    }

    // If buyer, check subscription status
    if (room.buyerId === userId) {
      const buyer = await ctx.db.get(userId);
      if (
        !buyer?.buyerProfile ||
        buyer.buyerProfile.subscriptionStatus !== "active"
      ) {
        return { canAccess: false, reason: "Subscription required" };
      }
    }

    return { canAccess: true };
  },
});

// ============================================================
// MUTATIONS
// ============================================================

/**
 * Archive a chat room (user action)
 */
export const archiveRoom = mutation({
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
      throw new Error("Not a participant");
    }

    let newStatus = room.status;

    if (isOwner) {
      if (room.status === "active") {
        newStatus = "archived_by_owner";
      } else if (room.status === "archived_by_buyer") {
        newStatus = "archived_by_both";
      }
    } else {
      // isBuyer
      if (room.status === "active") {
        newStatus = "archived_by_buyer";
      } else if (room.status === "archived_by_owner") {
        newStatus = "archived_by_both";
      }
    }

    await ctx.db.patch(roomId, {
      status: newStatus,
      archivedAt: Date.now(),
    });

    return roomId;
  },
});

/**
 * Unarchive a chat room (user action)
 */
export const unarchiveRoom = mutation({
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
      throw new Error("Not a participant");
    }

    let newStatus = room.status;

    if (isOwner) {
      if (room.status === "archived_by_owner") {
        newStatus = "active";
      } else if (room.status === "archived_by_both") {
        newStatus = "archived_by_buyer";
      }
    } else {
      // isBuyer
      if (room.status === "archived_by_buyer") {
        newStatus = "active";
      } else if (room.status === "archived_by_both") {
        newStatus = "archived_by_owner";
      }
    }

    await ctx.db.patch(roomId, {
      status: newStatus,
    });

    return roomId;
  },
});

/**
 * Lock/unlock a chat room (admin action)
 */
export const toggleLock = mutation({
  args: {
    roomId: v.id("chatRooms"),
    adminUserId: v.id("users"),
    lock: v.boolean(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { roomId, adminUserId, lock, reason }) => {
    // Verify admin
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const room = await ctx.db.get(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    await ctx.db.patch(roomId, {
      isLockedByAdmin: lock,
      lockedReason: lock ? reason : undefined,
      lockedBy: lock ? adminUserId : undefined,
      lockedAt: lock ? Date.now() : undefined,
    });

    // TODO: Create audit log entry
    // TODO: Notify participants

    return roomId;
  },
});

/**
 * Close a chat room (admin action)
 */
export const closeRoom = mutation({
  args: {
    roomId: v.id("chatRooms"),
    adminUserId: v.id("users"),
    reason: v.string(),
  },
  handler: async (ctx, { roomId, adminUserId, reason }) => {
    // Verify admin
    const admin = await ctx.db.get(adminUserId);
    if (!admin || admin.role !== "admin") {
      throw new Error("Unauthorized: Admin only");
    }

    const room = await ctx.db.get(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    await ctx.db.patch(roomId, {
      status: "closed_by_admin",
      isLockedByAdmin: true,
      lockedReason: reason,
      lockedBy: adminUserId,
      lockedAt: Date.now(),
      archivedAt: Date.now(),
    });

    // Decrement profile's active chat count
    const profile = await ctx.db.get(room.ownerProfileId);
    if (profile) {
      await ctx.db.patch(room.ownerProfileId, {
        activeChatCount: Math.max(0, profile.activeChatCount - 1),
      });
    }

    // TODO: Create audit log entry
    // TODO: Notify participants

    return roomId;
  },
});

/**
 * Update last message timestamp
 */
export const updateLastMessage = mutation({
  args: {
    roomId: v.id("chatRooms"),
    timestamp: v.number(),
  },
  handler: async (ctx, { roomId, timestamp }) => {
    await ctx.db.patch(roomId, {
      lastMessageAt: timestamp,
    });
  },
});

/**
 * Increment moderation flag count
 */
export const incrementModerationFlags = mutation({
  args: { roomId: v.id("chatRooms") },
  handler: async (ctx, { roomId }) => {
    const room = await ctx.db.get(roomId);
    if (!room) {
      throw new Error("Room not found");
    }

    await ctx.db.patch(roomId, {
      hasModerationFlags: true,
      moderationFlagCount: room.moderationFlagCount + 1,
    });
  },
});

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Count unread messages for a user in a room
 */
async function getUnreadCount(
  ctx: any,
  roomId: any,
  userId: any,
  isOwner: boolean
): Promise<number> {
  const messages = await ctx.db
    .query("messages")
    .withIndex("by_room", (q: any) => q.eq("chatRoomId", roomId))
    .filter((q: any) =>
      isOwner
        ? q.eq(q.field("readByOwner"), false)
        : q.eq(q.field("readByBuyer"), false)
    )
    .collect();

  // Don't count messages sent by the user themselves
  return messages.filter((m: any) => m.senderId !== userId).length;
}
