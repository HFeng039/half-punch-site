import fs from "node:fs";
import path from "node:path";
import process from "node:process";

export class GameDataError extends Error {}

function fail(message) {
  throw new GameDataError(message);
}

export function resolveGameDir(gameDir = process.env.GAME_DIR || "../game", root = process.cwd()) {
  if (typeof gameDir !== "string" || gameDir.trim() === "") fail("GAME_DIR must be a non-empty string");
  const rootPath = path.resolve(root);
  const rootStat = fs.lstatSync(rootPath);
  if (rootStat.isSymbolicLink()) fail("Engine root must not be a symbolic link");
  const candidate = path.resolve(rootPath, gameDir);
  const relative = path.relative(rootPath, candidate);
  if (relative === "" || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    fail(`GAME_DIR must stay below the engine root: ${gameDir}`);
  }
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) {
    fail(`GAME_DIR does not exist or is not a directory: ${gameDir}`);
  }
  const realCandidate = fs.realpathSync(candidate);
  const realRoot = fs.realpathSync(rootPath);
  const realRelative = path.relative(realRoot, realCandidate);
  if (realRelative === "" || realRelative.startsWith(`..${path.sep}`) || path.isAbsolute(realRelative)) {
    fail("GAME_DIR resolved outside the engine root");
  }
  return realCandidate;
}

export function safeJoin(base, ...segments) {
  const target = path.resolve(base, ...segments);
  const relative = path.relative(base, target);
  if (relative === "" || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    fail(`Path escapes GAME_DIR: ${segments.join("/")}`);
  }
  return target;
}

export function readJsonFile(gameDir, relativePath, { requireFile = true } = {}) {
  const base = path.resolve(gameDir, "data");
  const target = safeJoin(base, relativePath);
  if (!fs.existsSync(target)) {
    if (requireFile) fail(`Content file does not exist: data/${relativePath}`);
    return null;
  }
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) fail(`Content file must not be a symbolic link: data/${relativePath}`);
  if (!stat.isFile()) fail(`Content path is not a regular file: data/${relativePath}`);
  const realBase = fs.realpathSync(base);
  const realTarget = fs.realpathSync(target);
  if (path.relative(realBase, realTarget).startsWith(`..${path.sep}`)) {
    fail(`Content file resolves outside game/data: data/${relativePath}`);
  }
  let value;
  try {
    value = JSON.parse(fs.readFileSync(target, "utf8"));
  } catch (error) {
    fail(`Invalid JSON in data/${relativePath}: ${error.message}`);
  }
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    fail(`Content root must be an object: data/${relativePath}`);
  }
  return value;
}

