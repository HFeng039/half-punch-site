#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { loadSite } from "../../src/lib/game-loader.mjs";
import { fullTitle } from "../../src/lib/seo.mjs";
import { loadValidatedPages, publishedPages } from "../../src/lib/routes.mjs";
import { loadTheme } from "../../src/lib/ui-schema.mjs";

const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const templateRoot = path.dirname(engineRoot);
const validationRoot = process.env.BROWSER_VALIDATION_DIR || path.join(templateRoot, ".local", "m3-validation", "browser");
const screenshotDir = path.join(validationRoot, "screenshots");
const realDistDir = path.join(engineRoot, "dist");
const realSiteEnabled = fs.existsSync(path.join(realDistDir, "index.html"));
const gameDir = path.join(templateRoot, "game");
const realSite = realSiteEnabled ? loadSite(gameDir) : null;
const realPages = realSiteEnabled ? publishedPages(loadValidatedPages(gameDir)) : [];
const realTheme = realSiteEnabled ? loadTheme(gameDir, { initialized: Boolean(realSite?.initialized) }) : null;
const realHostname = realSite?.siteUrl ? new URL(realSite.siteUrl).hostname : null;
const realFontFamily = realTheme?.typography.fontFaces[0]?.family;
fs.rmSync(validationRoot, { recursive: true, force: true });
fs.mkdirSync(screenshotDir, { recursive: true });

const results = [];
const gaRequests = [];
const consoleErrors = [];
const fontResponses = [];
const httpErrors = [];
const serverRequests = [];
function check(name, passed, details = "") {
  results.push({ name, passed, details });
  if (!passed) throw new Error(`${name}: ${details || "failed"}`);
}

const certFile = path.join(validationRoot, "localhost-cert.pem");
const keyFile = path.join(validationRoot, "localhost-key.pem");
spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost", "-keyout", keyFile, "-out", certFile], { stdio: "ignore" });
if (!fs.existsSync(certFile) || !fs.existsSync(keyFile)) throw new Error("Unable to create local HTTPS test certificate");

function serve(distDir) {
  const documentRequests = new Map();
  const type = (file) => {
    if (file.endsWith(".html")) return "text/html; charset=utf-8";
    if (file.endsWith(".js") || file.endsWith(".mjs")) return "text/javascript; charset=utf-8";
    if (file.endsWith(".css")) return "text/css; charset=utf-8";
    if (file.endsWith(".svg")) return "image/svg+xml";
    if (/\.(png|jpe?g|webp|avif)$/i.test(file)) return "image/png";
    if (file.endsWith(".ico")) return "image/x-icon";
    if (file.endsWith(".woff2")) return "font/woff2";
    if (file.endsWith(".xml")) return "application/xml";
    if (file.endsWith(".txt")) return "text/plain; charset=utf-8";
    if (file.endsWith(".json")) return "application/json";
    return "application/octet-stream";
  };
  return https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, "https://localhost").pathname);
    serverRequests.push({ host: request.headers.host, url: request.url, pathname, dest: request.headers["sec-fetch-dest"], purpose: request.headers["sec-purpose"] });
    if (pathname === "/" && request.headers["sec-fetch-dest"] !== "document") {
      const count = (documentRequests.get(request.headers.host) ?? 0) + 1;
      documentRequests.set(request.headers.host, count);
      if (count > 0) {
        response.writeHead(204);
        response.end();
        return;
      }
    }
    if (request.headers["sec-fetch-dest"] === "image" && pathname === "/") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (pathname === "/favicon.ico") {
      response.writeHead(204);
      response.end();
      return;
    }
    let file = path.join(distDir, pathname.replace(/^\/+/, ""));
    if (pathname !== "/" && !pathname.endsWith("/") && !path.basename(file).includes(".") && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      response.writeHead(301, { location: `${pathname}/` });
      response.end();
      return;
    }
    if (pathname.endsWith("/") || (fs.existsSync(file) && fs.statSync(file).isDirectory())) file = path.join(file, "index.html");
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404, { "content-type": "text/html; charset=utf-8" });
      response.end(fs.readFileSync(path.join(distDir, "404.html")));
      return;
    }
    response.writeHead(200, { "content-type": type(file) });
    fs.createReadStream(file).pipe(response);
  });
}

