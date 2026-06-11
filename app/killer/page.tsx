"use client";
import { useEffect, useState } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { isConfigured } from "@/lib/realtime";
import { loadPlayers } from "@/lib/players";
import { setVariant } from "@/lib/gameVariant";
import { doStartGame, doOrderRevealDone, doPlayAgain } from "@/lib/gameLogic";

import LobbyScreen  from "./components/LobbyScreen";
import OrderReveal  from "./components/OrderReveal";
import GameScreen   from "./components/GameScreen";
import WinnerScreen from "./components/WinnerScreen";

export default function KillerPage() {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    setVariant("pl");
    useKillerStore.getState().setPusherConfigured(isConfigured());
    loadPlayers()
      .then((ps) => { console.log("[DB]", ps.length, "players"); setDbReady(true); })
      .catch((e) => console.error("[DB] failed", e));
  }, []);

  const phase   = useKillerStore((s) => s.phase);
  const winner  = useKillerStore((s) => s.winner);
  const players = useKillerStore((s) => s.players);

  if (!dbReady) {
    return (
      <div style={{ height: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 32px" }}>
        <p className="font-display font-black text-4xl uppercase gradient-text" style={{ marginBottom: 16 }}>PREM KILLER</p>
        <p className="font-body text-sm" style={{ color: "#4A5568" }}>Loading player database…</p>
      </div>
    );
  }

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      {(phase === "home" || phase === "lobby") && <LobbyScreen onGameStart={doStartGame} />}
      {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
      {phase === "playing" && <GameScreen />}
      {phase === "game_over" && winner && (
        <WinnerScreen winner={winner} players={players} onPlayAgain={doPlayAgain} />
      )}
    </div>
  );
}
