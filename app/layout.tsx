import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import VisitTracker from "./killer/components/VisitTracker";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.footballkiller.com"),
  title: "Football Killer — The Daily Football Trivia Challenge",
  description: "The free daily football trivia challenge. 10 clues, 3 lives, one shot — the same Premier League puzzle for everyone, every day. How many can you survive? Play free and share your score.",
  openGraph: { title: "Football Killer — The Daily Football Challenge", description: "One football puzzle a day, the same for everyone. 10 clues, 3 lives — how far can you survive?", type: "website", images: ["/og-football.png"] },
  twitter: { card: "summary_large_image", title: "Football Killer — The Daily Football Challenge", description: "One football puzzle a day, the same for everyone. 10 clues, 3 lives — how far can you survive?", images: ["/og-football.png"] },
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
        <main>{children}</main>
        <VisitTracker />
        <Analytics />
      </body>
    </html>
  );
}
