import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Akiya Owner Platform",
  description: "Connect with Japanese vacant house owners - Communication platform (not real estate brokerage)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <ConvexClientProvider>
          {/* Legal compliance disclaimer banner */}
          <div className="bg-yellow-50 border-b border-yellow-200 px-4 py-2 text-xs text-yellow-800 text-center">
            本サービスは不動産の売買・仲介・交渉を行いません。コミュニケーションへの有料アクセスを提供します。
            This service does NOT facilitate real estate sales, brokerage, or negotiation. We provide paid access to communication only.
          </div>
          {children}
        </ConvexClientProvider>
      </body>
    </html>
  );
}
