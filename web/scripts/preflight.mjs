import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSite, resolveGameDir } from "../src/lib/game-loader.mjs";
import { loadValidatedPages, publishedPages } from "../src/lib/routes.mjs";
import { validateContentForPage } from "../src/lib/content-schema.mjs";
import { loadHomeUi, loadPageUi, loadTheme, validatePublicAssets } from "../src/lib/ui-schema.mjs";
import { computeBuildId } from "../src/lib/build-id.mjs";

export function preflight({ engineRoot = fileURLToPath(new URL("..", import.meta.url)), gameDir, requirePublishedHome = true } = {}) {
  const root = path.resolve(engineRoot);
  const game = resolveGameDir(gameDir, path.dirname(root));
  const site = loadSite(game);
  const pages = loadValidatedPages(game);
  const published = publishedPages(pages);
  const initialized = site.initialized && published.some((page) => page.type === "home");
  if (requirePublishedHome && !initialized) {
    throw new Error("Production build requires an initialized site and a published home page");
  }
  const theme = loadTheme(game, { initialized: site.initialized });
  const homeUi = loadHomeUi(game);
  const pageUi = loadPageUi(game, published);
  validatePublicAssets(game, { site, pages, theme, homeUi });
  const contents = new Map();
  for (const page of published) {
    contents.set(page.id, validateContentForPage(game, pages, site, page));
  }
  const registeredDetails = published.filter((page) => page.type === "catalog-detail");
  for (const detail of registeredDetails) {
    const catalog = published.find((page) => page.type === "catalog" && page.dataFile === detail.dataFile);
    if (!catalog) throw new Error(`Catalog detail has no published catalog owner: ${detail.id}`);
  }
  return {
    engineRoot: root,
    gameDir: game,
    site,
    pages,
    published,
    theme,
    homeUi,
    pageUi,
    contents,
    buildId: computeBuildId(root, game),
  };
}

export function resolveBuildOutput(engineRoot, outputDir = process.env.GAME_OUTPUT_DIR || "dist", { formal = false } = {}) {
  const root = path.resolve(engineRoot);
  const templateRoot = path.dirname(root);
  if (typeof outputDir !== "string" || outputDir.trim() === "" || path.isAbsolute(outputDir) || outputDir.includes("..")) {
    throw new Error("GAME_OUTPUT_DIR must be a repository-relative path without traversal");
  }
  const normalized = outputDir.replaceAll("\\", "/").replace(/^\/+/, "").replace(/\/+$/, "");
  const target = path.resolve(templateRoot, normalized);
  const relative = path.relative(templateRoot, target);
  if (relative === "" || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("GAME_OUTPUT_DIR resolves outside the template repository");
  }
  const allowedPrefixes = formal ? ["web/dist/"] : ["web/dist/", ".local/"];
  const normalizedRelative = `${relative.split(path.sep).join("/")}/`;
  if (!allowedPrefixes.some((prefix) => normalizedRelative.startsWith(prefix))) {
    throw new Error(`GAME_OUTPUT_DIR must use an allowed isolated output directory: ${allowedPrefixes.join(", ")}`);
  }
  return target;
}

export function safeCleanDirectory(directory, templateRoot = path.dirname(fileURLToPath(new URL("..", import.meta.url)))) {
  const target = path.resolve(directory);
  const root = path.resolve(templateRoot);
  const relative = path.relative(root, target);
  if (relative === "" || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("Refusing to clean outside the template repository");
  }
  const normalizedRelative = relative.split(path.sep).join("/");
  if (normalizedRelative !== "web/dist" && !normalizedRelative.startsWith(".local/")) {
    throw new Error(`Output directory is not whitelisted for cleaning: ${normalizedRelative}`);
  }
  let current = target;
  while (current !== root) {
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) throw new Error(`Output directory parent must not be a symbolic link: ${current}`);
    current = path.dirname(current);
  }
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  if (fs.lstatSync(target).isSymbolicLink()) throw new Error("Output directory must not be a symbolic link");
  return target;
}
