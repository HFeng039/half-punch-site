import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkTemplateClean } from "./check-template-clean.mjs";

const engineRoot = fileURLToPath(new URL("..", import.meta.url));
const templateRoot = path.dirname(engineRoot);
const workRoot = path.join(templateRoot, ".local", "m3-validation", "template-check");
for (const platform of ["roblox", "steam"]) {
  const output = path.join(workRoot, platform, "dist");
  const manifest = path.join(workRoot, platform, "build-manifest.json");
  const child = spawnSync("npm", ["run", "build"], {
    cwd: engineRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      GAME_DIR: path.join(templateRoot, "examples", platform),
      GAME_OUTPUT_DIR: path.relative(templateRoot, output).split(path.sep).join("/"),
      GAME_MANIFEST_PATH: manifest,
    },
  });
  if (child.status !== 0) throw new Error(`${platform} template build failed`);
}
checkTemplateClean({ root: templateRoot });
console.log("Template checks passed for Roblox and Steam fixtures");
