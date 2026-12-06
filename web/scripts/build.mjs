import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { preflight, resolveBuildOutput, safeCleanDirectory } from "./preflight.mjs";
import { runVerify } from "./verify-build.mjs";

const engineRoot = fileURLToPath(new URL("..", import.meta.url));
const templateRoot = path.dirname(engineRoot);
const gameDir = process.env.GAME_DIR || "game";
const requirePublishedHome = !process.env.GAME_DIR;
const outputDir = resolveBuildOutput(engineRoot, process.env.GAME_DIR ? process.env.GAME_OUTPUT_DIR || "dist" : "web/dist", { formal: !process.env.GAME_DIR });
const context = preflight({ engineRoot, gameDir, requirePublishedHome });
safeCleanDirectory(outputDir, templateRoot);
const child = spawnSync("npm", ["run", "astro:build"], {
  cwd: engineRoot,
  stdio: "inherit",
  env: { ...process.env, GAME_DIR: path.resolve(templateRoot, gameDir), GAME_OUTPUT_DIR: path.relative(templateRoot, outputDir).split(path.sep).join("/") },
});
if (child.status !== 0) throw new Error(`Astro build failed with exit code ${child.status}`);
const manifest = runVerify({ ...context, engineRoot, gameDir: context.gameDir, outputDir, manifestPath: process.env.GAME_MANIFEST_PATH });
console.log(`Build verified: ${manifest.pages.length} published pages, buildId ${manifest.buildId}`);
