import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function hashValue(value) {
  return crypto.createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

function fileHash(gameDir, assetPath) {
  if (!assetPath) return null;
  try {
    const bytes = fs.readFileSync(path.join(gameDir, "public", assetPath.replace(/^\/+/, "")));
    return crypto.createHash("sha256").update(bytes).digest("hex");
  } catch {
    throw new Error(`contentHash referenced asset is unavailable: ${assetPath}`);
  }
}

function collectAssets(value, output = new Set()) {
  if (Array.isArray(value)) {
    value.forEach((entry) => collectAssets(entry, output));
  } else if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      if ((key === "src" || key === "image" || key === "ogImage") && typeof entry === "string" && entry.startsWith("/")) {
        output.add(entry);
      } else {
        collectAssets(entry, output);
      }
    }
  }
  return output;
}

export function pageContentHash(page, content, site, gameDir, dependencyHashes = {}) {
  const payload = {
    route: page.route,
    type: page.type,
    seo: page.seo,
    publishedAt: page.publishedAt,
    updatedAt: page.updatedAt,
    itemId: page.itemId ?? null,
    content,
    dependencies: dependencyHashes,
  };
  if (page.type === "contact" || page.type === "privacy") {
    payload.site = {
      contact: site.contact,
      analytics: { gaMeasurementId: site.analytics.gaMeasurementId },
      seo: site.seo,
    };
  }
  for (const asset of collectAssets({ page, content })) {
    payload[`asset:${asset}`] = fileHash(gameDir, asset);
  }
  return `sha256:${hashValue(payload)}`;
}

export function buildManifest(context) {
  const ordinary = context.published.filter((page) => page.type !== "home");
  const hashes = new Map();
  for (const page of ordinary) {
    const dependencies = {};
    let content = context.contents.get(page.id);
    if (page.type === "catalog-detail") {
      const catalog = context.published.find((entry) => entry.type === "catalog" && entry.dataFile === page.dataFile);
      const catalogContent = context.contents.get(catalog.id);
      const item = catalogContent.items.find((entry) => entry.id === page.itemId);
      dependencies.catalogFields = hashValue({ fields: catalogContent.fields, heading: catalogContent.heading, intro: catalogContent.intro });
      dependencies.item = hashValue(item);
      content = { heading: catalogContent.heading, intro: catalogContent.intro, fields: catalogContent.fields, item };
    }
    hashes.set(page.id, pageContentHash(page, content, context.site, context.gameDir, dependencies));
  }
  const home = context.published.find((page) => page.type === "home");
  if (home) {
    const dependencies = Object.fromEntries((context.contents.get(home.id).featuredPageIds ?? []).map((id) => [id, hashes.get(id)]));
    hashes.set(home.id, pageContentHash(home, context.contents.get(home.id), context.site, context.gameDir, dependencies));
  }
  return {
    buildId: context.buildId,
    pages: context.published.map((page) => ({
      id: page.id,
      route: page.route,
      type: page.type,
      updatedAt: page.updatedAt,
      contentHash: hashes.get(page.id),
    })).sort((left, right) => left.route.localeCompare(right.route)),
  };
}

export function atomicWriteJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o644 });
  fs.renameSync(temporary, filePath);
}
