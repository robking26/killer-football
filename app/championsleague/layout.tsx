import type { Metadata } from "next";

const desc = "Last one standing wins. How long can you survive the Champions League trivia gauntlet?";

export const metadata: Metadata = {
  title: "Champions League Killer",
  description: desc,
  robots: { index: false, follow: false }, // preview — not yet public
  openGraph: { title: "Champions League Killer", description: desc, type: "website" },
  twitter: { card: "summary_large_image", title: "Champions League Killer", description: desc },
};

export default function ChampionsLeagueLayout({ children }: { children: React.ReactNode }) {
  return children;
}
