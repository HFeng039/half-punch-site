#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function fail(message) {
  console.error(`init-site: ${message}`);
  process.exitCode = 1;
  throw Object.assign(new Error(message), { handled: true });
}

function parseArguments(argv) {
  const values = {};
  const routes = [];
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const match = argument.match(/^--([a-z][a-z0-9-]*)(?:=(.*))?$/);
    if (!match) fail(`Unknown argument: ${argument}`);
    const key = match[1];
    const value = match[2] ?? argv[++index];
    if (value === undefined || value === "") fail(`Argument requires a value: --${key}`);
    if (!(key in values)) values[key] = [];
    values[key].push(value);
  }
  if (values.force !== undefined) fail("--force is not supported; initialization never overwrites real content");
  const required = ["name", "platform", "domain", "email"];
  for (const key of required) {
    if (!values[key] || values[key].length !== 1) fail(`--${key} is required exactly once`);
  }
  for (const key of Object.keys(values)) {
    if (![...required, "short-name", "slug", "operator", "ga4"].includes(key)) fail(`Unknown argument: --${key}`);
  }
  return Object.fromEntries([...required, "short-name", "slug", "operator", "ga4"].map((key) => [key, values[key]?.[0] ?? null]));
}

function deriveSlug(name, explicit) {
  const candidate = explicit ?? name.normalize("NFKD").replaceAll(/[^\p{Letter}\p{Number}]+/gu, "-").toLowerCase()
    .replaceAll(/[^a-z0-9-]+/g, "-").replaceAll(/-{2,}/g, "-").replaceAll(/^-|-$/g, "");
  if (!/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/.test(candidate)) fail("Derived slug is invalid; provide --slug");
  return candidate;
}

function validateInputs(args) {
  if (typeof args.name !== "string" || args.name.trim() === "") fail("--name must be a non-empty string");
  if (!["roblox", "steam", "pc", "multi"].includes(args.platform)) fail("--platform must be roblox, steam, pc or multi");
  let domain;
  try {
    domain = new URL(`https://${args.domain}`);
  } catch {
    fail("--domain must be a valid hostname");
  }
  const host = domain.hostname.toLowerCase();
  if (host !== args.domain.toLowerCase().replaceAll(/\.+$/g, "") || /[^a-z0-9.-]/.test(host) || !host.includes(".") || host.startsWith(".") || host.endsWith(".") || host.includes("..")) {
    fail("--domain must be a normal HTTPS hostname without protocol, port or path");
  }
  if (host.endsWith(".pages.dev") || host === "pages.dev" || host.split(".").some((label) => label === "example" || label.startsWith("example"))) {
    fail("--domain must be a formal production domain");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(args.email)) fail("--email is invalid");
  if (args.ga4 !== null && !/^G-[A-Z0-9]{4,}$/.test(args.ga4)) fail("--ga4 must use the GA4 measurement ID format");
  if (args.operator !== null && args.operator.trim() === "") fail("--operator must be a non-empty string");
  const slug = deriveSlug(args.name, args.slug);
  return {
    name: args.name,
    shortName: args["short-name"] || args.name,
    slug: args.slug || slug,
    platform: args.platform,
    siteUrl: `https://${host}`,
    email: args.email,
    operatorName: args.operator,
    gaMeasurementId: args.ga4,
  };
}

function realEntries(directory) {
  if (!fs.existsSync(directory)) return [];
  const output = [];
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === ".gitkeep") continue;
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) visit(child);
      else output.push(path.relative(directory, child).split(path.sep).join("/"));
    }
  };
  visit(directory);
  return output;
}

function assertInitializable(gameDir) {
  if (fs.lstatSync(root).isSymbolicLink()) fail("Template root must not be a symbolic link");
  if (!fs.existsSync(gameDir)) return;
  const stat = fs.lstatSync(gameDir);
  if (stat.isSymbolicLink() || !stat.isDirectory()) fail("game/ must be a real directory");
  const sitePath = path.join(gameDir, "site.json");
  if (!fs.existsSync(sitePath)) return;
  if (fs.lstatSync(sitePath).isSymbolicLink()) fail("game/site.json must not be a symbolic link");
  let site;
  try {
    site = JSON.parse(fs.readFileSync(sitePath, "utf8"));
  } catch (error) {
    fail(`game/site.json is not valid JSON: ${error.message}`);
  }
  if (site?.initialized === true) fail("This site is already initialized");
  if (JSON.parse(fs.readFileSync(path.join(gameDir, "pages.json"), "utf8"))?.pages?.length > 0) {
    fail("game/pages.json contains real page configuration; initialization cannot overwrite it");
  }
  if (realEntries(path.join(gameDir, "data")).length) fail("game/data contains real game content; initialization cannot overwrite it");
  if (realEntries(path.join(gameDir, "public")).length) fail("game/public contains real public assets; initialization cannot overwrite it");
}

