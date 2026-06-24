import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import VisitTracker from "./killer/components/VisitTracker";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.footballkiller.com"),
  title: "Football Killer — Ball Knowledge, Last Man Standing",
  description: "Football Killer: test your ball knowledge and be the last man standing. Premier League, World Cup & Champions League packs. One wrong answer and you're out.",
  openGraph: { title: "Football Killer", description: "Ball Knowledge · Last Man Standing. Premier League, World Cup & Champions League trivia packs.", type: "website", images: ["/og-prem.png"] },
  twitter: { card: "summary_large_image", title: "Football Killer", description: "Ball Knowledge · Last Man Standing. Pick a pack, outlast everyone.", images: ["/og-prem.png"] },
  // Stop iOS Safari auto-linking numbers/dates/etc. in the page text — that
  // mutates the server HTML before React hydrates and crashes on iPhone only.
  formatDetection: { telephone: false, date: false, address: false, email: false },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  interactiveWidget: "resizes-visual",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <main>{children}</main>
        </AuthProvider>
        <VisitTracker />
        <Analytics />
      </body>
    </html>
  );
}
