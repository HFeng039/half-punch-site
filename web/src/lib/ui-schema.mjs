import fs from "node:fs";
import path from "node:path";
import { readGameJsonFile, safeJoin } from "./game-loader.mjs";

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const SEMANTIC_COLORS = ["surface", "raised", "line", "ink", "muted", "accent"];

function fail(message) {
  throw new Error(message);
}

function object(value, label, allowed, { optional = false } = {}) {
  if (value === undefined && optional) return {};
  if (value === null || Array.isArray(value) || typeof value !== "object") fail(`${label} must be an object`);
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length) fail(`${label} has unknown fields: ${unknown.join(", ")}`);
  return value;
}

function hexColor(value, label) {
  if (typeof value !== "string" || !HEX.test(value)) fail(`${label} must be a 3- or 6-digit hex color`);
  if (value.length === 4) {
    return [1, 2, 3].map((index) => Number.parseInt(value[index] + value[index], 16));
  }
  return [1, 3, 5].map((start) => Number.parseInt(value.slice(start, start + 2), 16));
}

function positiveNumber(value, label, { max = Number.POSITIVE_INFINITY, integer = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > max) {
    fail(`${label} must be a positive number no greater than ${max}`);
  }
  if (integer && !Number.isInteger(value)) fail(`${label} must be an integer`);
  return value;
}

function boolean(value, label) {
  if (typeof value !== "boolean") fail(`${label} must be boolean`);
  return value;
}

