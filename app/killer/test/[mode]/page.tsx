"use client";
import { useParams } from "next/navigation";
import ModeRunner from "../../components/ModeRunner";

export default function PremModePage() {
  const params = useParams();
  const mode = params.mode === "bots" ? "bots" : "local";
  return <ModeRunner variant="pl" mode={mode} />;
}
