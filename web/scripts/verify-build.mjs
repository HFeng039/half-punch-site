import fs from "node:fs";
import path from "node:path";
import { buildManifest } from "./build-manifest.mjs";
import { fullTitle } from "../src/lib/seo.mjs";
import { computeBuildId } from "../src/lib/build-id.mjs";

function htmlRoutes(distDir) {
  const routes = [];
  const walk = (current, prefix) => {
    if (fs.existsSync(path.join(current, "index.html"))) routes.push(prefix === "/" ? "/" : prefix);
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(current, entry.name), `${prefix}${entry.name}/`);
    }
  };
  walk(distDir, "/");
  return routes.sort();
}

function parseSitemaps(distDir, siteUrl) {
  const origin = new URL(siteUrl).origin;
  const readXml = (file) => {
    if (fs.lstatSync(file).isSymbolicLink()) throw new Error(`Sitemap must not be symbolic link: ${file}`);
    return fs.readFileSync(file, "utf8");
  };
  const index = readXml(path.join(distDir, "sitemap-index.xml"));
  const children = [...index.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]).href);
  if (!children.length) throw new Error("Sitemap index has no child sitemaps");
  const urls = [];
  for (const child of children) {
    const parsed = new URL(child);
    if (`${parsed.origin}/` !== `${origin}/`) throw new Error(`Cross-domain child sitemap is forbidden: ${child}`);
    const name = parsed.pathname.replace(/^\/+/, "");
    if (name.includes("/") || !fs.existsSync(path.join(distDir, name))) throw new Error(`Child sitemap is missing from output: ${child}`);
    for (const match of readXml(path.join(distDir, name)).matchAll(/<url><loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod><\/url>/g)) {
      urls.push({ url: new URL(match[1]).href, lastmod: match[2] });
    }
  }
  return { children, urls };
}

function assertSeo(html, route, site, pages) {
  const decode = (value) => value?.replaceAll("&amp;", "&").replaceAll("&#38;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'");
  const title = decode(html.match(/<title>(.*?)<\/title>/)?.[1]);
  const description = decode(html.match(/<meta name="description" content="(.*?)">/)?.[1]);
  const canonical = html.match(/<link rel="canonical" href="(.*?)">/)?.[1];
  const h1Count = (html.match(/<h1\b/g) || []).length;
  if (!title || !description || h1Count !== 1 || canonical !== `${site.siteUrl}${route}`) {
    throw new Error(`SEO validation failed for ${route}`);
  }
  const metaProperty = (attribute) => html.match(new RegExp(`<meta property="${attribute}" content="(.*?)">`))?.[1]
    ?.replaceAll("&amp;", "&").replaceAll("&#38;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'");
  if (metaProperty("og:title") !== title || metaProperty("og:description") !== description || metaProperty("og:url") !== canonical) {
    throw new Error(`Open Graph validation failed for ${route}`);
  }
  if (!html.includes("<script is:inline") && !html.includes('type="application/ld+json"')) throw new Error(`Missing structured data for ${route}`);
  for (const match of html.matchAll(/<img[^>]*>/g)) {
    if (!/\balt=/.test(match[0])) throw new Error(`Image without alt in ${route}`);
  }
  const page = pages.find((entry) => entry.route === route);
  const expectedTitle = fullTitle(page.seo.title, site);
  if (title !== expectedTitle) throw new Error(`Title mismatch for ${route}`);
}

export function runVerify(context) {
  const { engineRoot, gameDir, outputDir, site, pages, published } = context;
  const dist = path.resolve(outputDir);
  if (!fs.existsSync(path.join(dist, "404.html"))) throw new Error("Build output is missing 404.html");
  if (!fs.existsSync(path.join(dist, "robots.txt"))) throw new Error("Build output is missing robots.txt");
  const ending = computeBuildId(engineRoot, gameDir);
  if (ending !== context.buildId) throw new Error(`Build inputs drifted during build: ${context.buildId} -> ${ending}`);
  const actual = htmlRoutes(dist).filter((route) => route !== "/404/");
  const expected = published.map((page) => page.route).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Route mismatch\nexpected: ${JSON.stringify(expected)}\nactual: ${JSON.stringify(actual)}`);
  }
  const { urls } = parseSitemaps(dist, site.siteUrl);
  const expectedUrls = expected.map((route) => {
    const page = published.find((entry) => entry.route === route);
    return { url: `${site.siteUrl}${route}`, lastmod: `${page.updatedAt}T00:00:00.000Z` };
  });
  if (JSON.stringify(urls) !== JSON.stringify(expectedUrls)) throw new Error("Sitemap URLs or lastmod values do not match published pages");
  const joined = actual.map((route) => fs.readFileSync(path.join(dist, route === "/" ? "index.html" : `${route.slice(1)}index.html`), "utf8")).join("\n");
  for (const route of actual) {
    const html = route === "/" ? joined.slice(0, 0) + fs.readFileSync(path.join(dist, "index.html"), "utf8") : fs.readFileSync(path.join(dist, `${route.slice(1)}index.html`), "utf8");
    assertSeo(html, route, site, published);
  }
  const draftLeaks = pages.filter((page) => page.status === "draft").filter((page) => joined.includes(page.seo.title) || joined.includes(page.id));
  if (joined.includes('"pages":[') || draftLeaks.length) {
    throw new Error("Client output leaks a complete page configuration or draft");
  }
  const headers = fs.readFileSync(path.join(dist, "_headers"), "utf8");
  if (headers !== fs.readFileSync(path.join(engineRoot, "config", "_headers"), "utf8")) throw new Error("_headers does not match engine source");
  if (site.indexNow.enabled) {
    const keyFile = path.join(dist, `${site.indexNow.key}.txt`);
    if (fs.readFileSync(keyFile, "utf8") !== site.indexNow.key) throw new Error("IndexNow key file is missing or invalid");
  } else if (fs.readdirSync(dist).some((name) => /^[a-f0-9]{32}\.txt$/.test(name))) {
    throw new Error("Disabled IndexNow still emitted a key file");
  }
  const manifest = buildManifest(context);
  const meta = JSON.parse(fs.readFileSync(path.join(dist, "build-meta.json"), "utf8"));
  if (meta.buildId !== manifest.buildId) throw new Error("build-meta.json buildId mismatch");
  if (context.manifestPath) {
    fs.mkdirSync(path.dirname(context.manifestPath), { recursive: true });
    fs.writeFileSync(context.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  return manifest;
}
