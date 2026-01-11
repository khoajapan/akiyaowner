import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="min-h-screen">
      {/* Hero Section */}
      <section className="bg-gradient-to-b from-blue-50 to-white py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl font-bold mb-6 text-gray-900">
            Connect with Japanese Akiya Owners
          </h1>
          <p className="text-xl text-gray-600 mb-4">
            空き家オーナーと外国人購入希望者をつなぐコミュニケーションプラットフォーム
          </p>
          <p className="text-lg text-gray-500 mb-8 max-w-2xl mx-auto">
            Real-time translated chat platform connecting vacant house owners in Japan with interested buyers worldwide.
            Not a real estate marketplace - we sell access to communication, not houses.
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/browse">
              <Button size="lg" className="text-lg px-8">
                Browse Owner Profiles
              </Button>
            </Link>
            <Link href="/auth/register">
              <Button size="lg" variant="outline" className="text-lg px-8">
                Register as Owner
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-16 px-4 bg-white">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">How It Works</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-blue-600">1</span>
              </div>
              <h3 className="text-xl font-semibold mb-2">Owners Create Profiles</h3>
              <p className="text-gray-600">
                Japanese homeowners create availability profiles (not property listings) signaling openness to conversation
              </p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-blue-600">2</span>
              </div>
              <h3 className="text-xl font-semibold mb-2">Buyers Request Chat</h3>
              <p className="text-gray-600">
                Interested buyers (¥9,800/month subscription) browse profiles and request chat access
              </p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-blue-600">3</span>
              </div>
              <h3 className="text-xl font-semibold mb-2">Real-time Translated Chat</h3>
              <p className="text-gray-600">
                After owner approval, communicate in real-time with automatic Japanese ↔ English translation
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Legal Notice */}
      <section className="py-12 px-4 bg-gray-50">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl font-bold mb-4 text-center">Legal Notice / 法的通知</h2>
          <div className="bg-white border rounded-lg p-6 text-sm text-gray-700 space-y-2">
            <p className="font-semibold">本サービスは宅地建物取引業法に基づく不動産仲介業ではありません。</p>
            <p>This service is NOT a real estate brokerage under Japanese Real Estate Transaction Act.</p>
            <ul className="list-disc pl-6 space-y-1 mt-4">
              <li>We sell paid access to communication between owners and buyers</li>
              <li>We do NOT list properties for sale</li>
              <li>We do NOT facilitate price negotiation (automatically moderated)</li>
              <li>We do NOT handle transactions or contracts</li>
              <li>All users must engage licensed real estate professionals for actual transactions</li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
