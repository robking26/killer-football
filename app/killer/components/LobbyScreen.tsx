"use client";
import { useState, useCallback } from "react";
import PlayerAvatar from "./PlayerAvatar";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore, KillerPlayer } from "@/lib/killerStore";
import { getPusherClient, EVENTS } from "@/lib/pusherClient";

interface Props {
  onGameStart: () => void;
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function generatePlayerId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export default function LobbyScreen({ onGameStart }: Props) {
  const store = useKillerStore();
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [nameInput, setNameInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);

  const createRoom = useCallback(async () => {
    if (!nameInput.trim()) return;
    setConnecting(true);

    const code = generateRoomCode();
    const playerId = generatePlayerId();
    const hostPlayer: KillerPlayer = {
      id: playerId,
      name: nameInput.trim(),
      lives: 3,
      isEliminated: false,
      isTyping: false,
      isHost: true,
      isSpectating: false,
    };

    store.setRoomCode(code);
    store.setMyPlayerId(playerId);
    store.setIsHost(true);
    store.setPlayers([hostPlayer]);

    const pusher = getPusherClient();
    if (pusher) {
      const channelName = `killer-${code}`;
      const channel = pusher.subscribe(channelName);

      // Timeout fallback — if Pusher doesn't connect in 4s, proceed anyway
      const timeout = setTimeout(() => {
        setConnecting(false);
        store.setPhase("lobby");
        setMode("create");
      }, 4000);

      channel.bind("pusher:subscription_succeeded", () => {
        clearTimeout(timeout);
        setConnecting(false);
        store.setPhase("lobby");
        setMode("create");
      });
      channel.bind("pusher:subscription_error", () => {
        clearTimeout(timeout);
        setConnecting(false);
        store.setPhase("lobby");
        setMode("create");
      });
      channel.bind(EVENTS.PLAYER_JOIN, (data: { playerId: string; name: string }) => {
        const currentPlayers = useKillerStore.getState().players;
        const already = currentPlayers.find((p) => p.id === data.playerId);
        if (already) return;
        const updated = [
          ...currentPlayers,
          { id: data.playerId, name: data.name, lives: 3, isEliminated: false, isTyping: false, isHost: false, isSpectating: false },
        ];
        store.setPlayers(updated);
        fetch("/api/pusher/trigger", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: channelName,
            event: EVENTS.GAME_STATE,
            data: { players: updated },
          }),
        });
      });
    } else {
      // No Pusher — local mode
      store.setPhase("lobby");
      setMode("create");
      setConnecting(false);
    }
  }, [nameInput, store]);

  const joinRoom = useCallback(async () => {
    if (!nameInput.trim() || codeInput.length !== 4) return;
    setConnecting(true);
    setJoinError("");

    const code = codeInput.toUpperCase();
    const playerId = generatePlayerId();

    store.setRoomCode(code);
    store.setMyPlayerId(playerId);
    store.setIsHost(false);

    const pusher = getPusherClient();
    if (pusher) {
      const channelName = `killer-${code}`;
      const channel = pusher.subscribe(channelName);

      const timeout = setTimeout(() => {
        setConnecting(false);
        setJoinError("Could not connect. Check the room code and try again.");
      }, 6000);

      channel.bind("pusher:subscription_succeeded", () => {
        clearTimeout(timeout);
        // Announce join to host
        fetch("/api/pusher/trigger", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: channelName,
            event: EVENTS.PLAYER_JOIN,
            data: { playerId, name: nameInput.trim() },
          }),
        });
        setConnecting(false);
        store.setPhase("lobby");
        setMode("join");
      });
      channel.bind("pusher:subscription_error", () => {
        clearTimeout(timeout);
        setConnecting(false);
        setJoinError("Room not found. Check the code and try again.");
      });
      channel.bind(EVENTS.GAME_STATE, (data: { players: KillerPlayer[] }) => {
        store.setPlayers(data.players);
      });
      channel.bind(EVENTS.ORDER_REVEAL, (data: { order: string[]; players: KillerPlayer[] }) => {
        store.setTurnOrder(data.order);
        store.setPlayers(data.players);
        store.setPhase("order_reveal");
        onGameStart();
      });
    } else {
      setConnecting(false);
      setJoinError("Pusher not configured — cannot join a remote room.");
    }
  }, [nameInput, codeInput, store, onGameStart]);

  const addLocalPlayer = () => {
    if (!nameInput.trim() || store.players.length >= 8) return;
    const newP: KillerPlayer = {
      id: generatePlayerId(),
      name: nameInput.trim(),
      lives: 3,
      isEliminated: false,
      isTyping: false,
      isHost: false,
      isSpectating: false,
    };
    store.setPlayers([...store.players, newP]);
    setNameInput("");
  };

  const removePlayer = (id: string) => {
    store.setPlayers(store.players.filter((p) => p.id !== id || p.isHost));
  };

  // ── CHOOSE MODE ──────────────────────────────────────────────────────────

  if (mode === "choose") {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <div className="text-center mb-8">
            <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: "clamp(48px, 13vw, 80px)", letterSpacing: "-0.02em" }}>
              <span className="gradient-text">PREM</span>
              <br />
              <span style={{ color: "#fff" }}>KILLER</span>
            </h1>
            <p className="font-body text-xs mt-3 uppercase tracking-widest" style={{ color: "#4A5568" }}>
              Last man standing · Premier League trivia
            </p>
          </div>
          {!store.pusherConfigured && (
            <div className="mb-6 rounded-2xl p-4" style={{ background: "rgba(255,184,0,0.08)", border: "1px solid rgba(255,184,0,0.25)" }}>
              <p className="text-center font-body text-sm" style={{ color: "#FFB800" }}>⚠️ Pusher not configured — add env vars to Vercel</p>
            </div>
          )}

          <button
            className="btn-press w-full py-5 rounded-2xl mb-4 font-display font-black text-2xl uppercase tracking-wide"
            style={{ background: "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)", color: "#080A0F" }}
            onClick={() => setMode("create")}
          >
            Create Room
          </button>

          <button
            className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase tracking-wide"
            style={{ background: "#161B23", color: "#fff", border: "1px solid #1E2530" }}
            onClick={() => setMode("join")}
          >
            Join Room
          </button>
        </motion.div>
      </div>
    );
  }

  // ── JOIN MODE ────────────────────────────────────────────────────────────

  if (mode === "join" && store.phase !== "lobby") {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <button className="mb-6 font-body text-sm" style={{ color: "#4A5568" }} onClick={() => setMode("choose")}>
            ← Back
          </button>
          <h2 className="font-display font-black text-4xl uppercase mb-8 text-white">Join Room</h2>

          <label className="font-body text-xs uppercase tracking-widest mb-2 block" style={{ color: "#4A5568" }}>Your Name</label>
          <input
            className="w-full rounded-2xl px-5 py-4 mb-4 font-body text-white text-lg"
            style={{ background: "#161B23", border: "1px solid #1E2530" }}
            placeholder="Enter your name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={20}
          />

          <label className="font-body text-xs uppercase tracking-widest mb-2 block" style={{ color: "#4A5568" }}>Room Code</label>
          <input
            className="w-full rounded-2xl px-5 py-4 mb-6 font-display font-black text-3xl text-center tracking-widest text-white uppercase"
            style={{ background: "#161B23", border: "1px solid #1E2530" }}
            placeholder="XXXX"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase().slice(0, 4))}
            maxLength={4}
          />

          {joinError && (
            <p className="text-center font-body text-sm mb-4" style={{ color: "#FF3B3B" }}>{joinError}</p>
          )}

          <button
            className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase"
            style={{
              background: nameInput.trim() && codeInput.length === 4
                ? "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)"
                : "#161B23",
              color: nameInput.trim() && codeInput.length === 4 ? "#080A0F" : "#4A5568",
              border: "1px solid #1E2530",
            }}
            onClick={joinRoom}
            disabled={connecting || !nameInput.trim() || codeInput.length !== 4}
          >
            {connecting ? "Connecting…" : "Join"}
          </button>
        </motion.div>
      </div>
    );
  }

  // ── WAITING IN LOBBY (joined, waiting for host) ──────────────────────────

  if (mode === "join" && store.phase === "lobby") {
    return (
      <div className="flex flex-col h-full px-6 pt-safe">
        <div className="flex flex-col items-center pt-16 pb-8">
          <span className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>Waiting for host to start</span>
          <h2 className="font-display font-black text-5xl uppercase gradient-text">
            {store.roomCode}
          </h2>
        </div>
        <PlayerList players={store.players} canRemove={false} />
        <div className="mt-auto pb-8 text-center">
          <p className="font-body text-xs" style={{ color: "#4A5568" }}>⚽ Get ready to play…</p>
        </div>
      </div>
    );
  }

  // ── CREATE MODE — name entry before room exists ──────────────────────────

  if (mode === "create" && store.phase !== "lobby") {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <button className="mb-6 font-body text-sm" style={{ color: "#4A5568" }} onClick={() => setMode("choose")}>
            ← Back
          </button>
          <h2 className="font-display font-black text-4xl uppercase mb-8 text-white">Create Room</h2>

          <label className="font-body text-xs uppercase tracking-widest mb-2 block" style={{ color: "#4A5568" }}>Your Name (Host)</label>
          <input
            className="w-full rounded-2xl px-5 py-4 mb-6 font-body text-white text-lg"
            style={{ background: "#161B23", border: "1px solid #1E2530" }}
            placeholder="Enter your name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={20}
            onKeyDown={(e) => e.key === "Enter" && createRoom()}
          />

          <button
            className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase"
            style={{
              background: nameInput.trim()
                ? "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)"
                : "#161B23",
              color: nameInput.trim() ? "#080A0F" : "#4A5568",
              border: "1px solid #1E2530",
            }}
            onClick={createRoom}
            disabled={connecting || !nameInput.trim()}
          >
            {connecting ? "Creating…" : "Create"}
          </button>
        </motion.div>
      </div>
    );
  }

  // ── HOST LOBBY ────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full px-6">
      {/* Room code header */}
      <div className="pt-10 pb-4">
        <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>Room Code</p>
        <div className="flex items-center gap-3">
          {/* Code + copy + whatsapp inline */}
          <h2 className="font-display font-black text-5xl uppercase gradient-text leading-none flex-1">{store.roomCode}</h2>

          {/* Copy button */}
          <button
            className="btn-press flex items-center gap-2 px-4 py-3 rounded-2xl font-body font-bold text-sm"
            style={{
              background: copied ? "rgba(0,212,255,0.15)" : "#161B23",
              border: copied ? "1px solid rgba(0,212,255,0.4)" : "1px solid #1E2530",
              color: copied ? "#00D4FF" : "#fff",
              transition: "all 0.2s",
              minWidth: "80px",
            }}
            onClick={() => {
              navigator.clipboard.writeText(store.roomCode).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Copied
              </>
            ) : (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
                Copy
              </>
            )}
          </button>

          {/* WhatsApp button */}
          <button
            className="btn-press flex items-center justify-center w-12 h-12 rounded-2xl flex-shrink-0"
            style={{ background: "#25D366" }}
            onClick={() => {
              const url = typeof window !== "undefined" ? window.location.origin + "/killer" : "";
              const msg = `Join my Prem Killer room! 🏆⚽

Go to: ${url}
Room code: *${store.roomCode}*`;
              window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
          </button>

          {/* Player count */}
          <div className="rounded-2xl px-3 py-2 text-center flex-shrink-0" style={{ background: "#161B23", border: "1px solid #1E2530" }}>
            <p className="font-display font-black text-2xl text-white leading-none">{store.players.length}</p>
            <p className="font-body text-xs" style={{ color: "#4A5568" }}>/ 8</p>
          </div>
        </div>
      </div>

      {/* Player list */}
      <div className="flex-1 scroll-area">
        <PlayerList
          players={store.players}
          canRemove={true}
          onRemove={removePlayer}
          myId={store.myPlayerId}
        />

        {/* Add local player (for same-device play) */}
        {!store.pusherConfigured && store.players.length < 8 && (
          <div className="mt-4">
            <p className="font-body text-xs mb-2 uppercase tracking-widest" style={{ color: "#4A5568" }}>
              Add player (local)
            </p>
            <div className="flex gap-2">
              <input
                className="flex-1 rounded-xl px-4 py-3 font-body text-white text-sm"
                style={{ background: "#161B23", border: "1px solid #1E2530" }}
                placeholder="Player name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addLocalPlayer()}
              />
              <button
                className="btn-press px-4 py-3 rounded-xl font-body font-bold text-sm"
                style={{ background: "#00D4FF", color: "#080A0F" }}
                onClick={addLocalPlayer}
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Start button + WhatsApp share */}
      <div className="pb-10 pt-4 flex flex-col gap-3">
        <button
          className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase tracking-wide"
          style={{
            background: store.players.length >= 2
              ? "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)"
              : "#161B23",
            color: store.players.length >= 2 ? "#080A0F" : "#4A5568",
            border: store.players.length >= 2 ? "none" : "1px solid #1E2530",
          }}
          onClick={store.players.length >= 2 ? onGameStart : undefined}
          disabled={store.players.length < 2}
        >
          {store.players.length < 2 ? "Need 2+ players" : `Start Game ⚽`}
        </button>
      </div>
    </div>
  );
}

function PlayerList({
  players,
  canRemove,
  onRemove,
  myId,
}: {
  players: KillerPlayer[];
  canRemove: boolean;
  onRemove?: (id: string) => void;
  myId?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <AnimatePresence>
        {players.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ delay: i * 0.05 }}
            className="flex items-center justify-between rounded-2xl px-4 py-3"
            style={{
              background: "#161B23",
              border: p.id === myId ? "1px solid rgba(0,212,255,0.3)" : "1px solid #1E2530",
            }}
          >
            <div className="flex items-center gap-3">
              <PlayerAvatar index={i} size={32} label={String(i + 1)} />
              <div>
                <p className="font-body font-semibold text-sm text-white">{p.name}</p>
                {p.isHost && (
                  <p className="font-body text-xs" style={{ color: "#00D4FF" }}>Host</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Lives */}
              <div className="flex gap-1">
                {Array.from({ length: 3 }).map((_, li) => (
                  <span key={li} style={{ fontSize: "12px", opacity: li < p.lives ? 1 : 0.2 }}>❤️</span>
                ))}
              </div>
              {canRemove && !p.isHost && onRemove && (
                <button
                  onClick={() => onRemove(p.id)}
                  className="w-6 h-6 rounded-full flex items-center justify-center font-body text-xs"
                  style={{ background: "#1E2530", color: "#4A5568" }}
                >
                  ✕
                </button>
              )}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
