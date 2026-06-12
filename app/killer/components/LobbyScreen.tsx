"use client";
import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore, KillerPlayer } from "@/lib/killerStore";
import { connectRoom, send, isConfigured } from "@/lib/realtime";
import { initBindings } from "@/lib/gameLogic";
import { EVENTS } from "@/lib/pusherClient";
import { primeHaptics } from "@/lib/haptics";
import PlayerAvatar from "./PlayerAvatar";
import { GameVariant } from "@/lib/gameVariant";

interface Props {
  onGameStart: () => void;
  variant?: GameVariant;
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

export default function LobbyScreen({ onGameStart, variant = "pl" }: Props) {
  const router = useRouter();
  const store = useKillerStore();
  const isWC = variant === "wc";
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [nameInput, setNameInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fromLink, setFromLink] = useState(false);
  // Reached straight from the homepage's Network screen (?start=create|join):
  // the create/join form's Back returns to that homepage rather than the
  // in-page chooser, keeping the entry flow consistent across modes.
  const [fromEntry, setFromEntry] = useState(false);
  // When arriving from a test homepage (?from=test|wc-test) we show a Back that
  // returns there, keeping the journey contextual. Absent for direct visitors.
  const [homeHref, setHomeHref] = useState<string | null>(null);
  const goBack = useCallback(() => {
    if (fromEntry) router.back();
    else setMode("choose");
  }, [fromEntry, router]);

  // Deep link: /killer?room=CODE enters the lobby automatically. If we remember
  // the player's name from a previous game they join with zero taps; otherwise
  // they get a streamlined "enter your name → Join CODE" screen.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);

    const fromV = params.get("from");
    if (fromV === "wc-test") setHomeHref("/killer/wc-test");
    else if (fromV === "test") setHomeHref("/");

    // Coming from the homepage Network screen: open the chosen form directly.
    const start = params.get("start");
    if ((start === "create" || start === "join") && store.phase !== "lobby") {
      setMode(start);
      setFromEntry(true);
    }

    const room = params.get("room");
    if (!room || store.phase === "lobby") return;
    const code = room.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    if (code.length !== 4) return;

    setMode("join");
    setCodeInput(code);
    setFromLink(true);

    let saved = "";
    try { saved = (localStorage.getItem("killer:name") || "").trim(); } catch {}
    if (saved) {
      setNameInput(saved);
      joinRoom(saved, code); // auto-join returning players
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Create room (host) ──────────────────────────────────────────────────────
  const createRoom = useCallback(async () => {
    if (!nameInput.trim()) return;
    primeHaptics();
    setConnecting(true);
    setJoinError("");

    const code = generateRoomCode();
    const playerId = generatePlayerId();
    try { localStorage.setItem("killer:name", nameInput.trim()); } catch {}
    const hostPlayer: KillerPlayer = {
      id: playerId, name: nameInput.trim(), lives: 3,
      isEliminated: false, isTyping: false, isHost: true, isSpectating: false,
    };

    useKillerStore.setState({
      roomCode: code,
      myPlayerId: playerId,
      isHost: true,
      players: [hostPlayer],
    });

    if (isConfigured()) {
      const ok = await connectRoom(code);
      if (ok) initBindings();
      // Even if Pusher fails, proceed — host can play locally
    }

    setConnecting(false);
    useKillerStore.setState({ phase: "lobby" });
    setMode("create");
  }, [nameInput]);

  // ── Join room (client) ──────────────────────────────────────────────────────
  const joinRoom = useCallback(async (nameArg?: string, codeArg?: string) => {
    const name = (nameArg ?? nameInput).trim();
    const code = (codeArg ?? codeInput).toUpperCase();
    if (!name || code.length !== 4) return;
    primeHaptics();
    setConnecting(true);
    setJoinError("");

    const playerId = generatePlayerId();
    try { localStorage.setItem("killer:name", name); } catch {}

    useKillerStore.setState({
      roomCode: code,
      myPlayerId: playerId,
      isHost: false,
    });

    if (!isConfigured()) {
      setConnecting(false);
      setJoinError("Network play not configured.");
      return;
    }

    const ok = await connectRoom(code);
    if (!ok) {
      setConnecting(false);
      setJoinError("Could not connect. Check the code and try again.");
      useKillerStore.setState({ roomCode: "" });
      return;
    }

    initBindings();
    // Announce ourselves to the host
    send(EVENTS.PLAYER_JOIN, { playerId, name });

    setConnecting(false);
    useKillerStore.setState({ phase: "lobby" });
    setMode("join");
  }, [nameInput, codeInput]);

  const removePlayer = (id: string) => {
    useKillerStore.setState((s) => ({ players: s.players.filter((p) => p.id !== id || p.isHost) }));
  };

  // ── CHOOSE ──────────────────────────────────────────────────────────────────
  if (mode === "choose") {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6">
        {homeHref && (
          <button onClick={() => router.push(homeHref)} className="fixed top-5 left-5 font-body text-sm" style={{ color: "var(--text2)", zIndex: 10 }}>
            ← Home
          </button>
        )}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <div className="text-center mb-8">
            <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: isWC ? "clamp(40px, 11vw, 66px)" : "clamp(48px, 13vw, 80px)", letterSpacing: "-0.02em" }}>
              <span className={isWC ? "wc-hero" : "pl-hero"}>{isWC ? "WORLD CUP" : "PREM"}</span>
              <br />
              <span style={{ color: "#fff" }}>KILLER</span>
            </h1>
            <p className="font-body text-xs mt-3 uppercase tracking-widest" style={{ color: "var(--text2)" }}>
              {isWC ? "Last man standing · World Cup trivia" : "Last man standing · Premier League trivia"}
            </p>
          </div>
          {!store.pusherConfigured && (
            <div className="mb-6 rounded-2xl p-4" style={{ background: "rgba(255,184,0,0.08)", border: "1px solid rgba(255,184,0,0.25)" }}>
              <p className="text-center font-body text-sm" style={{ color: "#FFB800" }}>⚠️ Pusher not configured — add env vars to Vercel</p>
            </div>
          )}

          <button
            className="btn-press w-full py-5 rounded-2xl mb-4 font-display font-black text-2xl uppercase tracking-wide"
            style={{ background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)", color: "#06140C" }}
            onClick={() => setMode("create")}
          >
            Create Room
          </button>

          <button
            className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase tracking-wide"
            style={{ background: "var(--card)", color: "#fff", border: "1px solid var(--line)" }}
            onClick={() => setMode("join")}
          >
            Join Room
          </button>
        </motion.div>
      </div>
    );
  }

