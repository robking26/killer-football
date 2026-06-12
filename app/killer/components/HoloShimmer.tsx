"use client";
// HoloShimmer — an original holographic glitter/foil texture: a shattered mesh
// of dark facets with rainbow glints whose colours cycle to shimmer. Deterministic
// (seeded) so it's SSR-safe. Drop behind buttons, slates, or celebration moments.
import React from "react";

// Holographic palette the lit facets cycle through.
const PALETTE = ["#04F5FF", "#33F0FF", "#FFFFFF", "#FF49A8", "#FFE94D", "#57FF9C", "#9A86FF", "#2D9CFF"];
const GRAYS = ["#14151A", "#1B1D23", "#212430", "#0E0F13", "#191B21", "#262935"];

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tri { pts: string; base: string; lit: boolean; seq: string; dur: number; begin: number; }

function buildMesh(cols: number, rows: number, seed: number, litRatio: number): Tri[] {
  const rng = mulberry32(seed);
  const W = 100, H = 100;
  const point = (c: number, r: number) => {
    const edge = c === 0 || c === cols || r === 0 || r === rows;
    const jx = edge ? 0 : (rng() - 0.5) * (W / cols) * 0.85;
    const jy = edge ? 0 : (rng() - 0.5) * (H / rows) * 0.85;
    return [Number((c / cols * W + jx).toFixed(2)), Number((r / rows * H + jy).toFixed(2))];
  };
  const grid: number[][][] = [];
  for (let r = 0; r <= rows; r++) { const row: number[][] = []; for (let c = 0; c <= cols; c++) row.push(point(c, r)); grid.push(row); }

  const tris: Tri[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c], e = grid[r + 1][c + 1];
      const diag = (r + c) % 2 === 0;
      const pair = diag ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
      for (const t of pair) {
        const lit = rng() < litRatio;
        const start = Math.floor(rng() * PALETTE.length);
        const seq = lit ? Array.from({ length: PALETTE.length + 1 }, (_, i) => PALETTE[(start + i) % PALETTE.length]).join(";") : "";
        tris.push({
          pts: t.map((p) => p.join(",")).join(" "),
          base: GRAYS[Math.floor(rng() * GRAYS.length)],
          lit, seq,
          dur: Number((2.4 + rng() * 3.6).toFixed(2)),
          begin: Number((-rng() * 6).toFixed(2)),
        });
      }
    }
  }
  return tris;
}

// Precompute a couple of densities once (module scope = deterministic + cheap).
const MESH_SM = buildMesh(6, 8, 9123, 0.30);
const MESH_LG = buildMesh(10, 13, 4471, 0.34);

export default function HoloShimmer({ density = "sm", opacity = 1, twinkle = true, style }: {
  density?: "sm" | "lg"; opacity?: number; twinkle?: boolean; style?: React.CSSProperties;
}) {
  const mesh = density === "lg" ? MESH_LG : MESH_SM;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity, pointerEvents: "none", ...style }}>
      {/* shattered dark base */}
      <g>
        {mesh.map((t, i) => (
          <polygon key={`b${i}`} points={t.pts} fill={t.base} stroke="#000" strokeWidth={0.18} strokeOpacity={0.4} />
        ))}
      </g>
      {/* cycling rainbow glints */}
      <g style={{ mixBlendMode: "screen" }}>
        {mesh.map((t, i) =>
          t.lit ? (
            <polygon key={`g${i}`} points={t.pts} fill={PALETTE[0]}>
              <animate attributeName="fill" values={t.seq} dur={`${t.dur}s`} begin={`${t.begin}s`} repeatCount="indefinite" calcMode="discrete" />
              {twinkle && (
                <animate attributeName="opacity" values="0.4;1;0.55;0.9;0.4" dur={`${(t.dur * 1.4).toFixed(2)}s`} begin={`${t.begin}s`} repeatCount="indefinite" />
              )}
            </polygon>
          ) : null,
        )}
      </g>
    </svg>
  );
}
