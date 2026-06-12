"use client";
import { useParams } from "next/navigation";
import ModeRunner from "@/app/killer/components/ModeRunner";
import NetworkRunner from "@/app/killer/components/NetworkRunner";

export default function WorldCupModePage() {
  const mode = String(useParams().mode);
  if (mode === "network") return <NetworkRunner variant="wc" />;
  return <ModeRunner variant="wc" mode={mode === "bots" ? "bots" : "local"} />;
}
