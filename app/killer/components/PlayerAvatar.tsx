"use client";

// 8 distinct colours + 4 shapes = 32 unique combos, plenty for 8 players
const AVATAR_COLOURS = [
  { bg: "#00D4FF", fg: "#080A0F" }, // cyan
  { bg: "#FF3B3B", fg: "#fff" },    // red
  { bg: "#FFB800", fg: "#080A0F" }, // gold
  { bg: "#1EDF4B", fg: "#080A0F" }, // green
  { bg: "#F665BC", fg: "#080A0F" }, // pink
  { bg: "#7B5EA7", fg: "#fff" },    // purple
  { bg: "#FF7A00", fg: "#fff" },    // orange
  { bg: "#fff",    fg: "#080A0F" }, // white
];

type Shape = "circle" | "square" | "diamond" | "shield";
const SHAPES: Shape[] = ["circle", "square", "diamond", "shield"];

export function getPlayerAvatar(index: number): { colour: typeof AVATAR_COLOURS[0]; shape: Shape } {
  return {
    colour: AVATAR_COLOURS[index % AVATAR_COLOURS.length],
    shape: SHAPES[Math.floor(index / AVATAR_COLOURS.length) % SHAPES.length],
  };
}

interface Props {
  index: number;
  size?: number;
  label?: string; // initials or number
  glow?: boolean;
}

export default function PlayerAvatar({ index, size = 36, label, glow }: Props) {
  const { colour, shape } = getPlayerAvatar(index);
  const half = size / 2;
  const s = size;

  const glowStyle = glow
    ? { filter: `drop-shadow(0 0 8px ${colour.bg}99)` }
    : {};

  const text = label ?? String(index + 1);
  const fontSize = size * 0.36;

  return (
    <svg
      width={s}
      height={s}
      viewBox={`0 0 ${s} ${s}`}
      style={{ flexShrink: 0, ...glowStyle }}
    >
      {shape === "circle" && (
        <circle cx={half} cy={half} r={half - 1} fill={colour.bg} />
      )}
      {shape === "square" && (
        <rect x={1} y={1} width={s - 2} height={s - 2} rx={s * 0.15} fill={colour.bg} />
      )}
      {shape === "diamond" && (
        <polygon
          points={`${half},1 ${s - 1},${half} ${half},${s - 1} 1,${half}`}
          fill={colour.bg}
        />
      )}
      {shape === "shield" && (
        <path
          d={`M${half},1 L${s - 2},${s * 0.25} L${s - 2},${s * 0.6} Q${half},${s - 1} ${half},${s - 1} Q${half},${s - 1} 2,${s * 0.6} L2,${s * 0.25} Z`}
          fill={colour.bg}
        />
      )}
      <text
        x={half}
        y={half + fontSize * 0.38}
        textAnchor="middle"
        fill={colour.fg}
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="'Barlow Condensed', sans-serif"
      >
        {text}
      </text>
    </svg>
  );
}