function fontFamily(value, label) {
  if (typeof value !== "string" || value.trim() === "") fail(`${label} must be a non-empty font-family string`);
  if (/[<>"'\\/{};]/.test(value)) fail(`${label} contains unsafe CSS characters`);
  return value.trim();
}

function validateFontFace(value, gameDir, label) {
  const face = object(value, label, ["family", "src", "weight", "style", "display"]);
  face.family = fontFamily(face.family, `${label}.family`);
  if (typeof face.src !== "string" || !face.src.startsWith("/") || !face.src.endsWith(".woff2")) {
    fail(`${label}.src must be a root-relative local WOFF2 path`);
  }
  const target = safeJoin(path.join(gameDir, "public"), face.src.slice(1));
  if (!fs.existsSync(target)) fail(`${label}.src does not exist: ${face.src}`);
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) fail(`${label}.src must not be a symbolic link`);
  if (!stat.isFile()) fail(`${label}.src is not a regular file`);
  face.weight = face.weight === undefined ? 400 : positiveNumber(face.weight, `${label}.weight`, { max: 1000, integer: true });
  face.style = face.style === undefined ? "normal" : face.style;
  if (!["normal", "italic"].includes(face.style)) fail(`${label}.style is invalid`);
  face.display = face.display === undefined ? "swap" : face.display;
  if (!["auto", "block", "swap", "fallback", "optional"].includes(face.display)) fail(`${label}.display is invalid`);
  return face;
}

export function defaultTheme() {
  return {
    colors: Object.fromEntries(SEMANTIC_COLORS.map((name) => {
      const values = { surface: [247, 247, 245], raised: [255, 255, 255], line: [217, 217, 211], ink: [23, 23, 21], muted: [92, 92, 86], accent: [21, 94, 99] };
      return [name, values[name]];
    })),
    typography: {
      baseFontSize: "1rem",
      scaleSmall: "0.875rem",
      scaleLarge: "1.125rem",
      headingWeight: 800,
      bodyWeight: 400,
      fontFaces: [],
    },
    radius: { control: "0.375rem", card: "0.5rem" },
    spacing: { section: "2.5rem" },
    containerWidth: "72rem",
    assets: { favicon: null, icon16: null, icon32: null, appleTouchIcon: null, manifest: null },
  };
}

export function loadTheme(gameDir, { initialized = true } = {}) {
  const themePath = path.join(gameDir, "ui", "theme.json");
  if (!fs.existsSync(themePath)) return defaultTheme();
  const value = readGameJsonFile(gameDir, "ui/theme.json", "ui/theme.json");
  const theme = object(value, "ui/theme.json", ["colors", "typography", "radius", "spacing", "containerWidth", "assets"]);
  const colors = object(theme.colors ?? {}, "ui/theme.json.colors", SEMANTIC_COLORS);
  for (const name of SEMANTIC_COLORS) {
    colors[name] = hexColor(colors[name], `ui/theme.json.colors.${name}`);
  }
  const typography = object(theme.typography ?? {}, "ui/theme.json.typography", ["baseFontSize", "scaleSmall", "scaleLarge", "headingWeight", "bodyWeight", "fontFaces"]);
  for (const field of ["baseFontSize", "scaleSmall", "scaleLarge"]) {
    const unitValue = typography[field] ?? defaultTheme().typography[field];
    if (!/^\d+(?:\.\d+)?(?:rem|px)$/.test(unitValue)) fail(`ui/theme.json.typography.${field} must use rem or px`);
    typography[field] = unitValue;
  }
  typography.headingWeight = typography.headingWeight ?? 800;
  typography.bodyWeight = typography.bodyWeight ?? 400;
  for (const field of ["headingWeight", "bodyWeight"]) {
    typography[field] = positiveNumber(typography[field], `ui/theme.json.typography.${field}`, { max: 1000, integer: true });
  }
  if (!Array.isArray(typography.fontFaces ?? [])) fail("ui/theme.json.typography.fontFaces must be an array");
  const faces = (typography.fontFaces ?? []).map((face, index) => validateFontFace(face, gameDir, `ui/theme.json.typography.fontFaces[${index}]`));
  const familyNames = new Set(faces.map((face) => face.family.toLowerCase()));
  if (faces.length > 0 && familyNames.size !== 1) fail("ui/theme.json typography fontFaces must use one family");
  typography.fontFaces = faces;

  const radius = object(theme.radius ?? {}, "ui/theme.json.radius", ["control", "card"]);
  for (const field of ["control", "card"]) {
    const radiusValue = radius[field] ?? defaultTheme().radius[field];
    if (!/^\d*\.?\d+(?:rem|px)$/.test(radiusValue)) fail(`ui/theme.json.radius.${field} must use rem or px`);
    radius[field] = radiusValue;
  }
  const spacing = object(theme.spacing ?? {}, "ui/theme.json.spacing", ["section"]);
  const section = spacing.section ?? defaultTheme().spacing.section;
  if (!/^\d*\.?\d+(?:rem|px)$/.test(section)) fail("ui/theme.json.spacing.section must use rem or px");
  spacing.section = section;

  const assets = object(theme.assets ?? {}, "ui/theme.json.assets", ["favicon", "icon16", "icon32", "appleTouchIcon", "manifest"]);
  const validateAsset = (assetPath, label) => {
    if (assetPath === undefined || assetPath === null) return null;
    if (typeof assetPath !== "string" || !assetPath.startsWith("/") || assetPath.includes("..")) {
      fail(`ui/theme.json.assets.${label} must be a root-relative public asset path`);
    }
    const target = safeJoin(path.join(gameDir, "public"), assetPath.slice(1));
    if (!fs.existsSync(target)) fail(`ui/theme.json.assets.${label} does not exist: ${assetPath}`);
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink()) fail(`ui/theme.json.assets.${label} must not be a symbolic link`);
    if (!stat.isFile()) fail(`ui/theme.json.assets.${label} is not a regular file`);
    return assetPath;
  };
  assets.favicon = validateAsset(assets.favicon, "favicon");
  assets.icon16 = validateAsset(assets.icon16, "icon16");
  assets.icon32 = validateAsset(assets.icon32, "icon32");
  assets.appleTouchIcon = validateAsset(assets.appleTouchIcon, "appleTouchIcon");
  assets.manifest = validateAsset(assets.manifest, "manifest");

  if (theme.containerWidth !== undefined) {
    if (!/^\d+(?:\.\d+)?(?:rem|px)$/.test(theme.containerWidth)) fail("ui/theme.json.containerWidth must use rem or px");
  }
  if (!initialized && (faces.length > 0 || assets.favicon || assets.icon16 || assets.icon32 || assets.appleTouchIcon || assets.manifest)) {
    fail("An uninitialized formal site may not reference fixture assets");
  }
  return {
    colors,
    typography: { ...defaultTheme().typography, ...typography, fontFaces: faces },
    radius: { ...defaultTheme().radius, ...radius },
    spacing: { ...defaultTheme().spacing, ...spacing },
    containerWidth: theme.containerWidth ?? defaultTheme().containerWidth,
    assets,
  };
}

