import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.footballkiller.com"),
  title: "Prem Killer",
  description: "Outlast everyone in this Premier League trivia showdown. One wrong answer and you're out. Can you survive?",
  openGraph: { title: "Prem Killer", description: "Last one standing wins. How long can you survive the Premier League trivia gauntlet?", type: "website", images: ["/og-prem.png"] },
  twitter: { card: "summary_large_image", title: "Prem Killer", description: "Last one standing wins. How long can you survive the Premier League trivia gauntlet?", images: ["/og-prem.png"] },
  // Stop iOS Safari auto-linking numbers/dates/etc. in the page text — that
  // mutates the server HTML before React hydrates and crashes on iPhone only.
  formatDetection: { telephone: false, date: false, address: false, email: false },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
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
      </body>
    </html>
  );
}
