"use client";
// Example-questions cycle — shows the kind of question the engine asks, with a
// fade + progress dots. Variant-aware (Premier League or World Cup).
import { useEffect, useState } from "react";
import { GameVariant } from "@/lib/gameVariant";

const PL_QUESTIONS = [
  "Name an English forward with over 100 Premier League goals",
  "Name a French player with over 50 PL appearances",
  "Name a goalkeeper with over 200 PL appearances",
  "Name a Brazilian player with over 30 PL assists",
  "Name a player who scored between 10 and 30 PL goals for Liverpool",
  "Name a player with over 50 PL yellow cards who played for Arsenal",
  "Name a South American player who played for Chelsea and Liverpool",
];

const WC_QUESTIONS = [
  "Name a player who scored at the 2014 World Cup",
  "Name a player from Brazil with over 3 World Cup goals",
  "Name a player who won the World Cup with Germany",
  "Name a player who played for England at the 2018 World Cup",
  "Name a player who has appeared at over 3 World Cups",
  "Name a player who scored at both the 2010 and 2014 World Cups",
  "Name a player from Argentina who won the World Cup",
];

export default function ExampleQuestions({ variant = "pl" }: { variant?: GameVariant }) {
  const list = variant === "wc" ? WC_QUESTIONS : PL_QUESTIONS;
  const [qIdx, setQIdx] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => { setQIdx(0); }, [variant]);

  useEffect(() => {
    const t = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setQIdx((i) => (i + 1) % list.length);
        setFading(false);
      }, 300);
    }, 3400);
    return () => clearInterval(t);
  }, [list.length]);

  return (
    <div style={{
      background: "var(--surface)", border: "1px solid var(--border2)", borderRadius: 20,
      padding: "16px 18px", boxShadow: "0 8px 32px rgba(0,0,0,0.35)",
    }}>
      <div style={{ fontSize: 10, fontWeight: 800, color: "var(--accent)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 8 }}>
        Example question
      </div>
      <div style={{
        fontSize: 16, fontWeight: 700, color: "var(--text)", lineHeight: 1.4, minHeight: 44,
        opacity: fading ? 0 : 1,
        transform: fading ? "translateY(4px)" : "translateY(0)",
        transition: "opacity 0.28s ease, transform 0.28s ease",
      }}>
        {list[qIdx]}
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 12 }}>
        {list.map((_, i) => (
          <div key={i} style={{
            height: 2, borderRadius: 2, flex: 1,
            background: i === qIdx ? "var(--accent)" : "var(--border2)",
            transition: "background 0.3s",
          }} />
        ))}
      </div>
    </div>
  );
}
