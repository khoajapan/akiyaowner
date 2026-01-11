import { mutation } from "./_generated/server";

/**
 * Seed Script
 *
 * Initializes the database with required data:
 * - Admin user
 * - Moderation keywords (English + Japanese)
 * - Test users and profiles
 *
 * Run with: npx convex run seed:seedAll
 */

export const seedAll = mutation({
  args: {},
  handler: async (ctx) => {
    console.log("🌱 Starting database seed...");

    // 1. Create admin user
    const adminId = await seedAdminUser(ctx);
    console.log(`✅ Created admin user: ${adminId}`);

    // 2. Seed moderation keywords
    const keywordCount = await seedModerationKeywords(ctx, adminId);
    console.log(`✅ Created ${keywordCount} moderation keywords`);

    // 3. Seed test owner
    const ownerId = await seedTestOwner(ctx);
    console.log(`✅ Created test owner: ${ownerId}`);

    // 4. Seed test buyer
    const buyerId = await seedTestBuyer(ctx);
    console.log(`✅ Created test buyer: ${buyerId}`);

    // 5. Seed test owner profile
    const profileId = await seedTestOwnerProfile(ctx, ownerId);
    console.log(`✅ Created test owner profile: ${profileId}`);

    console.log("🎉 Database seeding complete!");

    return {
      adminId,
      ownerId,
      buyerId,
      profileId,
      keywordCount,
    };
  },
});

/**
 * Seed admin user
 */
async function seedAdminUser(ctx: any) {
  // Check if admin already exists
  const existing = await ctx.db
    .query("users")
    .withIndex("by_email", (q: any) => q.eq("email", "admin@akiyaowner.com"))
    .first();

  if (existing) {
    console.log("Admin user already exists, skipping...");
    return existing._id;
  }

  const now = Date.now();

  const adminId = await ctx.db.insert("users", {
    role: "admin",
    email: "admin@akiyaowner.com",
    displayName: "Admin User",
    preferredLanguage: "en",
    status: "active",
    createdAt: now,
    lastActiveAt: now,
  });

  return adminId;
}

/**
 * Seed moderation keywords
 */
async function seedModerationKeywords(ctx: any, adminId: any) {
  const keywords = [
    // English - Price Negotiation
    { keyword: "price", lang: "en", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "cost", lang: "en", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "discount", lang: "en", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "how much", lang: "en", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "negotiate", lang: "en", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "offer", lang: "en", category: "price_negotiation", severity: "medium", type: "contains" },
    { keyword: "cheaper", lang: "en", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "$", lang: "en", category: "price_negotiation", severity: "medium", type: "contains" },
    { keyword: "¥", lang: "en", category: "price_negotiation", severity: "medium", type: "contains" },

    // English - Broker Reference
    { keyword: "agent", lang: "en", category: "broker_reference", severity: "medium", type: "contains" },
    { keyword: "realtor", lang: "en", category: "broker_reference", severity: "medium", type: "contains" },
    { keyword: "broker", lang: "en", category: "broker_reference", severity: "high", type: "contains" },
    { keyword: "commission", lang: "en", category: "broker_reference", severity: "high", type: "contains" },
    { keyword: "listing", lang: "en", category: "broker_reference", severity: "medium", type: "contains" },

    // English - Off-Platform
    { keyword: "whatsapp", lang: "en", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "wechat", lang: "en", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "direct payment", lang: "en", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "wire transfer", lang: "en", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "bank account", lang: "en", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "paypal", lang: "en", category: "off_platform", severity: "medium", type: "contains" },

    // English - Personal Info
    { keyword: "phone number", lang: "en", category: "personal_info", severity: "medium", type: "contains" },
    { keyword: "call me", lang: "en", category: "personal_info", severity: "medium", type: "contains" },
    { keyword: "my email", lang: "en", category: "personal_info", severity: "medium", type: "contains" },

    // Japanese - Price Negotiation (値段交渉)
    { keyword: "値段", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "価格", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "いくら", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "安く", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "割引", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "交渉", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },
    { keyword: "値下げ", lang: "ja", category: "price_negotiation", severity: "high", type: "contains" },

    // Japanese - Broker Reference (仲介業者)
    { keyword: "仲介", lang: "ja", category: "broker_reference", severity: "high", type: "contains" },
    { keyword: "不動産業者", lang: "ja", category: "broker_reference", severity: "medium", type: "contains" },
    { keyword: "エージェント", lang: "ja", category: "broker_reference", severity: "medium", type: "contains" },
    { keyword: "手数料", lang: "ja", category: "broker_reference", severity: "high", type: "contains" },

    // Japanese - Off-Platform (プラットフォーム外)
    { keyword: "直接支払い", lang: "ja", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "銀行口座", lang: "ja", category: "off_platform", severity: "high", type: "contains" },
    { keyword: "ライン交換", lang: "ja", category: "off_platform", severity: "high", type: "contains" },

    // Japanese - Personal Info (個人情報)
    { keyword: "電話番号", lang: "ja", category: "personal_info", severity: "medium", type: "contains" },
    { keyword: "メールアドレス", lang: "ja", category: "personal_info", severity: "medium", type: "contains" },
    { keyword: "連絡先", lang: "ja", category: "personal_info", severity: "medium", type: "contains" },
  ];

  let count = 0;
  const now = Date.now();

  for (const kw of keywords) {
    // Check if keyword already exists
    const existing = await ctx.db
      .query("moderationKeywords")
      .withIndex("by_language", (q: any) =>
        q.eq("language", kw.lang).eq("isActive", true)
      )
      .filter((q: any) => q.eq(q.field("keyword"), kw.keyword))
      .first();

    if (!existing) {
      await ctx.db.insert("moderationKeywords", {
        keyword: kw.keyword,
        language: kw.lang,
        category: kw.category,
        severity: kw.severity,
        matchType: kw.type,
        isActive: true,
        addedBy: adminId,
        addedAt: now,
      });
      count++;
    }
  }

  return count;
}