const servers = {
  roblox: serve(path.join(templateRoot, ".local/m3-validation/template-check/roblox/dist")),
  steam: serve(path.join(templateRoot, ".local/m3-validation/template-check/steam/dist")),
  ...(realSiteEnabled ? { real: serve(realDistDir) } : {}),
};
await Promise.all(Object.values(servers).map((server) => new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); })));
const ports = Object.fromEntries(Object.entries(servers).map(([platform, server]) => [platform, server.address().port]));

const chromeCandidates = process.env.BROWSER_CHROME_PATH ? [process.env.BROWSER_CHROME_PATH] : [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
];
const chromePath = chromeCandidates.find((candidate) => fs.existsSync(candidate));
if (!chromePath) throw new Error("Google Chrome is required for the local browser suite");
const browser = await chromium.launch({
  headless: true,
  executablePath: chromePath,
  args: [
    `--host-resolver-rules=MAP roblox.example-site.test 127.0.0.1, MAP localhost 127.0.0.1, MAP roblox-example.pages.dev 127.0.0.1, MAP mirror.roblox.example-site.test 127.0.0.1, MAP steam.example-site.test 127.0.0.1${realHostname ? `, MAP ${realHostname} 127.0.0.1` : ""}`,
    "--no-proxy-server",
    "--disable-extensions",
    "--disable-background-networking",
    "--test-type",
  ],
});
const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
context.setDefaultTimeout(5000);
context.on("console", (message) => { if (message.type() === "error") consoleErrors.push({ url: message.location()?.url, text: message.text() }); });
context.on("pageerror", (error) => consoleErrors.push({ text: error.message }));
context.on("response", (response) => {
  if (response.url().endsWith(".woff2")) fontResponses.push({ url: response.url(), status: response.status() });
  if (response.status() >= 400) httpErrors.push({
    url: response.url(),
    status: response.status(),
    resourceType: response.request().resourceType(),
    method: response.request().method(),
  });
});
await context.route(/^https:\/\/(?:www\.googletagmanager\.com|.*\.google-analytics\.com)\//, async (route) => {
  gaRequests.push({ url: route.request().url(), interceptedAt: new Date().toISOString() });
  await route.fulfill({ status: 200, contentType: "text/javascript", body: "window.dataLayer=window.dataLayer||[];" });
});
const page = await context.newPage();

const robloxOrigin = `https://roblox.example-site.test:${ports.roblox}`;
await page.addInitScript(() => {
  if (!sessionStorage.getItem("consent-corruption-tested")) {
    sessionStorage.setItem("consent-corruption-tested", "1");
    localStorage.setItem("example-quest-consent", "{broken");
  }
});
await page.goto(`${robloxOrigin}/`, { waitUntil: "networkidle" });
check("GA4: corrupted storage defaults to unset consent", await page.locator("#consent-panel").isVisible());
check("GA4: unset state sends no analytics request", gaRequests.length === 0, JSON.stringify(gaRequests));
await page.locator('[data-consent="granted"]').click();
await page.waitForFunction(() => window.dataLayer?.some((entry) => entry[0] === "js"));
check("GA4: explicit consent sends exactly one intercepted request", gaRequests.length === 1, JSON.stringify(gaRequests));
check("GA4: duplicate initialization creates one script", await page.locator("script[data-ga4-script]").count() === 1);
await page.evaluate(() => window.dispatchEvent(new Event("storage")));
await page.waitForTimeout(100);
check("GA4: repeat update does not duplicate initialization", await page.locator("script[data-ga4-script]").count() === 1);
await page.locator("[data-open-consent]").click();
await page.locator('[data-consent="denied"]').click();
await page.waitForFunction(() => !document.querySelector("script[data-ga4-script]"));
check("GA4: withdrawal removes script and stores denial", await page.evaluate(() => JSON.parse(localStorage.getItem("example-quest-consent")).analytics === "denied"));
const beforeGuard = gaRequests.length;
await page.evaluate(() => window.fetch("https://www.google-analytics.com/g/collect?id=G-TESTROBLOX").catch(() => "blocked"));
await page.waitForTimeout(100);
check("GA4: denied runtime guard blocks later GA4 requests", gaRequests.length === beforeGuard);
await page.reload({ waitUntil: "networkidle" });
check("GA4: denial persists after refresh", await page.evaluate(() => JSON.parse(localStorage.getItem("example-quest-consent")).analytics === "denied") && await page.locator("script[data-ga4-script]").count() === 0);

