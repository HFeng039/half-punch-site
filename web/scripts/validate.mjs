import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { preflight, safeCleanDirectory } from "./preflight.mjs";
import { runVerify } from "./verify-build.mjs";
import { checkTemplateClean } from "./check-template-clean.mjs";
import { atomicWriteJson } from "./build-manifest.mjs";
import { spawnSync } from "node:child_process";

const engineRoot = fileURLToPath(new URL("..", import.meta.url));
const templateRoot = path.dirname(engineRoot);
const gameDir = path.join(templateRoot, "game");
const outputDir = path.join(engineRoot, "dist");
const cachePath = path.join(templateRoot, ".cache", "build-manifest.json");
delete process.env.GAME_DIR;
delete process.env.GAME_OUTPUT_DIR;
delete process.env.GAME_MANIFEST_PATH;
fs.rmSync(cachePath, { force: true });
const context = preflight({ engineRoot, gameDir, requirePublishedHome: true });
safeCleanDirectory(outputDir, templateRoot);
const build = spawnSync("npm", ["run", "astro:build"], {
  cwd: engineRoot,
  stdio: "inherit",
  env: { ...process.env, GAME_DIR: gameDir, GAME_OUTPUT_DIR: "web/dist" },
});
if (build.status !== 0) throw new Error(`Astro build failed with exit code ${build.status}`);
const manifest = runVerify({ ...context, outputDir, manifestPath: null });
checkTemplateClean({ root: templateRoot, distDir: outputDir });
atomicWriteJson(cachePath, manifest);
console.log(`Formal validation passed: ${manifest.pages.length} pages, buildId ${manifest.buildId}`);
