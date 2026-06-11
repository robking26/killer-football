import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Prem Killer — Premier League last-man-standing trivia",
  description:
    "Up to 8 players, 3 lives each. Answer a Premier League trivia question on your turn — wrong answer or timeout costs a life. Last one standing wins. Join with a 4-letter code.",
  openGraph: {
    title: "Prem Killer — last man standing",
    description:
      "Up to 8 players, 3 lives each. Answer PL trivia on your turn — last one standing wins. Join with a 4-letter code.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Prem Killer — last man standing",
    description: "Up to 8 players, 3 lives each. Last one standing wins.",
  },
};

export default function KillerLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