  // ── JOIN (pre-connect form) ────────────────────────────────────────────────
  if (mode === "join" && store.phase !== "lobby") {
    const ready = nameInput.trim().length > 0 && codeInput.length === 4;
    return (
      <div className="flex flex-col items-center justify-center h-full px-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          {!fromLink && (
            <button className="mb-6 font-body text-sm" style={{ color: "var(--text2)" }} onClick={goBack}>
              ← Back
            </button>
          )}

          {fromLink ? (
            <div className="mb-8">
              <p className="font-body text-xs uppercase tracking-widest mb-1" style={{ color: "var(--text2)" }}>You&apos;ve been invited to</p>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">
                Room <span className="gradient-text">{codeInput}</span>
              </h2>
            </div>
          ) : (
            <h2 className="font-display font-black text-4xl uppercase mb-8 text-white">Join Room</h2>
          )}

          <label className="font-body text-xs uppercase tracking-widest mb-2 block" style={{ color: "var(--text2)" }}>Your Name</label>
          <input
            className="w-full rounded-2xl px-5 py-4 mb-4 font-body text-white text-lg"
            style={{ background: "var(--card)", border: "1px solid var(--line)" }}
            placeholder="Enter your name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && ready) joinRoom(); }}
            maxLength={20}
            autoFocus={fromLink}
          />

