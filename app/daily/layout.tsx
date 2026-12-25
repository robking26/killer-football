import type { Metadata } from "next";

// Visible brand is "Football Killer" everywhere. "Premier League" stays only in
// the search description/keywords (SERP text, not on-page branding) for ranking.
const TITLE = "Football Killer — The Daily Football Trivia Challenge";
const DESC =
  "The free daily football trivia challenge. 10 clues, 3 lives, one shot — the same Premier League puzzle for everyone, every day. How many can you survive? Build your streak and share your score.";
const SOCIAL = "One football puzzle a day, the same for everyone. 10 clues, 3 lives — how far can you survive? Build your streak.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/" },
  keywords: [
    "daily football quiz",
    "premier league trivia",
    "daily football challenge",
    "football quiz",
    "name the player",
    "football killer",
    "daily trivia game",
  ],
  openGraph: {
    title: TITLE,
    description: SOCIAL,
    type: "website",
    url: "/",
    siteName: "Football Killer",
    images: ["/og-football.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: SOCIAL,
    images: ["/og-football.png"],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Game",
  name: "Football Killer — The Daily Football Challenge",
  url: "https://www.footballkiller.com/",
  description: DESC,
  genre: "Trivia",
  gamePlatform: "Web browser",
  applicationCategory: "GameApplication",
  operatingSystem: "Any",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
};

export default function DailyLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      {children}
    </>
  );
}
