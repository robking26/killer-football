"use client";
import { useEffect } from "react";
import { trackVisit, trackSessionEnd } from "@/lib/track";

// Records a unique active user once per page load (anonymous device id) and a
// session-length bucket when the page is hidden. The private /dashboard isn't
// real player traffic, so it's excluded.
export default function VisitTracker() {
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/dashboard")) return;
    trackVisit();
    const start = Date.now();
    let sent = false;
    const end = () => { if (document.visibilityState === "hidden" && !sent) { sent = true; trackSessionEnd(start); } };
    document.addEventListener("visibilitychange", end);
    window.addEventListener("pagehide", end);
    return () => { document.removeEventListener("visibilitychange", end); window.removeEventListener("pagehide", end); };
  }, []);
  return null;
}
