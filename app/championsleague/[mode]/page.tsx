"use client";
import { useParams } from "next/navigation";
import ModeRunner from "@/app/killer/components/ModeRunner";
import NetworkRunner from "@/app/killer/components/NetworkRunner";

export default function ChampionsModePage() {
  const mode = String(useParams().mode);
  if (mode === "network") return <NetworkRunner variant="cl" />;
  return <ModeRunner variant="cl" mode={mode === "bots" ? "bots" : "local"} />;
}