export function defaultHomeUi() {
  return { hero: { layout: "compact", backgroundImage: null, overlayOpacity: 0, headingPlacement: "start" }, sections: ["featured", "content"] };
}

export function loadHomeUi(gameDir) {
  const homePath = path.join(gameDir, "ui", "home.json");
  if (!fs.existsSync(homePath)) return defaultHomeUi();
  const value = readGameJsonFile(gameDir, "ui/home.json", "ui/home.json");
  const home = object(value, "ui/home.json", ["hero", "sections"]);
  const hero = object(home.hero ?? {}, "ui/home.json.hero", ["layout", "backgroundImage", "overlayOpacity", "headingPlacement"]);
  hero.layout = hero.layout ?? "compact";
  if (!["split", "banner", "compact"].includes(hero.layout)) fail("ui/home.json.hero.layout is invalid");
  if (hero.headingPlacement !== undefined && !["start", "center"].includes(hero.headingPlacement)) {
    fail("ui/home.json.hero.headingPlacement is invalid");
  }
  hero.overlayOpacity = hero.overlayOpacity ?? 0;
  if (typeof hero.overlayOpacity !== "number" || !Number.isFinite(hero.overlayOpacity) || hero.overlayOpacity < 0 || hero.overlayOpacity > 1) {
    fail("ui/home.json.hero.overlayOpacity must be between 0 and 1");
  }
  hero.backgroundImage = hero.backgroundImage ?? null;
  if (hero.backgroundImage !== null) {
    if (typeof hero.backgroundImage !== "string" || !hero.backgroundImage.startsWith("/") || hero.backgroundImage.includes("..")) {
      fail("ui/home.json.hero.backgroundImage must be a root-relative public asset path");
    }
    const target = safeJoin(path.join(gameDir, "public"), hero.backgroundImage.slice(1));
    if (!fs.existsSync(target)) fail(`ui/home.json.hero.backgroundImage does not exist: ${hero.backgroundImage}`);
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink()) fail("ui/home.json.hero.backgroundImage must not be a symbolic link");
    if (!stat.isFile()) fail("ui/home.json.hero.backgroundImage is not a regular file");
  }
  home.sections = home.sections ?? defaultHomeUi().sections;
  if (!Array.isArray(home.sections) || home.sections.length === 0 || home.sections.length > 2) {
    fail("ui/home.json.sections must contain one or two entries");
  }
  const labels = new Set(home.sections);
  if (labels.size !== home.sections.length || [...home.sections].some((entry) => !["featured", "content"].includes(entry))) {
    fail("ui/home.json.sections may contain only featured and content once each");
  }
  return { hero, sections: home.sections };
}

const PAGE_UI_FIELDS = {
  catalog: ["view", "cardSize", "filterPosition"],
  "catalog-detail": [],
  article: ["showToc", "contentWidth"],
};

export function loadPageUi(gameDir, publishedPages) {
  const result = new Map();
  const directory = path.join(gameDir, "ui", "pages");
  if (!fs.existsSync(directory)) return result;
  const directoryStat = fs.lstatSync(directory);
  if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) fail("game/ui/pages must be a real directory");
  const pageById = new Map(publishedPages.map((page) => [page.id, page]));
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const id = entry.name.replace(/\.json$/, "");
    if (entry.isDirectory() || !entry.name.endsWith(".json") || !/^[a-z][a-z0-9-]*\.json$/.test(entry.name)) {
      fail(`game/ui/pages contains an invalid entry: ${entry.name}`);
    }
    const page = pageById.get(id);
    if (!page || page.status !== "published") fail(`game/ui/pages/${entry.name} does not match a published page`);
    const allowed = PAGE_UI_FIELDS[page.type];
    if (!allowed) fail(`game/ui/pages/${entry.name} page type does not support UI overrides`);
    const value = readGameJsonFile(gameDir, `ui/pages/${entry.name}`, `game/ui/pages/${entry.name}`);
    const config = object(value, `game/ui/pages/${entry.name}`, allowed);
    if (page.type === "catalog") {
      config.view = config.view ?? "cards";
      config.cardSize = config.cardSize ?? "medium";
      config.filterPosition = config.filterPosition ?? "top";
      if (!["cards", "table"].includes(config.view)) fail(`game/ui/pages/${entry.name}.view is invalid`);
      if (!["small", "medium", "large"].includes(config.cardSize)) fail(`game/ui/pages/${entry.name}.cardSize is invalid`);
      if (!["top", "none"].includes(config.filterPosition)) fail(`game/ui/pages/${entry.name}.filterPosition is invalid`);
    }
    if (page.type === "article") {
      config.showToc = config.showToc ?? true;
      config.contentWidth = config.contentWidth ?? "normal";
      boolean(config.showToc, `game/ui/pages/${entry.name}.showToc`);
      if (!["normal", "wide"].includes(config.contentWidth)) fail(`game/ui/pages/${entry.name}.contentWidth is invalid`);
    }
    result.set(id, config);
  }
  return result;
}

