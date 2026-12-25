import type { Metadata } from "next";

const TITLE = "Football Killer — Daily Premier League Trivia Challenge";
const DESC =
  "The daily Premier League trivia challenge. 10 clues, 3 lives, one shot — the same puzzle for everyone, every day. How many can you survive? Play free, build your streak and share your score.";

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
    "prem killer",
    "daily trivia game",
  ],
  openGraph: {
    title: TITLE,
    description:
      "One Premier League puzzle a day, the same for everyone. 10 clues, 3 lives. How far can you survive? Build your streak.",
    type: "website",
    url: "/",
    siteName: "Football Killer",
    images: ["/og-prem.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: "One Premier League puzzle a day, the same for everyone. 10 clues, 3 lives — how far can you survive?",
    images: ["/og-prem.png"],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Game",
  name: "Football Killer — Daily Premier League Challenge",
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
