"use client";
import { useEffect, useRef, useState } from "react";
import { countdownTick } from "@/lib/haptics";

interface Props {
  startedAt: number | null;
  duration: number; // ms
  onExpire?: () => void;
  onUrgentChange?: (urgent: boolean) => void;
  haptics?: boolean; // pulse the device each of the final 10 seconds (active player only)
  size?: number;
}

export default function TimerRing({ startedAt, duration, onExpire, onUrgentChange, haptics, size = 72 }: Props) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!startedAt) return;
    const interval = setInterval(() => {
      const e = Date.now() - startedAt;
      setElapsed(e);
      if (e >= duration) {
        clearInterval(interval);
        onExpire?.();
      }
    }, 100);
    return () => clearInterval(interval);
  }, [startedAt, duration, onExpire]);

  const remaining = Math.max(0, duration - elapsed);
  const seconds = Math.ceil(remaining / 1000);
  const fraction = remaining / duration;
  const urgent = seconds <= 10;

  useEffect(() => { onUrgentChange?.(urgent); }, [urgent, onUrgentChange]);

  // Final-10-seconds heartbeat — fire once per second as the clock ticks down.
  const lastSecond = useRef(99);
  useEffect(() => {
    if (haptics && seconds < lastSecond.current && seconds >= 1 && seconds <= 10) {
      countdownTick(seconds);
    }
    lastSecond.current = seconds;
  }, [seconds, haptics]);

  const r = (size / 2) - 5;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - fraction);

  const ringColor = urgent ? "#FF3B3B" : seconds <= 20 ? "#FFB800" : "var(--accent)";

  return (
    <div
      className={`relative flex items-center justify-center ${urgent ? "timer-urgent" : ""}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        style={{ position: "absolute", transform: "rotate(-90deg)" }}
      >
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={3}
        />
        {/* Progress */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={ringColor}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: "stroke-dashoffset 0.1s linear, stroke 0.3s ease",
            filter: urgent ? `drop-shadow(0 0 6px ${ringColor})` : undefined,
          }}
        />
      </svg>
      <span
        className="font-display font-black leading-none"
        style={{
          fontSize: size * 0.32,
          color: ringColor,
          transition: "color 0.3s ease",
        }}
      >
        {seconds}
      </span>
    </div>
  );
}
