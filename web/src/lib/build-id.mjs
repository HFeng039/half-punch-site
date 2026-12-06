import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function comparePaths(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function walkInputs(root, current = root, output = []) {
  const excludedFiles = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const target = path.join(current, entry.name);
    const relative = path.relative(root, target).split(path.sep).join("/");
    if (entry.isDirectory()) {
      walkInputs(root, target, output);
    } else if (entry.isFile() && excludedFiles.has(entry.name)) {
      continue;
    } else if (entry.isFile()) {
      const stat = fs.lstatSync(target);
      if (stat.isSymbolicLink()) throw new Error(`Build input must not be a symbolic link: ${relative}`);
      output.push(relative);
    }
  }
  return output;
}

export function buildInputPaths(engineRoot, gameDir) {
  const root = fs.realpathSync(path.resolve(engineRoot));
  const templateRoot = path.dirname(root);
  const game = path.resolve(gameDir);
  const include = ["src", "config", "integrations", "scripts", "package.json", "package-lock.json", ".node-version", "astro.config.mjs", "tailwind.config.mjs", "tsconfig.json"];
  const paths = [];
  for (const relative of include) {
    const target = path.join(root, relative);
    if (!fs.existsSync(target)) continue;
    const stat = fs.lstatSync(target);
    if (stat.isDirectory()) paths.push(...walkInputs(root, target));
    else if (stat.isFile()) paths.push(relative);
    else throw new Error(`Invalid build input: web/${relative}`);
  }
  const relativeGame = path.relative(templateRoot, game);
  if (!relativeGame || relativeGame.startsWith(`..${path.sep}`) || path.isAbsolute(relativeGame)) {
    throw new Error("game directory must remain below the template root");
  }
  const normalizedGame = relativeGame.split(path.sep).join("/");
  paths.push(...walkInputs(game, game).map((relative) => `${normalizedGame}/${relative}`));
  return [...new Set(paths)].sort(comparePaths);
}

export function computeBuildId(engineRoot, gameDir) {
  const root = fs.realpathSync(path.resolve(engineRoot));
  const hash = crypto.createHash("sha256");
  const paths = buildInputPaths(engineRoot, gameDir);
  for (const relative of paths) {
    const normalizedGame = path.relative(path.dirname(root), path.resolve(gameDir)).split(path.sep).join("/");
    const byteRoot = relative.startsWith(`${normalizedGame}/`) ? path.dirname(root) : root;
    const bytes = fs.readFileSync(path.resolve(byteRoot, relative));
    hash.update(`${relative}\0${crypto.createHash("sha256").update(bytes).digest("hex")}\0`);
  }
  return `sha256:${hash.digest("hex")}`;
}