function jsonWrite(directory, relative, value) {
  const target = path.join(directory, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o644 });
}

function draftPage(values, id, route, type, seo, extra = {}) {
  return {
    id, route, type, status: "draft",
    dataFile: null, ...extra,
    publishedAt: "1970-01-01", updatedAt: "1970-01-01",
    seo,
    navigation: id === "about" ? [{ placement: "footer", label: "About", order: 50 }]
      : id === "contact" ? [{ placement: "footer", label: "Contact", order: 60 }]
      : id === "privacy" ? [{ placement: "footer", label: "Privacy", order: 70 }] : [],
  };
}

function createSkeleton(values) {
  const staging = fs.mkdtempSync(path.join(root, ".local", "init-staging-"));
  const key = crypto.randomBytes(16).toString("hex");
  jsonWrite(staging, "site.json", {
    templateVersion: "1.0.1",
    initialized: true,
    name: values.name,
    shortName: values.shortName,
    slug: values.slug,
    platform: values.platform,
    siteUrl: values.siteUrl,
    locale: "en",
    officialUrl: "",
    contact: { email: values.email, operatorName: values.operatorName },
    seo: { defaultOgImage: null, twitterCard: "summary_large_image" },
    analytics: { gaMeasurementId: values.gaMeasurementId },
    indexNow: { enabled: true, key },
  });
  const pages = [
    draftPage(values, "home", "/", "home", { title: values.name, description: `Official guide home for ${values.name}.` }),
    draftPage(values, "about", "/about/", "about", { title: `About ${values.name}`, description: `Editorial scope for ${values.name}.` }),
    draftPage(values, "contact", "/contact/", "contact", { title: `Contact ${values.name}`, description: `Contact the ${values.name} guide team.` }),
    draftPage(values, "privacy", "/privacy/", "privacy", { title: `${values.name} Privacy Policy`, description: `Privacy policy for ${values.name}.` }),
  ];
  jsonWrite(staging, "pages.json", { pages });
  jsonWrite(staging, "ui/theme.json", {
    colors: { surface: "#f7f7f5", raised: "#ffffff", line: "#d9d9d3", ink: "#171715", muted: "#5c5c56", accent: "#155e63" },
    typography: { baseFontSize: "1rem", scaleSmall: "0.875rem", scaleLarge: "1.125rem", headingWeight: 800, bodyWeight: 400, fontFaces: [] },
    radius: { control: "0.375rem", card: "0.5rem" },
    spacing: { section: "2.5rem" },
    containerWidth: "72rem",
    assets: { favicon: null, appleTouchIcon: null },
  });
  jsonWrite(staging, "ui/home.json", {
    hero: { layout: "compact", backgroundImage: null, overlayOpacity: 0, headingPlacement: "start" },
    sections: ["featured", "content"],
  });
  for (const directory of ["ui/pages", "data", "public"]) fs.mkdirSync(path.join(staging, directory), { recursive: true });
  fs.writeFileSync(path.join(staging, "data/.gitkeep"), "");
  fs.writeFileSync(path.join(staging, "public/.gitkeep"), "");
  fs.writeFileSync(path.join(staging, "ui/pages/.gitkeep"), "");
  return staging;
}

function atomicInstall(staging, gameDir) {
  const existed = fs.existsSync(gameDir);
  const backup = existed ? `${path.dirname(gameDir)}/.local/init-backup-${process.pid}-${Date.now()}` : null;
  if (existed) fs.renameSync(gameDir, backup);
  try {
    fs.renameSync(staging, gameDir);
    const site = JSON.parse(fs.readFileSync(path.join(gameDir, "site.json"), "utf8"));
    if (site.initialized !== true) throw new Error("Post-install verification found initialized=false");
  } catch (error) {
    fs.rmSync(gameDir, { recursive: true, force: true });
    if (backup) fs.renameSync(backup, gameDir);
    fail(`Initialization failed and restored the original directory: ${error.message}`);
  }
  if (backup) fs.rmSync(backup, { recursive: true, force: true });
}

try {
  const args = parseArguments(process.argv.slice(2));
  const values = validateInputs(args);
  const gameDir = path.join(root, "game");
  fs.mkdirSync(path.join(root, ".local"), { recursive: true });
  assertInitializable(gameDir);
  const staging = createSkeleton(values);
  if (process.env.GAME_TEMPLATE_INIT_FAULT === "after-generate") {
    fs.rmSync(staging, { recursive: true, force: true });
    fail("Injected post-generation fault");
  }
  atomicInstall(staging, gameDir);
  const site = JSON.parse(fs.readFileSync(path.join(gameDir, "site.json"), "utf8"));
  if (site.initialized !== true) fail("Final initialization check failed");
  console.log(`Initialized ${site.name} at game/ with build slug ${site.slug}`);
} catch (error) {
  if (!error?.handled) {
    console.error(`init-site: ${error?.stack || error}`);
    process.exitCode = 1;
  }
}