          {!fromLink && (
            <>
              <label className="font-body text-xs uppercase tracking-widest mb-2 block" style={{ color: "var(--text2)" }}>Room Code</label>
              <input
                className="w-full rounded-2xl px-5 py-4 mb-6 font-display font-black text-3xl text-center tracking-widest text-white uppercase"
                style={{ background: "var(--card)", border: "1px solid var(--line)" }}
                placeholder="XXXX"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase().slice(0, 4))}
                maxLength={4}
              />
            </>
          )}

          {joinError && (
            <p className="text-center font-body text-sm mb-4" style={{ color: "#FF3B3B" }}>{joinError}</p>
          )}

          <button
            className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase"
            style={{
              background: ready ? "linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)" : "var(--card)",
              color: ready ? "#080A0F" : "#4A5568",
              border: "1px solid var(--line)",
              marginTop: fromLink ? 8 : 0,
            }}
            onClick={() => joinRoom()}
            disabled={connecting || !ready}
          >
            {connecting ? "Joining…" : fromLink ? `Join ${codeInput}` : "Join"}
          </button>
        </motion.div>
      </div>
    );
  }

  // ── JOINED — waiting for host ──────────────────────────────────────────────
  if (mode === "join" && store.phase === "lobby") {
    return (
      <div className="flex flex-col h-full px-6">
        <div className="flex flex-col items-center pt-16 pb-8">
          <span className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text2)" }}>Waiting for host to start</span>
          <h2 className="font-display font-black text-5xl uppercase gradient-text">{store.roomCode}</h2>
        </div>
        <div className="flex-1 scroll-area">
          <PlayerList players={store.players} canRemove={false} myId={store.myPlayerId} />
        </div>
        <div className="pb-8 text-center">
          <p className="font-body text-xs" style={{ color: "var(--text2)" }}>⚽ Get ready to play…</p>
        </div>
      </div>
    );
  }

  // ── CREATE (pre-room name form) ────────────────────────────────────────────
  if (mode === "create" && store.phase !== "lobby") {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <button className="mb-6 font-body text-sm" style={{ color: "var(--text2)" }} onClick={goBack}>
            ← Back
          </button>
          <h2 className="font-display font-black text-4xl uppercase mb-8 text-white">Create Room</h2>

          <label className="font-body text-xs uppercase tracking-widest mb-2 block" style={{ color: "var(--text2)" }}>Your Name (Host)</label>
          <input
            className="w-full rounded-2xl px-5 py-4 mb-6 font-body text-white text-lg"
            style={{ background: "var(--card)", border: "1px solid var(--line)" }}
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
                ? "linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)" : "var(--card)",
              color: nameInput.trim() ? "#080A0F" : "#4A5568",
              border: "1px solid var(--line)",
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

  // ── HOST LOBBY ──────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full px-6">
      {/* Room code header */}
      <div className="pt-10 pb-4">
        <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text2)" }}>Room Code</p>
        <div className="flex items-center gap-3">
          <h2 className="font-display font-black text-5xl uppercase gradient-text leading-none flex-1">{store.roomCode}</h2>

          {/* Copy button */}
          <button
            className="btn-press flex items-center gap-2 px-4 py-3 rounded-2xl font-body font-bold text-sm"
            style={{
              background: copied ? "rgba(var(--accent-rgb),0.15)" : "var(--card)",
              border: copied ? "1px solid rgba(var(--accent-rgb),0.4)" : "1px solid var(--line)",
              color: copied ? "var(--accent)" : "#fff",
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
              const origin = typeof window !== "undefined" ? window.location.origin : "";
              const q = isWC ? `?room=${store.roomCode}&mode=wc` : `?room=${store.roomCode}`;
              const url = `${origin}/killer${q}`;
              const game = isWC ? "World Cup Killer" : "Prem Killer";
              const msg = `⚽🏆 Join my *${game}* room!\n\nTap to join: ${url}\n\n(or enter room code *${store.roomCode}*)`;
              window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
          </button>

          {/* Player count */}
          <div className="rounded-2xl px-3 py-2 text-center flex-shrink-0" style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
            <p className="font-display font-black text-2xl text-white leading-none">{store.players.length}</p>
            <p className="font-body text-xs" style={{ color: "var(--text2)" }}>/ 8</p>
          </div>
        </div>
      </div>

      <p className="font-body text-xs mb-6" style={{ color: "var(--text2)" }}>
        Share the code — friends join on their own device
      </p>

      {/* Player list */}
      <div className="flex-1 scroll-area">
        <PlayerList players={store.players} canRemove={true} onRemove={removePlayer} myId={store.myPlayerId} />
      </div>

      {/* Start button */}
      <div className="pb-10 pt-4">
        <button
          className="btn-press w-full py-5 rounded-2xl font-display font-black text-2xl uppercase tracking-wide"
          style={{
            background: store.players.length >= 2
              ? "linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)" : "var(--card)",
            color: store.players.length >= 2 ? "#080A0F" : "#4A5568",
            border: store.players.length >= 2 ? "none" : "1px solid var(--line)",
          }}
          onClick={store.players.length >= 2 ? onGameStart : undefined}
          disabled={store.players.length < 2}
        >
          {store.players.length < 2 ? "Need 2+ players" : "Start Game ⚽"}
        </button>
      </div>
    </div>
  );
}

function PlayerList({ players, canRemove, onRemove, myId }: {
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
              background: "var(--card)",
              border: p.id === myId ? "1px solid rgba(var(--accent-rgb),0.3)" : "1px solid var(--line)",
            }}
          >
            <div className="flex items-center gap-3">
              <PlayerAvatar index={i} size={32} label={String(i + 1)} />
              <div>
                <p className="font-body font-semibold text-sm text-white">{p.name}</p>
                {p.isHost && (
                  <p className="font-body text-xs" style={{ color: "var(--accent)" }}>Host</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                {Array.from({ length: 3 }).map((_, li) => (
                  <span key={li} style={{ fontSize: "12px", opacity: li < p.lives ? 1 : 0.2 }}>❤️</span>
                ))}
              </div>
              {canRemove && !p.isHost && onRemove && (
                <button
                  onClick={() => onRemove(p.id)}
                  className="w-6 h-6 rounded-full flex items-center justify-center font-body text-xs"
                  style={{ background: "var(--line)", color: "var(--text2)" }}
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