const origins = [
  ["localhost", `https://localhost:${ports.roblox}/`],
  ["pages.dev", `https://roblox-example.pages.dev:${ports.roblox}/`],
  ["mirror domain", `https://mirror.roblox.example-site.test:${ports.roblox}/`],
];
for (const [label, origin] of origins) {
  await page.evaluate(() => localStorage.clear());
  await page.goto(origin, { waitUntil: "networkidle" });
  check(`GA4: ${label} enforces formal-origin gate`, await page.evaluate(() => !document.getElementById("consent-panel") && !document.querySelector("[data-open-consent]") && !document.querySelector("script[data-ga4-script]")));
}

const viewports = [
  ["390x844", 390, 844],
  ["768x1024", 768, 1024],
  ["1440x900", 1440, 900],
];
const cases = {
  roblox: [
    ["home", "/", { catalog: false, codes: false, toc: false, dropdown: true }],
    ["guide", "/guides/getting-started/", { catalog: false, codes: false, toc: true, dropdown: true }],
    ["catalog", "/items/", { catalog: "cards", codes: false, toc: false, dropdown: true }],
    ["catalog-detail", "/items/copper-blade/", { catalog: false, codes: false, toc: false, dropdown: false }],
    ["codes", "/codes/", { catalog: false, codes: true, toc: false, dropdown: false }],
    ["consent", "/privacy/", { catalog: false, codes: false, toc: false, dropdown: false }],
  ],
  steam: [
    ["home", "/", { catalog: false, codes: false, toc: false, dropdown: true }],
    ["guide", "/guides/missions/", { catalog: false, codes: false, toc: false, dropdown: true }],
    ["catalog", "/library/ships/", { catalog: "table", codes: false, toc: false, dropdown: true }],
    ["catalog-detail", "/library/ships/aurora/", { catalog: false, codes: false, toc: false, dropdown: false }],
    ["consent", "/privacy/", { catalog: false, codes: false, toc: false, dropdown: false }],
  ],
};
for (const [platform, pageCases] of Object.entries(cases)) {
  const origin = platform === "roblox" ? robloxOrigin : `https://steam.example-site.test:${ports.steam}`;
  await page.evaluate(() => localStorage.clear());
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  for (const [label, route, features] of pageCases) {
    for (const [viewportName, width, height] of viewports) {
      await page.setViewportSize({ width, height });
      await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
      const metrics = await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.race([
          Promise.allSettled([...document.images].map((image) => image.decode())),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
        return {
          scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          innerWidth: window.innerWidth,
          images: [...document.images].map((image) => ({
            src: image.getAttribute("src"),
            currentSrc: image.currentSrc,
            loading: image.loading,
            complete: image.complete,
            width: image.naturalWidth,
            height: image.naturalHeight,
          })),
          fontApplied: getComputedStyle(document.body).fontFamily.includes("Inter Fixture"),
          fontFaces: [...document.fonts].filter((face) => face.family === "Inter Fixture").map((face) => face.status),
        };
      });
      check(`${platform} ${label} ${viewportName} has no horizontal overflow`, metrics.scrollWidth <= metrics.innerWidth + 1, JSON.stringify(metrics));
      check(`${platform} ${label} ${viewportName} images render`, metrics.images.every((image) => image.complete && image.width > 0), JSON.stringify(metrics.images));
      check(`${platform} ${label} ${viewportName} local font applies`, metrics.fontApplied && metrics.fontFaces.length >= 2 && metrics.fontFaces.every((status) => status === "loaded"), JSON.stringify(metrics));
      await page.screenshot({ path: path.join(screenshotDir, `${platform}-${label}-${viewportName}.png`), fullPage: false });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    if (features.dropdown) {
      await page.locator("[data-guides-desktop-menu] summary").click();
      check(`${platform} ${label} Guides dropdown opens`, await page.locator("[data-guides-desktop-menu] nav").isVisible());
    }
    if (features.catalog === "cards") {
      await page.locator("[data-catalog-filter]").fill("Copper");
      await page.waitForTimeout(50);
      check(`${platform} ${label} card filter narrows entries`, await page.locator("[data-catalog-card]:visible").count() === 1);
      await page.locator("[data-catalog-filter]").fill("");
    }
    if (features.catalog === "table") {
      const before = await page.locator("[data-catalog-row]").first().innerText();
      await page.locator('[data-sort-key="cargo"]').click();
      const after = await page.locator("[data-catalog-row]").first().innerText();
      check(`${platform} ${label} table sorting reorders rows`, before !== after, JSON.stringify({ before, after }));
    }
    if (features.codes) {
      const button = page.locator("[data-code]").first();
      await button.dispatchEvent("click");
      await page.waitForTimeout(250);
      const copyState = await button.innerText();
      check(`${platform} ${label} code copy interaction works`, ["Copied", "Press Ctrl+C"].includes(copyState), copyState);
    }
    if (features.toc) {
      await page.locator("aside a").first().click();
      await page.waitForTimeout(80);
      check(`${platform} ${label} TOC anchor navigates`, await page.evaluate(() => Boolean(window.location.hash)));
    }
    check(`${platform} ${label} page has footer navigation`, await page.locator('nav[aria-label="Footer"] a').count() > 0);
  }
}

if (realSiteEnabled) {
  const realOrigin = `https://${realHostname}:${ports.real}`;
  const storageKey = `${realSite.slug}-consent`;
  for (const registeredPage of realPages) {
    const expectedSeo = await page.evaluate(({ title, description }) => {
      const decode = (value) => {
        const decoder = document.createElement("textarea");
        decoder.innerHTML = value;
        return decoder.value;
      };
      return { title: decode(title), description: decode(description) };
    }, { title: fullTitle(registeredPage.seo.title, realSite), description: registeredPage.seo.description });
    await page.evaluate(() => localStorage.clear());
    for (const [viewportName, width, height] of viewports) {
      await page.setViewportSize({ width, height });
      await page.goto(`${realOrigin}${registeredPage.route}`, { waitUntil: "networkidle" });
      const metrics = await page.evaluate(async (fontFamily) => {
        for (const image of document.images) {
          image.scrollIntoView({ block: "center", behavior: "instant" });
          await Promise.race([
            new Promise((resolve) => {
              if (image.complete && image.naturalWidth > 0) {
                resolve();
                return;
              }
              image.addEventListener("load", () => resolve(), { once: true });
              image.addEventListener("error", () => resolve(), { once: true });
            }),
            new Promise((resolve) => setTimeout(resolve, 5000)),
          ]);
        }
        window.scrollTo(0, 0);
        await document.fonts.ready;
        await Promise.race([
          Promise.allSettled([...document.images].map((image) => image.decode())),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
        return {
          title: document.title,
          description: document.querySelector('meta[name="description"]')?.content,
          h1Count: document.querySelectorAll("main h1").length,
          canonical: document.querySelector('link[rel="canonical"]')?.href,
          scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          innerWidth: window.innerWidth,
          images: [...document.images].map((image) => ({
            src: image.getAttribute("src"),
            currentSrc: image.currentSrc,
            loading: image.loading,
            complete: image.complete,
            width: image.naturalWidth,
            height: image.naturalHeight,
          })),
          fontApplied: getComputedStyle(document.body).fontFamily.includes(fontFamily),
          fontFaces: [...document.fonts].filter((face) => face.family === fontFamily).map((face) => face.status),
        };
      }, realFontFamily);
      check(`real ${registeredPage.id} ${viewportName} has published SEO`, metrics.title === expectedSeo.title && metrics.description === expectedSeo.description, JSON.stringify({ title: metrics.title, expectedTitle: expectedSeo.title, description: metrics.description }));
      check(`real ${registeredPage.id} ${viewportName} has one H1`, metrics.h1Count === 1, JSON.stringify(metrics.h1Count));
      check(`real ${registeredPage.id} ${viewportName} has route canonical`, metrics.canonical === `${realSite.siteUrl}${registeredPage.route}`, metrics.canonical);
      check(`real ${registeredPage.id} ${viewportName} has no horizontal overflow`, metrics.scrollWidth <= metrics.innerWidth + 1, JSON.stringify(metrics));
      check(`real ${registeredPage.id} ${viewportName} images render`, metrics.images.every((image) => image.complete && image.width > 0), JSON.stringify(metrics.images));
      check(`real ${registeredPage.id} ${viewportName} local font applies`, metrics.fontApplied && metrics.fontFaces.length >= 1 && metrics.fontFaces.every((status) => status === "loaded"), JSON.stringify({ metrics, realFontFamily }));
      if (width === 390 && registeredPage.route === "/contact/") {
        check("real contact 390px keeps the official URL inside viewport", metrics.scrollWidth <= metrics.innerWidth, JSON.stringify(metrics));
      }
      if (width === 390 && await page.locator("[data-mobile-menu]").count() > 0) {
        await page.locator("[data-mobile-menu] > summary").click();
        check(`real ${registeredPage.id} mobile navigation opens`, await page.locator("[data-mobile-menu] > nav").isVisible());
        await page.keyboard.press("Escape");
      }
      await page.screenshot({ path: path.join(screenshotDir, `real-${registeredPage.id}-${viewportName}.png`), fullPage: false });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    if (registeredPage.type === "codes" && await page.locator("[data-code]").count() > 0) {
      const button = page.locator("[data-code]").first();
      await button.dispatchEvent("click");
      await page.waitForTimeout(250);
      check("real codes page copies a code", ["Copied", "Press Ctrl+C"].includes(await button.innerText()), await button.innerText());
    }
    if (registeredPage.type === "catalog") {
      if (await page.locator("[data-catalog-card]").count() > 0) {
        await page.locator("[data-catalog-filter]").fill("###no-match###");
        await page.waitForTimeout(50);
        check("real catalog card filter narrows entries", await page.locator("[data-catalog-card]:visible").count() === 0);
        await page.locator("[data-catalog-filter]").fill("");
      }
      if (await page.locator("[data-catalog-row]").count() > 1) {
        const sortKey = await page.locator("[data-sort-key]").first().getAttribute("data-sort-key");
        const before = await page.locator("[data-catalog-row]").first().innerText();
        await page.locator(`[data-sort-key="${sortKey}"]`).click();
        const after = await page.locator("[data-catalog-row]").first().innerText();
        check("real catalog table sorting changes order", before !== after, JSON.stringify({ before, after }));
      }
    }
    if (registeredPage.type === "article" && await page.locator("aside a").count() > 0) {
      await page.locator("aside a").first().click();
      await page.waitForTimeout(80);
      check("real article TOC anchor navigates", await page.evaluate(() => Boolean(window.location.hash)));
      await page.evaluate(() => { window.location.hash = ""; });
    }
  }

  if (realSite.analytics.gaMeasurementId && realHostname) {
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${realOrigin}/`, { waitUntil: "networkidle" });
    check("real configured GA4 shows consent on formal origin", await page.locator("#consent-panel").isVisible());
    const beforeRealGa = gaRequests.length;
    await page.locator('[data-consent="granted"]').click();
    await page.waitForFunction(() => Boolean(document.querySelector("script[data-ga4-script]")));
    check("real GA4 consent creates one intercepted script", await page.locator("script[data-ga4-script]").count() === 1 && gaRequests.length > beforeRealGa, JSON.stringify(gaRequests.slice(beforeRealGa)));
    check("real GA4 script uses configured ID", await page.locator(`script[data-ga4-script="${realSite.analytics.gaMeasurementId}"]`).count() === 1);
    await page.locator("[data-open-consent]").click();
    await page.locator('[data-consent="denied"]').click();
    await page.waitForFunction(() => !document.querySelector("script[data-ga4-script]"));
    check("real GA4 denial removes script", await page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)).analytics === "denied", storageKey));
    await page.evaluate(() => localStorage.clear());
  }
}

await page.goto(`https://steam.example-site.test:${ports.steam}/`, { waitUntil: "networkidle" });
check("GA4: unconfigured Steam emits no controls or requests", await page.evaluate(() => !document.getElementById("consent-panel") && !document.querySelector("[data-open-consent]")));
check("browser: local WOFF2 network responses observed", fontResponses.filter((response) => response.status === 200).length >= 4, JSON.stringify(fontResponses.slice(0, 10)));
check("browser: no uncaught console errors", consoleErrors.length === 0, JSON.stringify({ consoleErrors, httpErrors, serverRequests: serverRequests.filter((entry) => entry.pathname === "/" || entry.pathname === "/favicon.ico") }));

const report = {
  passed: results.length,
  failed: results.some((entry) => !entry.passed) ? results.filter((entry) => !entry.passed).length : 0,
  gaRequests,
  fontResponses,
  consoleErrors,
  screenshots: fs.readdirSync(screenshotDir).sort(),
  checks: results,
};
fs.writeFileSync(path.join(validationRoot, "browser-validation.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`Browser regression passed: ${report.passed} checks, ${gaRequests.length} intercepted GA4 requests, ${report.screenshots.length} screenshots`);
await browser.close();
for (const server of Object.values(servers)) server.close();
