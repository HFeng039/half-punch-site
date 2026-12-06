import fs from "node:fs";
import path from "node:path";

const FORBIDDEN = [
  { pattern: /\bads\.txt\b/i, message: "advertising artifact" },
  { pattern: /\b(TODO|FIXME)\b/, message: "unfinished work marker" },
  { pattern: /\[insert[^\]]+\]|\{\{\s*[A-Z_][A-Z0-9_]*\s*\}\}|<replace[^>]*>/, message: "template placeholder" },
  { pattern: /(?:dragon[\s-]*arena|dragonarena)/i, message: "legacy identity" },
];

function shouldScan(entry) {
  if (entry.isFile()) return true;
  if (!entry.isDirectory()) return false;
  return ![".git", ".local", ".cache", "node_modules", "dist", ".astro", "test-results"].includes(entry.name);
}

export function checkTemplateClean({ root, distDir } = {}) {
  const findings = [];
  const visit = (current, relative = "") => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const childRelative = path.posix.join(relative, entry.name);
      if (!shouldScan(entry)) continue;
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) {
        visit(child, childRelative);
        continue;
      }
      if (entry.isSymbolicLink()) {
        findings.push(`${childRelative}: symbolic links are forbidden in repository inputs`);
        continue;
      }
      let text;
      try {
        text = fs.readFileSync(child, "utf8");
      } catch {
        continue;
      }
      for (const rule of FORBIDDEN) {
        if (path.basename(child) === "check-template-clean.mjs" || rule.pattern.source.includes("ads") && text.includes("forbiddenNames")) continue;
        if (rule.pattern.test(text)) findings.push(`${childRelative}: ${rule.message}`);
      }
    }
  };
  const scanRoots = [
    path.join(root, "web", "src"),
    path.join(root, "web", "config"),
    path.join(root, "web", "integrations"),
    path.join(root, "web", "scripts"),
    path.join(root, "web", "tests"),
    path.join(root, "game"),
    path.join(root, "examples"),
    path.join(root, "scripts"),
  ].filter((candidate) => fs.existsSync(candidate));
  for (const scanRoot of scanRoots) visit(scanRoot, path.relative(root, scanRoot));
  if (distDir && fs.existsSync(distDir)) {
    const html = [];
    const walk = (current) => {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(path.join(current, entry.name));
        else if (entry.name.endsWith(".html")) html.push(fs.readFileSync(path.join(current, entry.name), "utf8"));
      }
    };
    walk(distDir);
    for (const text of html) {
      for (const rule of FORBIDDEN) {
        if (rule.pattern.test(text)) findings.push(`dist output: ${rule.message}`);
      }
    }
  }
  if (findings.length) throw new Error(`Template clean check failed:\n${findings.join("\n")}`);
  return { checked: true, findings: [] };
}