/**
 * Seed test owner user
 */
async function seedTestOwner(ctx: any) {
  // Check if already exists
  const existing = await ctx.db
    .query("users")
    .withIndex("by_lineUserId", (q: any) => q.eq("lineUserId", "test_line_owner_123"))
    .first();

  if (existing) {
    console.log("Test owner already exists, skipping...");
    return existing._id;
  }

  const now = Date.now();

  const ownerId = await ctx.db.insert("users", {
    role: "owner",
    lineUserId: "test_line_owner_123",
    displayName: "山田太郎 (Test Owner)",
    preferredLanguage: "ja",
    status: "active",
    ownerProfile: {
      isApproved: true,
      approvedAt: now,
    },
    createdAt: now,
    lastActiveAt: now,
  });

  return ownerId;
}

/**
 * Seed test buyer user
 */
async function seedTestBuyer(ctx: any) {
  // Check if already exists
  const existing = await ctx.db
    .query("users")
    .withIndex("by_email", (q: any) => q.eq("email", "buyer@test.com"))
    .first();

  if (existing) {
    console.log("Test buyer already exists, skipping...");
    return existing._id;
  }

  const now = Date.now();

  const buyerId = await ctx.db.insert("users", {
    role: "buyer",
    email: "buyer@test.com",
    displayName: "John Smith (Test Buyer)",
    preferredLanguage: "en",
    status: "active",
    buyerProfile: {
      subscriptionStatus: "active",
      stripeCustomerId: "cus_test_123",
      stripeSubscriptionId: "sub_test_123",
      subscriptionStartedAt: now,
      subscriptionEndsAt: now + 30 * 24 * 60 * 60 * 1000, // 30 days
    },
    createdAt: now,
    lastActiveAt: now,
  });

  return buyerId;
}

/**
 * Seed test owner profile
 */
async function seedTestOwnerProfile(ctx: any, ownerId: any) {
  // Check if already exists
  const existing = await ctx.db
    .query("ownerProfiles")
    .withIndex("by_user", (q: any) => q.eq("userId", ownerId))
    .first();

  if (existing) {
    console.log("Test owner profile already exists, skipping...");
    return existing._id;
  }

  const now = Date.now();

  const profileId = await ctx.db.insert("ownerProfiles", {
    userId: ownerId,
    displayName: "長野の空き家オーナー",
    prefecture: "長野県",
    city: "松本市",
    propertyType: "Traditional house",
    propertyTypeJa: "古民家",
    photos: [
      "https://placehold.co/600x400/e3f2fd/1976d2?text=Traditional+House+1",
      "https://placehold.co/600x400/e8f5e9/4caf50?text=Traditional+House+2",
      "https://placehold.co/600x400/fff3e0/ff9800?text=Traditional+House+3",
    ],
    introduction: "祖父母から受け継いだ古民家です。真剣な購入者との会話を歓迎します。",
    introductionTranslated: "I inherited this traditional house from my grandparents. I welcome conversations with serious buyers.",
    availabilityStatus: "open",
    isPublished: true,
    isApproved: true,
    approvedAt: now,
    chatRequestCount: 0,
    activeChatCount: 0,
    createdAt: now,
    updatedAt: now,
    lastPublishedAt: now,
  });

  return profileId;
}

/**
 * Clear all data (for testing)
 * WARNING: This deletes everything!
 */
export const clearAll = mutation({
  args: {},
  handler: async (ctx) => {
    console.log("⚠️  Clearing all data...");

    const tables = [
      "users",
      "ownerProfiles",
      "chatAccessRequests",
      "chatRooms",
      "messages",
      "moderationFlags",
      "moderationKeywords",
      "auditLogs",
      "subscriptionEvents",
      "adminNotifications",
    ] as const;

    for (const table of tables) {
      const records = await ctx.db.query(table as any).collect();
      for (const record of records) {
        await ctx.db.delete(record._id);
      }
      console.log(`  Deleted ${records.length} records from ${table}`);
    }

    console.log("✅ All data cleared");
    return { success: true };
  },
});
