"use client";
import { useEffect } from "react";
import { trackVisit } from "@/lib/track";

// Records a unique active user once per page load (anonymous device id).
// The private /dashboard isn't real player traffic, so it's excluded.
export default function VisitTracker() {
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/dashboard")) return;
    trackVisit();
  }, []);
  return null;
}
