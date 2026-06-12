"use client";
import { useEffect, useState } from "react";
import NetworkRunner from "./components/NetworkRunner";
import { GameVariant } from "@/lib/gameVariant";

export default function KillerPage() {
  const [variant, setVariantState] = useState<GameVariant>("pl");
  useEffect(() => {
    const mode = new URLSearchParams(window.location.search).get("mode");
    setVariantState(mode === "wc" ? "wc" : "pl");
  }, []);
  return <NetworkRunner variant={variant} />;
}