export function validatePublicAssets(gameDir, { site, pages, theme, homeUi }) {
  const publicDir = path.join(gameDir, "public");
  if (!fs.existsSync(publicDir)) fail("game/public does not exist");
  const publicStat = fs.lstatSync(publicDir);
  if (publicStat.isSymbolicLink() || !publicStat.isDirectory()) fail("game/public must be a real directory");
  const forbiddenNames = new Set(["_headers", "robots.txt", "build-meta.json", "ads.txt", ".env", ".env.local"]);
  const referenced = new Set();
  const addAsset = (assetPath, label) => {
    if (!assetPath) return;
    if (typeof assetPath !== "string" || !assetPath.startsWith("/") || assetPath.includes("..")) {
      fail(`${label} must be a root-relative public asset path`);
    }
    referenced.add(assetPath.slice(1));
  };
  theme.assets.favicon && addAsset(theme.assets.favicon, "theme favicon");
  theme.assets.icon16 && addAsset(theme.assets.icon16, "theme icon16");
  theme.assets.icon32 && addAsset(theme.assets.icon32, "theme icon32");
  theme.assets.appleTouchIcon && addAsset(theme.assets.appleTouchIcon, "theme appleTouchIcon");
  theme.assets.manifest && addAsset(theme.assets.manifest, "theme manifest");
  site.seo.defaultOgImage && addAsset(site.seo.defaultOgImage, "site defaultOgImage");
  homeUi.hero.backgroundImage && addAsset(homeUi.hero.backgroundImage, "home hero background");
  homeUi.hero.backgroundImage && addAsset(homeUi.hero.backgroundImage, "home hero background");
  for (const page of pages.filter((entry) => entry.status === "published")) {
    addAsset(page.seo.ogImage, `${page.id} ogImage`);
  }
  const auditFile = (current, relative) => {
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) fail(`Public asset must not be a symbolic link: ${relative}`);
    if (!stat.isFile() && !stat.isDirectory()) fail(`Public asset is not a regular file or directory: ${relative}`);
    const name = path.basename(relative);
    if (forbiddenNames.has(name) || /^sitemap.*\.xml$/i.test(name) || /^\.env/.test(name)) {
      fail(`Forbidden public asset: ${relative}`);
    }
    if (site.indexNow.enabled && site.indexNow.key && relative === `${site.indexNow.key}.txt`) {
      fail(`Public asset conflicts with the IndexNow key: ${relative}`);
    }
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        auditFile(path.join(current, entry.name), path.posix.join(relative, entry.name));
      }
    }
  };
  for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
    if (entry.name === ".gitkeep" || entry.name.startsWith(".")) continue;
    auditFile(path.join(publicDir, entry.name), entry.name);
  }
  for (const relative of referenced) {
    const target = path.resolve(publicDir, relative);
    if (!fs.existsSync(target)) fail(`Referenced public asset does not exist: /${relative}`);
    const realPublic = fs.realpathSync(publicDir);
    if (!fs.realpathSync(target).startsWith(`${realPublic}${path.sep}`)) {
      fail(`Referenced public asset resolves outside game/public: /${relative}`);
    }
  }
  if (site.initialized && !theme.assets.favicon) fail("An initialized site requires theme.assets.favicon");
  if (site.initialized && !site.seo.defaultOgImage && !pages.some((page) => page.status === "published" && page.seo.ogImage)) {
    fail("An initialized site requires a default or page OG image");
  }
  return { publicDir, referenced: [...referenced].sort() };
}
