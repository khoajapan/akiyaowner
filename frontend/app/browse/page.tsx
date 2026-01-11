"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useState } from "react";

export default function BrowsePage() {
  const [prefectureFilter, setPrefectureFilter] = useState<string | undefined>();
  const [propertyTypeFilter, setPropertyTypeFilter] = useState<string | undefined>();

  const profiles = useQuery(api.ownerProfiles.getPublishedProfiles, {
    prefecture: prefectureFilter,
    propertyType: propertyTypeFilter,
  });

  const availabilityColors = {
    open: "bg-green-100 text-green-800",
    limited: "bg-yellow-100 text-yellow-800",
    closed: "bg-gray-100 text-gray-800",
  };

  const availabilityLabels = {
    open: "Open to Conversations",
    limited: "Limited Availability",
    closed: "Not Accepting Requests",
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Browse Owner Profiles</h1>
          <p className="text-gray-600">
            These are availability profiles, not property listings. Connect with homeowners open to conversation.
          </p>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border p-4 mb-6">
          <h2 className="font-semibold mb-3">Filters</h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-2">Prefecture</label>
              <select
                className="w-full border rounded-md px-3 py-2"
                value={prefectureFilter || ""}
                onChange={(e) => setPrefectureFilter(e.target.value || undefined)}
              >
                <option value="">All Prefectures</option>
                <option value="長野県">長野県 (Nagano)</option>
                <option value="北海道">北海道 (Hokkaido)</option>
                <option value="岡山県">岡山県 (Okayama)</option>
                <option value="広島県">広島県 (Hiroshima)</option>
                <option value="山梨県">山梨県 (Yamanashi)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Property Type</label>
              <select
                className="w-full border rounded-md px-3 py-2"
                value={propertyTypeFilter || ""}
                onChange={(e) => setPropertyTypeFilter(e.target.value || undefined)}
              >
                <option value="">All Types</option>
                <option value="Traditional house">Traditional house</option>
                <option value="Farm">Farm</option>
                <option value="Mountain villa">Mountain villa</option>
                <option value="Countryside home">Countryside home</option>
              </select>
            </div>
            <div className="flex items-end">
              <Button
                variant="outline"
                onClick={() => {
                  setPrefectureFilter(undefined);
                  setPropertyTypeFilter(undefined);
                }}
              >
                Clear Filters
              </Button>
            </div>
          </div>
        </div>

        {/* Profiles Grid */}
        {profiles === undefined ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading profiles...</p>
          </div>
        ) : profiles.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg border">
            <p className="text-gray-600">No profiles found matching your filters.</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {profiles.map((profile) => (
              <Card key={profile._id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between mb-2">
                    <CardTitle className="text-xl">{profile.displayName}</CardTitle>
                    <Badge className={availabilityColors[profile.availabilityStatus]}>
                      {availabilityLabels[profile.availabilityStatus]}
                    </Badge>
                  </div>
                  <CardDescription>
                    {profile.prefecture} {profile.city && `· ${profile.city}`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm font-medium text-gray-700">Property Type</p>
                      <p className="text-sm">
                        {profile.propertyType} ({profile.propertyTypeJa})
                      </p>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-700 mb-1">Introduction</p>
                      <p className="text-sm text-gray-600 line-clamp-3">{profile.introduction}</p>
                      {profile.introductionTranslated && (
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                          {profile.introductionTranslated}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2 text-xs text-gray-500">
                      <span>{profile.chatRequestCount} requests</span>
                      <span>·</span>
                      <span>{profile.activeChatCount} active chats</span>
                    </div>
                    <Link href={`/profile/${profile._id}`}>
                      <Button className="w-full mt-2">
                        View Profile & Request Chat
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Subscription Notice */}
        <div className="mt-8 bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="font-semibold text-blue-900 mb-2">Active Subscription Required</h3>
          <p className="text-sm text-blue-800 mb-3">
            To request chat access with owners, you need an active subscription (¥9,800/month).
            This grants you unlimited chat requests and real-time translated conversations.
          </p>
          <Link href="/subscribe">
            <Button>Subscribe Now</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
