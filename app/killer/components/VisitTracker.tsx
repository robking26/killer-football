"use client";
import { useEffect } from "react";
import { trackVisit } from "@/lib/track";

// Records a unique active user once per page load (anonymous device id).
export default function VisitTracker() {
  useEffect(() => { trackVisit(); }, []);
  return null;
}
