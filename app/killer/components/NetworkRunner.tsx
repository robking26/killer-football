"use client";
// NetworkRunner — the realtime (host/join a room) experience for one competition.
// Lobby → order reveal → game → winner, all over Pusher. Used by /prem/network,
// /worldcup/network and the legacy /killer entry.
import { useEffect, useState } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { isConfigured } from "@/lib/realtime";
import { loadForVariant } from "@/lib/players";
import { setVariant, GameVariant, VARIANT_META } from "@/lib/gameVariant";
import { doStartGame, doOrderRevealDone, doPlayAgain, rejoinSync } from "@/lib/gameLogic";
import { botSkillFor } from "@/lib/difficulty";

import LobbyScreen  from "./LobbyScreen";
import OrderReveal  from "./OrderReveal";
import GameScreen   from "./GameScreen";
import WinnerScreen from "./WinnerScreen";
import BotDriver    from "./BotDriver";

export default function NetworkRunner({ variant }: { variant: GameVariant }) {
  const [dbReady, setDbReady] = useState(false);
  const meta = VARIANT_META[variant];
  const themeClass = meta.theme;

  useEffect(() => {
    setVariant(variant);
    useKillerStore.setState({ gameVariant: variant });
    useKillerStore.getState().setPusherConfigured(isConfigured());
    loadForVariant(variant)
      .then(() => setDbReady(true))
      .catch((e) => console.error("[NetworkRunner DB]", e));
  }, [variant]);

  // Returning from another app / tab: re-subscribe and re-sync the live game.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") rejoinSync(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  const phase      = useKillerStore((s) => s.phase);
  const winner     = useKillerStore((s) => s.winner);
  const players    = useKillerStore((s) => s.players);
  const isHost     = useKillerStore((s) => s.isHost);
  const difficulty = useKillerStore((s) => s.difficulty);
  const hostHasBots = isHost && players.some((p) => p.id.startsWith("bot-"));

  if (!dbReady) {
    return (
      <div className={themeClass} style={{ height: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px", background: "var(--app-bg)" }}>
        <p className="font-display font-black text-4xl uppercase gradient-text" style={{ marginBottom: 16 }}>{meta.title}</p>
        <p className="font-body text-sm" style={{ color: "#4A5568" }}>Loading player database…</p>
      </div>
    );
  }

  return (
    <div className={themeClass} style={{ height: "100dvh", display: "flex", flexDirection: "column", background: "var(--app-bg)" }}>
      {hostHasBots && phase === "playing" && <BotDriver skill={botSkillFor(difficulty)} />}
      {(phase === "home" || phase === "lobby") && <LobbyScreen onGameStart={doStartGame} variant={variant} />}
      {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
      {phase === "playing" && <GameScreen />}
      {phase === "game_over" && winner && (
        <WinnerScreen winner={winner} players={players} onPlayAgain={doPlayAgain} recordChallenge
          onExit={() => { window.location.href = "/"; }} />
      )}
    </div>
  );
}
