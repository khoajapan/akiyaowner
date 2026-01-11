"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

export default function CreateProfilePage() {
  const router = useRouter();
  const createProfile = useMutation(api.ownerProfiles.createProfile);

  const [formData, setFormData] = useState({
    displayName: "",
    prefecture: "長野県",
    city: "",
    propertyType: "Traditional house",
    propertyTypeJa: "古民家",
    introduction: "",
    introductionTranslated: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mock user ID - in production, get from auth context
  const userId = "k973g55c1eqwrvjthsas8e6w9h7z0h28" as any; // Test owner ID from seed

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await createProfile({
        userId,
        displayName: formData.displayName,
        prefecture: formData.prefecture,
        city: formData.city || undefined,
        propertyType: formData.propertyType,
        propertyTypeJa: formData.propertyTypeJa,
        photos: [], // TODO: Implement photo upload
        introduction: formData.introduction,
        introductionTranslated: formData.introductionTranslated || undefined,
      });

      router.push("/owner/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create profile");
      setIsSubmitting(false);
    }
  };

  const propertyTypes = [
    { en: "Traditional house", ja: "古民家" },
    { en: "Farm", ja: "農家" },
    { en: "Mountain villa", ja: "山荘" },
    { en: "Countryside home", ja: "田舎の家" },
  ];

  const prefectures = [
    "長野県", "北海道", "岡山県", "広島県", "山梨県",
    "静岡県", "福岡県", "熊本県", "新潟県", "岐阜県"
  ];

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-3xl mx-auto px-4">
        <Card>
          <CardHeader>
            <CardTitle>Create Your Owner Profile</CardTitle>
            <CardDescription>
              This is NOT a property listing. Create an availability profile to signal your openness to conversation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Display Name */}
              <div>
                <Label htmlFor="displayName">Display Name *</Label>
                <Input
                  id="displayName"
                  value={formData.displayName}
                  onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                  placeholder="e.g., Nagano Homeowner"
                  required
                  maxLength={50}
                />
                <p className="text-xs text-gray-500 mt-1">How you'll appear to buyers (max 50 characters)</p>
              </div>

              {/* Prefecture */}
              <div>
                <Label htmlFor="prefecture">Prefecture *</Label>
                <select
                  id="prefecture"
                  className="w-full border rounded-md px-3 py-2"
                  value={formData.prefecture}
                  onChange={(e) => setFormData({ ...formData, prefecture: e.target.value })}
                  required
                >
                  {prefectures.map((pref) => (
                    <option key={pref} value={pref}>{pref}</option>
                  ))}
                </select>
              </div>

              {/* City (Optional) */}
              <div>
                <Label htmlFor="city">City/Town (Optional)</Label>
                <Input
                  id="city"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  placeholder="e.g., Matsumoto"
                  maxLength={50}
                />
                <p className="text-xs text-gray-500 mt-1">General area only - no exact address</p>
              </div>

              {/* Property Type */}
              <div>
                <Label htmlFor="propertyType">Property Type *</Label>
                <select
                  id="propertyType"
                  className="w-full border rounded-md px-3 py-2"
                  value={formData.propertyType}
                  onChange={(e) => {
                    const selected = propertyTypes.find(t => t.en === e.target.value);
                    if (selected) {
                      setFormData({
                        ...formData,
                        propertyType: selected.en,
                        propertyTypeJa: selected.ja,
                      });
                    }
                  }}
                  required
                >
                  {propertyTypes.map((type) => (
                    <option key={type.en} value={type.en}>
                      {type.en} ({type.ja})
                    </option>
                  ))}
                </select>
              </div>

              {/* Introduction */}
              <div>
                <Label htmlFor="introduction">Introduction *</Label>
                <Textarea
                  id="introduction"
                  value={formData.introduction}
                  onChange={(e) => setFormData({ ...formData, introduction: e.target.value })}
                  placeholder="Brief introduction about yourself and your openness to conversation (max 200 characters)"
                  required
                  maxLength={200}
                  rows={4}
                />
                <p className="text-xs text-gray-500 mt-1">
                  {formData.introduction.length}/200 characters
                </p>
              </div>

              {/* Introduction Translation (Optional) */}
              <div>
                <Label htmlFor="introductionTranslated">English Translation (Optional)</Label>
                <Textarea
                  id="introductionTranslated"
                  value={formData.introductionTranslated}
                  onChange={(e) => setFormData({ ...formData, introductionTranslated: e.target.value })}
                  placeholder="English translation of your introduction"
                  maxLength={200}
                  rows={3}
                />
              </div>

              {/* Legal Notice */}
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <h4 className="font-semibold text-yellow-900 mb-2">Important Legal Notice</h4>
                <ul className="text-sm text-yellow-800 space-y-1 list-disc pl-5">
                  <li>This is NOT a property listing</li>
                  <li>Do NOT include pricing information</li>
                  <li>Do NOT include exact addresses</li>
                  <li>Do NOT make sales pitches</li>
                  <li>Focus on your availability for conversation only</li>
                </ul>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-800">
                  {error}
                </div>
              )}

              <div className="flex gap-3">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting ? "Creating..." : "Create Profile (Submit for Approval)"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </div>

              <p className="text-xs text-gray-500 text-center">
                Your profile will be reviewed by admin before being published
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
