import type { Metadata } from "next";

const desc = "Last one standing wins. How long can you survive the World Cup trivia gauntlet?";

export const metadata: Metadata = {
  title: "World Cup Killer",
  description: "Outlast everyone in this World Cup trivia showdown. One wrong answer and you're out. Can you survive?",
  openGraph: { title: "World Cup Killer", description: desc, type: "website" },
  twitter: { card: "summary_large_image", title: "World Cup Killer", description: desc },
};

export default function WorldCupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
