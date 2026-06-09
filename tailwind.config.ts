import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        base: "#080A0F",
        surface: "#0F1318",
        surface2: "#161B23",
        border: "#1E2530",
        accent: "#00D4FF",
        danger: "#FF3B3B",
        gold: "#FFB800",
        muted: "#4A5568",
      },
      fontFamily: {
        display: ["'Barlow Condensed'", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
