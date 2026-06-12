"use client";
import { useEffect, useState } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { isConfigured } from "@/lib/realtime";
import { loadPlayers, loadWorldCup } from "@/lib/players";
import { setVariant, GameVariant } from "@/lib/gameVariant";
import { doStartGame, doOrderRevealDone, doPlayAgain } from "@/lib/gameLogic";

import LobbyScreen  from "./components/LobbyScreen";
import OrderReveal  from "./components/OrderReveal";
import GameScreen   from "./components/GameScreen";
import WinnerScreen from "./components/WinnerScreen";

export default function KillerPage() {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    // Network rooms can be Premier League (default) or World Cup (?mode=wc).
    // A client joining a WC room also learns the variant from the host handshake
    // (syncVariant), which updates store.gameVariant — so theming follows along.
    const mode = new URLSearchParams(window.location.search).get("mode");
    const v: GameVariant = mode === "wc" ? "wc" : "pl";
    setVariant(v);
    useKillerStore.setState({ gameVariant: v });
    useKillerStore.getState().setPusherConfigured(isConfigured());
    (v === "wc" ? loadWorldCup() : loadPlayers())
      .then(() => setDbReady(true))
      .catch((e) => console.error("[DB] failed", e));
  }, []);

  const phase    = useKillerStore((s) => s.phase);
  const winner   = useKillerStore((s) => s.winner);
  const players  = useKillerStore((s) => s.players);
  const variant  = useKillerStore((s) => s.gameVariant);
  const isWC = variant === "wc";

  if (!dbReady) {
    return (
      <div className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px", background: "var(--app-bg)" }}>
        <p className="font-display font-black text-4xl uppercase gradient-text" style={{ marginBottom: 16 }}>{isWC ? "World Cup Killer" : "Prem Killer"}</p>
        <p className="font-body text-sm" style={{ color: "#4A5568" }}>Loading player database…</p>
      </div>
    );
  }

  return (
    <div className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", display: "flex", flexDirection: "column", background: "var(--app-bg)" }}>
      {(phase === "home" || phase === "lobby") && <LobbyScreen onGameStart={doStartGame} variant={variant} />}
      {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
      {phase === "playing" && <GameScreen />}
      {phase === "game_over" && winner && (
        <WinnerScreen winner={winner} players={players} onPlayAgain={doPlayAgain} />
      )}
    </div>
  );
}
