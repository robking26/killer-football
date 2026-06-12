"use client";
// BotDriver — drives AI players in test mode. It watches the store and, whenever
// it's a bot's turn, schedules an auto-answer a couple of seconds in. The bot
// answers correctly with probability `skill`, picking a real (not-yet-used)
// answer from the host's currentQuestion; otherwise it submits a wrong guess.
// Renders nothing. Only active as the host (which test mode always is).
import { useEffect, useRef } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { doHandleResult, doResolveKiller } from "@/lib/gameLogic";
import { closeDecoy } from "@/lib/players";
import { isBot } from "@/lib/testMode";

export default function BotDriver({ skill }: { skill: number }) {
  const skillRef = useRef(skill);
  skillRef.current = skill;
  const scheduledKey = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const answer = (botId: string, key: string) => {
      const s = useKillerStore.getState();
      // Bail if the turn moved on while we were waiting.
      if (!s.turnActive || s.activePlayerId !== botId) return;
      if (`${s.timerStartedAt}-${botId}` !== key) return;

      const used = new Set(s.usedPlayerIds);
      const available = (s.currentQuestion?.answers ?? []).filter((p) => !used.has(p.id));
      const goCorrect = Math.random() < skillRef.current && available.length > 0;

      if (goCorrect) {
        const choice = available[Math.floor(Math.random() * available.length)];
        doHandleResult(botId, choice.name, true);
      } else {
        // A real, plausible near-miss (same nation/position as a correct answer)
        // rather than gibberish — still wrong, so it costs the bot a life.
        const decoy = closeDecoy(s.currentQuestion?.answers ?? [], used);
        doHandleResult(botId, decoy ?? `guess-${Math.random().toString(36).slice(2, 6)}`, false);
      }
    };

    // Bots gamble on the Killer Question occasionally — more readily when they're
    // down to their last life (a desperate roll of the dice).
    const decideKiller = (botId: string, key: string) => {
      const s = useKillerStore.getState();
      if (s.turnPhase !== "offer" || s.activePlayerId !== botId) return;
      const bot = s.players.find((p) => p.id === botId);
      const chance = bot && bot.lives <= 1 ? 0.4 : 0.13;
      doResolveKiller(botId, Math.random() < chance);
    };

    const maybeSchedule = () => {
      const s = useKillerStore.getState();
      if (!s.isHost) return;
      const botId = s.activePlayerId;
      if (!botId || !isBot(botId)) return;

      // Killer-Question offer phase — decide first, then the answer turn begins.
      // Wait out the one-off intro animation before a bot commits.
      if (s.turnPhase === "offer") {
        const key = `offer-${s.round}-${botId}`;
        if (scheduledKey.current === key) return;
        scheduledKey.current = key;
        if (timer.current) clearTimeout(timer.current);
        const base = s.killerJustArmed ? 4600 : 1800;
        timer.current = setTimeout(() => decideKiller(botId, key), base + Math.random() * 2400);
        return;
      }

      if (!s.turnActive || !s.currentQuestion) return;
      const key = `${s.timerStartedAt}-${botId}`;
      if (scheduledKey.current === key) return; // already scheduled this turn
      scheduledKey.current = key;

      const delay = 3000 + Math.random() * 6000; // think for 3–9s (always under 10s)
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => answer(botId, key), delay);
    };

    maybeSchedule();
    const unsub = useKillerStore.subscribe(maybeSchedule);
    return () => {
      unsub();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  return null;
}
