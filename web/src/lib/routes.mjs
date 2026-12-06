import { loadPages, loadSite } from "./game-loader.mjs";

const PAGE_TYPES = new Set(["home", "article", "catalog", "catalog-detail", "codes", "updates", "about", "contact", "privacy", "custom"]);
const RESERVED_ROUTES = new Set([
  "/", "/robots.txt/", "/404.html/", "/build-meta.json/", "/sitemap-index.xml/", "/sitemap-0.xml/",
]);
const NAVIGATION_PLACEMENTS = new Set(["header", "header-guides", "footer"]);

function assertObject(value, label) {
  if (value === null || Array.isArray(value) || typeof value !== "object") throw new Error(`${label} must be an object`);
  return value;
}

export function validateRoute(route, indexNowKey) {
  if (typeof route !== "string" || route === "") throw new Error("Page route must be a non-empty string");
  if (!route.startsWith("/") || !route.endsWith("/")) throw new Error(`Route must start and end with /: ${route}`);
  if (route === "/") return route;
  if (indexNowKey && route === `/${indexNowKey}.txt/`) throw new Error("Page route conflicts with the IndexNow key path");
  if (route.includes("//") || route.includes("?") || route.includes("#") || route.includes("..")) {
    throw new Error(`Route contains forbidden syntax: ${route}`);
  }
  for (const segment of route.slice(1, -1).split("/")) {
    if (!/^[a-z0-9-]+$/.test(segment)) throw new Error(`Route segment is invalid: ${segment} in ${route}`);
  }
  if (RESERVED_ROUTES.has(route)) throw new Error(`Reserved route: ${route}`);
  return route;
}

export function validatePage(page, seen = new Map(), indexNowKey = null) {
  assertObject(page, "page entry");
  const allowed = new Set(["id", "route", "type", "status", "dataFile", "itemId", "componentId", "publishedAt", "updatedAt", "seo", "navigation"]);
  const unknown = Object.keys(page).filter((key) => !allowed.has(key));
  if (unknown.length) throw new Error(`Page has unknown fields: ${page.id || "unnamed"} (${unknown.join(", ")})`);
  if (typeof page.id !== "string" || !/^[a-z0-9-]+$/.test(page.id)) throw new Error("Page id is invalid");
  if (seen.has(page.id)) throw new Error(`Duplicate page id: ${page.id}`);
  seen.set(page.id, true);
  if (!PAGE_TYPES.has(page.type)) throw new Error(`Page type is invalid: ${page.id}`);
  if (!["published", "draft"].includes(page.status)) throw new Error(`Page status is invalid: ${page.id}`);
  validateRoute(page.route, indexNowKey);
  if (seen.has(page.route)) throw new Error(`Duplicate page route: ${page.route}`);
  seen.set(page.route, true);
  if (page.type === "home" && page.route !== "/") throw new Error("The home page route must be /");
  if (page.type !== "home" && page.route === "/") throw new Error("Only the home page may use /");
  for (const field of ["publishedAt", "updatedAt"]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(page[field] ?? "")) throw new Error(`Page ${field} must be YYYY-MM-DD: ${page.id}`);
  }
  if (page.updatedAt < page.publishedAt) throw new Error(`updatedAt precedes publishedAt: ${page.id}`);
  const seo = assertObject(page.seo ?? {}, `page.seo (${page.id})`);
  const seoAllowed = new Set(["title", "description", "ogImage"]);
  const unknownSeo = Object.keys(seo).filter((key) => !seoAllowed.has(key));
  if (unknownSeo.length) throw new Error(`Page SEO has unknown fields: ${page.id}`);
  if (typeof seo.title !== "string" || seo.title.trim() === "") throw new Error(`Page title is missing: ${page.id}`);
  if (typeof seo.description !== "string" || seo.description.trim() === "") throw new Error(`Page description is missing: ${page.id}`);
  if (page.status === "published") {
    if (page.type !== "contact" && page.type !== "privacy" && page.type !== "custom" && typeof page.dataFile !== "string") {
      throw new Error(`Published page dataFile is missing: ${page.id}`);
    }
    if (page.type === "catalog-detail" && typeof page.itemId !== "string") throw new Error(`Catalog detail itemId is missing: ${page.id}`);
    if (page.type === "custom" && (typeof page.componentId !== "string" || !/^[a-z][a-z0-9-]*$/.test(page.componentId))) {
      throw new Error(`Custom page componentId is missing or invalid: ${page.id}`);
    }
  }
  if (page.navigation !== undefined) {
    if (!Array.isArray(page.navigation)) throw new Error(`Navigation must be an array: ${page.id}`);
    for (const entry of page.navigation) {
      assertObject(entry, `navigation entry (${page.id})`);
      const unknownNav = Object.keys(entry).filter((key) => !["placement", "label", "order"].includes(key));
      if (unknownNav.length) throw new Error(`Navigation has unknown fields: ${page.id}`);
      if (!NAVIGATION_PLACEMENTS.has(entry.placement)) throw new Error(`Navigation placement is invalid: ${page.id}`);
      if (typeof entry.label !== "string" || entry.label.trim() === "") throw new Error(`Navigation label is invalid: ${page.id}`);
      if (!Number.isInteger(entry.order) || entry.order < 0) throw new Error(`Navigation order must be a non-negative integer: ${page.id}`);
    }
  }
  return page;
}

export function validatePages(pages, indexNowKey = null) {
  const seen = new Map();
  const titles = new Set();
  const descriptions = new Set();
  const normalized = pages.map((page) => {
    const value = validatePage(page, seen, indexNowKey);
    const title = value.seo?.title;
    const description = value.seo?.description;
    if (titles.has(title)) throw new Error(`Duplicate page title: ${title}`);
    if (descriptions.has(description)) throw new Error(`Duplicate page description: ${description}`);
    titles.add(title);
    descriptions.add(description);
    return value;
  });
  const homes = normalized.filter((page) => page.type === "home");
  if (homes.length > 1) throw new Error("pages.json may contain at most one home page");
  return normalized;
}

export function loadValidatedPages(gameDir) {
  const pages = loadPages(gameDir);
  const indexNowKey = loadSite(gameDir).indexNow.key;
  return validatePages(pages, indexNowKey);
}

export function publishedPages(pages) {
  return pages.filter((page) => page.status === "published");
}

export function expectedRoutes(pages) {
  return publishedPages(pages).map((page) => page.route).sort();
}

export function pageById(pages, id) {
  return pages.find((page) => page.id === id && page.status === "published") ?? null;
}

export function navigationFor(pages, placement) {
  return publishedPages(pages)
    .flatMap((page) => (page.navigation ?? []).filter((entry) => entry.placement === placement).map((entry) => ({ route: page.route, label: entry.label, order: entry.order })))
    .sort((a, b) => a.order - b.order || a.route.localeCompare(b.route));
}
