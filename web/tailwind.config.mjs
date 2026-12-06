import defaultTheme from "tailwindcss/defaultTheme";
import { fileURLToPath } from "node:url";
import { resolveGameDir } from "./src/lib/game-loader.mjs";
import { loadSite } from "./src/lib/game-loader.mjs";
import { loadTheme } from "./src/lib/ui-schema.mjs";

const engineRoot = process.env.GAME_ROOT ? process.env.GAME_ROOT : fileURLToPath(new URL("../", import.meta.url));
const gameDir = resolveGameDir(process.env.GAME_DIR || "game", engineRoot);
loadTheme(gameDir, { initialized: loadSite(gameDir).initialized });

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "rgb(var(--theme-surface) / <alpha-value>)",
        raised: "rgb(var(--theme-raised) / <alpha-value>)",
        line: "rgb(var(--theme-line) / <alpha-value>)",
        ink: "rgb(var(--theme-ink) / <alpha-value>)",
        muted: "rgb(var(--theme-muted) / <alpha-value>)",
        accent: "rgb(var(--theme-accent) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--theme-font-family)", ...defaultTheme.fontFamily.sans],
      },
      borderRadius: {
        themeControl: "var(--radius-control)",
        themeCard: "var(--radius-card)",
      },
      spacing: {
        section: "var(--section-space)",
      },
      maxWidth: {
        container: "var(--container-width)",
      },
    },
  },
  plugins: [],
};
