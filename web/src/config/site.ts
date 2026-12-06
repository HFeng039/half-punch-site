import { loadSite, resolveGameDir } from "../lib/game-loader.mjs";
import { loadValidatedPages, publishedPages } from "../lib/routes.mjs";
import { loadHomeUi, loadPageUi, loadTheme, validatePublicAssets } from "../lib/ui-schema.mjs";
import { fileURLToPath } from "node:url";

const templateRoot = process.env.GAME_ROOT ? process.env.GAME_ROOT : fileURLToPath(new URL("../../..", import.meta.url));
export const gameDir = resolveGameDir(process.env.GAME_DIR || "game", templateRoot);
export const rawSite = loadSite(gameDir);
export const pages = loadValidatedPages(gameDir);
export const published = publishedPages(pages);
export const theme = loadTheme(gameDir, { initialized: rawSite.initialized });
export const homeUi = loadHomeUi(gameDir);
export const pageUi = loadPageUi(gameDir, published);
validatePublicAssets(gameDir, {
  site: rawSite,
  pages,
  theme,
  homeUi,
});

export const siteConfig = rawSite;
export const homePage = published.find((page: any) => page.type === "home") ?? null;