export function readGameJsonFile(gameDir, relativePath, label) {
  const target = safeJoin(gameDir, relativePath);
  if (!fs.existsSync(target)) fail(`${label} does not exist: ${relativePath}`);
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) fail(`${label} must not be a symbolic link: ${relativePath}`);
  if (!stat.isFile()) fail(`${label} is not a regular file: ${relativePath}`);
  const realBase = fs.realpathSync(gameDir);
  const realTarget = fs.realpathSync(target);
  if (path.relative(realBase, realTarget).startsWith(`..${path.sep}`)) {
    fail(`${label} resolves outside GAME_DIR: ${relativePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(target, "utf8"));
  } catch (error) {
    fail(`Invalid JSON in ${relativePath}: ${error.message}`);
  }
}

function assertObject(value, label, required = true) {
  if (value === undefined && !required) return {};
  if (value === null || Array.isArray(value) || typeof value !== "object") fail(`${label} must be an object`);
  return value;
}

function allowedKeys(value, allowed, label) {
  assertObject(value, label);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (unknown.length) fail(`${label} has unknown fields: ${unknown.join(", ")}`);
}

function string(value, label, { required = true, allowEmpty = false } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string" || (!allowEmpty && value.trim() === "")) {
    fail(`${label} must be a non-empty string`);
  }
  return value;
}

export function validateSite(value, gameDirLabel = "game") {
  const site = assertObject(value, "site.json");
  allowedKeys(site, new Set([
    "templateVersion", "initialized", "name", "shortName", "slug", "platform", "siteUrl",
    "locale", "officialUrl", "contact", "seo", "analytics", "indexNow",
  ]), "site.json");
  if (site.templateVersion !== "1.0.1") fail("site.templateVersion must be 1.0.1");
  if (typeof site.initialized !== "boolean") fail("site.initialized must be boolean");
  const name = site.initialized
    ? string(site.name, "site.name")
    : (typeof site.name === "string" ? site.name : fail("site.name must be a string"));
  const slug = site.initialized ? string(site.slug, "site.slug") : site.slug;
  if (slug !== undefined && slug !== null && slug !== "" && !/^[a-z0-9-]+$/.test(slug)) {
    fail("site.slug may contain only lowercase ASCII letters, numbers and hyphens");
  }
  const shortName = site.initialized ? string(site.shortName, "site.shortName") : site.shortName;
  if (site.initialized && !["roblox", "steam", "pc", "multi"].includes(site.platform)) {
    fail("site.platform is invalid");
  }
  if (site.initialized && (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/.test(site.siteUrl) || site.siteUrl.endsWith("/"))) {
    fail("site.siteUrl must be an HTTPS origin without a trailing slash");
  }
  string(site.locale, "site.locale", { required: site.initialized, allowEmpty: false });
  if (site.officialUrl !== undefined && site.officialUrl !== null && site.officialUrl !== "") {
    if (!/^https?:\/\/\S+$/.test(site.officialUrl)) fail("site.officialUrl must use HTTP or HTTPS");
  }
  const contact = assertObject(site.contact ?? {}, "site.contact", false);
  allowedKeys(contact, new Set(["email", "operatorName"]), "site.contact");
  if (contact.email !== null && contact.email !== undefined && contact.email !== "") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) fail("site.contact.email is invalid");
  }
  if (contact.operatorName !== null && contact.operatorName !== undefined && contact.operatorName !== "") {
    string(contact.operatorName, "site.contact.operatorName");
  }
  const seo = assertObject(site.seo ?? {}, "site.seo", false);
  allowedKeys(seo, new Set(["defaultOgImage", "twitterCard"]), "site.seo");
  if (seo.defaultOgImage !== undefined && seo.defaultOgImage !== null) {
    if (!seo.defaultOgImage.startsWith("/") || !seo.defaultOgImage.includes(".")) {
      fail("site.seo.defaultOgImage must be a root-relative file path");
    }
  }
  if (seo.twitterCard !== undefined && !["summary", "summary_large_image"].includes(seo.twitterCard)) {
    fail("site.seo.twitterCard is invalid");
  }
  const analytics = assertObject(site.analytics ?? {}, "site.analytics", false);
  allowedKeys(analytics, new Set(["gaMeasurementId"]), "site.analytics");
  if (analytics.gaMeasurementId !== null && analytics.gaMeasurementId !== undefined) {
    if (!/^G-[A-Z0-9]+$/.test(analytics.gaMeasurementId)) fail("site.analytics.gaMeasurementId is invalid");
  }
  const indexNow = assertObject(site.indexNow ?? {}, "site.indexNow", false);
  allowedKeys(indexNow, new Set(["enabled", "key"]), "site.indexNow");
  if (typeof (indexNow.enabled ?? true) !== "boolean") fail("site.indexNow.enabled must be boolean");
  if (indexNow.key !== null && indexNow.key !== undefined && !/^[a-f0-9]{32}$/.test(indexNow.key)) {
    fail("site.indexNow.key must be 32 hexadecimal characters");
  }
  if (site.initialized && (name === "" || shortName === "" || slug === "")) {
    fail("Initialized site identity fields must not be empty");
  }
  if (site.initialized && (indexNow.enabled ?? true) && !/^[a-f0-9]{32}$/.test(indexNow.key ?? "")) {
    fail("An initialized site with IndexNow enabled requires a valid key");
  }
  return { templateVersion: site.templateVersion, initialized: site.initialized, name, shortName: shortName || name, slug, platform: site.platform, siteUrl: site.siteUrl, locale: site.locale ?? "en", officialUrl: site.officialUrl ?? "", contact, seo: { defaultOgImage: seo.defaultOgImage ?? null, twitterCard: seo.twitterCard ?? "summary_large_image" }, analytics, indexNow: { enabled: indexNow.enabled ?? true, key: indexNow.key ?? null }, gameDirLabel };
}

export function loadSite(gameDir, gameDirLabel = "game") {
  const target = path.join(gameDir, "site.json");
  if (!fs.existsSync(target)) fail("game/site.json does not exist");
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) fail("game/site.json must not be a symbolic link");
  return validateSite(JSON.parse(fs.readFileSync(target, "utf8")), gameDirLabel);
}

export function loadPages(gameDir) {
  const target = path.join(gameDir, "pages.json");
  if (!fs.existsSync(target)) fail("game/pages.json does not exist");
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) fail("game/pages.json must not be a symbolic link");
  const value = JSON.parse(fs.readFileSync(target, "utf8"));
  const root = assertObject(value, "pages.json");
  allowedKeys(root, new Set(["pages"]), "pages.json");
  if (!Array.isArray(root.pages)) fail("pages.pages must be an array");
  return root.pages;
}
