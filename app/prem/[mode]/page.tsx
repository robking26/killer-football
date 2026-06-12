"use client";
import { useParams } from "next/navigation";
import ModeRunner from "@/app/killer/components/ModeRunner";
import NetworkRunner from "@/app/killer/components/NetworkRunner";

export default function PremModePage() {
  const mode = String(useParams().mode);
  if (mode === "network") return <NetworkRunner variant="pl" />;
  return <ModeRunner variant="pl" mode={mode === "bots" ? "bots" : "local"} />;
}
