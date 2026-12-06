import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { preflight } from "../../scripts/preflight.mjs";
import { buildManifest } from "../../scripts/build-manifest.mjs";
import { runIndexNow } from "../../../scripts/push-indexnow.mjs";

const templateRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let workRoot;
const key = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
const siteUrl = "https://fixture.test";
let onlineBuildId = "";

const sourceRoot = path.resolve(templateRoot);

function response(status, body = "", headers = {}) {
  const headerMap = new Map(Object.entries(headers));
  return {
    status,
    headers: {
      get: (name) => headerMap.get(name.toLowerCase()) ?? null,
    },
    text: async () => body,
    json: async () => JSON.parse(body || "{}"),
  };
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function copyEngine(destination) {
  fs.cpSync(sourceRoot, destination, {
    recursive: true,
    filter: (source) => {
      const relative = path.relative(sourceRoot, source);
      return !relative || !["node_modules", ".cache", ".local", "dist", ".astro"].some((name) => relative.split(path.sep).includes(name));
    },
  });
}

function createSite(targetRoot, { contactCount = 0 } = {}) {
  const gameDir = path.join(targetRoot, "game");
  const pages = [
    {
      id: "home", route: "/", type: "home", status: "published", dataFile: "home.json",
      publishedAt: "2026-01-01", updatedAt: "2026-01-01",
      seo: { title: "Fixture home", description: "Fixture home description", ogImage: "/favicon.svg" },
    },
    {
      id: "contact", route: "/contact/", type: "contact", status: "published", dataFile: null,
      publishedAt: "2026-01-01", updatedAt: "2026-01-01",
      seo: { title: "Fixture contact", description: "Fixture contact description" },
      navigation: [{ placement: "footer", label: "Contact", order: 1 }],
    },
  ];
  for (let index = 0; index < contactCount; index += 1) {
    pages.push({
      id: `bulk-${index}`, route: `/bulk-${index}/`, type: "contact", status: "published", dataFile: null,
      publishedAt: "2026-01-01", updatedAt: "2026-01-01",
      seo: { title: `Bulk contact ${index}`, description: `Bulk contact description ${index}` },
    });
  }
  writeJson(path.join(gameDir, "site.json"), {
    templateVersion: "1.0.1", initialized: true, name: "Fixture Site", shortName: "Fixture",
    slug: "fixture", platform: "roblox", siteUrl, locale: "en", officialUrl: "",
    contact: { email: "editor@fixture.test", operatorName: null },
    seo: { defaultOgImage: "/favicon.svg", twitterCard: "summary_large_image" },
    analytics: { gaMeasurementId: null }, indexNow: { enabled: true, key },
  });
  writeJson(path.join(gameDir, "pages.json"), { pages });
  writeJson(path.join(gameDir, "data/home.json"), {
    heading: "Fixture Site", summary: "A local fixture.", featuredPageIds: [], sections: [],
  });
  const theme = JSON.parse(fs.readFileSync(path.join(gameDir, "ui/theme.json"), "utf8"));
  theme.assets.favicon = "/favicon.svg";
  writeJson(path.join(gameDir, "ui/theme.json"), theme);
  fs.writeFileSync(path.join(gameDir, "public/favicon.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
  const context = preflight({
    engineRoot: path.join(targetRoot, "web"),
    gameDir,
    requirePublishedHome: true,
  });
  const manifest = buildManifest(context);
  writeJson(path.join(targetRoot, ".cache", "build-manifest.json"), manifest);
  return { context, manifest };
}

function makeFetch({
  buildId = onlineBuildId,
  keyText = key,
  childOrigin = siteUrl,
  childRoutes = ["/", "/contact/", "/old/"],
  submitStatus = 200,
  submitBody = "",
  submitUrls = [],
} = {}) {
  const calls = [];
  return {
    calls,
    async fetchImpl(url, init = {}) {
      const request = new URL(url);
      calls.push({ url: request.href, method: init.method ?? "GET", body: init.body ?? null });
      if (init.method === "POST") return response(submitStatus, submitBody);
      if (request.pathname === "/build-meta.json") return response(200, JSON.stringify({ buildId }));
      if (request.pathname === `/${key}.txt`) return response(200, keyText);
      if (request.pathname === "/sitemap-index.xml") {
        return response(200, `<sitemapindex><loc>${childOrigin}/sitemap-0.xml</loc></sitemapindex>`);
      }
      if (request.pathname === "/sitemap-0.xml") {
        const urls = childRoutes.map((route) => `${childOrigin}${route}`);
        return response(200, `<urlset>${urls.map((url) => `<loc>${url}</loc>`).join("")}</urlset>`);
      }
      if (request.pathname === "/old/") return response(301, "", { location: "/" });
      if (submitUrls.includes(request.pathname)) return response(200, "<html></html>");
      return response(200, "<html></html>");
    },
  };
}

function prepareWork(label, options = {}) {
  workRoot ??= fs.mkdtempSync(path.join(os.tmpdir(), "game-template-indexnow-"));
  const target = path.join(workRoot, label);
  fs.rmSync(target, { recursive: true, force: true });
  copyEngine(target);
  const fixture = createSite(target, options);
  onlineBuildId = fixture.manifest.buildId;
  return { target, ...fixture };
}

function statePath(target) {
  return path.join(target, ".cache", "indexnow-state.json");
}

function readState(target) {
  return JSON.parse(fs.readFileSync(statePath(target), "utf8"));
}

function run(target, options) {
  return runIndexNow({
    engineRoot: path.join(target, "web"),
    cachePath: path.join(target, ".cache"),
    templateRoot: target,
    ...options,
  });
}

test("dry-run exposes the exact submission payload and writes no state", async () => {
  const { target } = prepareWork("dry-run");
  const mock = makeFetch({ submitUrls: ["/", "/contact/"] });
  const result = await run(target, { submit: false, fetchImpl: mock.fetchImpl });
  assert.equal(result.dryRun, true);
  assert.equal(result.payload.host, "fixture.test");
  assert.equal(result.payload.key, key);
  assert.equal(result.payload.keyLocation, `${siteUrl}/${key}.txt`);
  assert.deepEqual(result.payload.urlList, [`${siteUrl}/`, `${siteUrl}/contact/`]);
  assert.deepEqual(result.payloads, [result.payload]);
  assert.equal(mock.calls.some((call) => call.method === "POST"), false);
  assert.equal(fs.existsSync(statePath(target)), false);
  assert.equal(result.stateWritten, false);
});

test("HTTP 200 records submitted URLs and supports mutation routes", async () => {
  const { target } = prepareWork("http-200");
  writeJson(statePath(target), { version: 1, urls: { "/old/": { contentHash: "old", updatedAt: "2025-01-01", state: "submitted" } } });
  const submittedUrls = [`${siteUrl}/`, `${siteUrl}/contact/`];
  const mock = makeFetch({ submitStatus: 200, submitBody: JSON.stringify({ submitted: submittedUrls, pending: [] }) });
  const result = await run(target, {
    submit: true, mode: "routes", routes: ["/", "/contact/", "/old/"], fetchImpl: mock.fetchImpl,
  });
  assert.equal(result.submissionStatus, "SUCCESS");
  assert.equal(result.httpStatus, 200);
  assert.deepEqual(result.submitted, ["/", "/contact/"]);
  assert.equal(result.stateWritten, true);
  const state = readState(target);
  assert.equal(state.urls["/"].state, "submitted");
  assert.equal(state.urls["/contact/"].state, "submitted");
  assert.equal(state.urls["/old/"], undefined);
});

test("HTTP 202 records ACCEPTED_PENDING and never claims submission success", async () => {
  const { target } = prepareWork("http-202");
  const mock = makeFetch({ submitStatus: 202 });
  const result = await run(target, { submit: true, fetchImpl: mock.fetchImpl });
  assert.equal(result.submissionStatus, "ACCEPTED_PENDING");
  assert.equal(result.httpStatus, 202);
  assert.deepEqual(result.submitted, []);
  assert.deepEqual(result.pending, ["/", "/contact/"]);
  const state = readState(target);
  assert.equal(state.urls["/"].state, "pending");
  assert.equal(state.urls["/contact/"].state, "pending");
});

for (const httpStatus of [400, 403, 422]) {
  test(`HTTP ${httpStatus} is FAILED and preserves prior success state`, async () => {
    const { target } = prepareWork(`http-${httpStatus}`);
    const beforeState = {
      version: 1,
      urls: { "/contact/": { contentHash: "known", updatedAt: "2026-01-01", state: "submitted", submittedAt: "2026-01-01T00:00:00.000Z" } },
    };
    writeJson(statePath(target), beforeState);
    const mock = makeFetch({ submitStatus: httpStatus });
    const result = await run(target, { submit: true, fetchImpl: mock.fetchImpl });
    assert.equal(result.submissionStatus, "FAILED");
    assert.equal(result.httpStatus, httpStatus);
    assert.deepEqual(result.batches, [{ index: 0, urlCount: 2, httpStatus, submissionStatus: "FAILED", stateWritten: false }]);
    assert.deepEqual(readState(target), beforeState);
  });
}

test("HTTP 429 is RATE_LIMITED and stops later batches", async () => {
  const { target } = prepareWork("http-429", { contactCount: 10000 });
  const childRoutes = [
    "/",
    "/contact/",
    ...Array.from({ length: 10000 }, (_, index) => `/bulk-${index}/`),
  ];
  const beforeState = {
    version: 1,
    urls: { "/contact/": { contentHash: "known", updatedAt: "2026-01-01", state: "submitted", submittedAt: "2026-01-01T00:00:00.000Z" } },
  };
  writeJson(statePath(target), beforeState);
  const mock = makeFetch({ submitStatus: 429, childRoutes });
  const result = await run(target, { submit: true, fetchImpl: mock.fetchImpl });
  assert.equal(result.submissionStatus, "RATE_LIMITED");
  assert.equal(result.httpStatus, 429);
  assert.equal(mock.calls.filter((call) => call.method === "POST").length, 1);
  assert.equal(result.batches.length, 1);
  assert.deepEqual(readState(target), beforeState);
});

test("stale builds, wrong domains, and wrong keys are blocked", async () => {
  const stale = prepareWork("stale-build");
  const manifestFile = path.join(stale.target, ".cache", "build-manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  manifest.buildId = "sha256:stale";
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  await assert.rejects(() => run(stale.target, { submit: true, fetchImpl: makeFetch().fetchImpl }), /Local build inputs changed/);

  const wrongDomain = prepareWork("wrong-domain");
  const mock = makeFetch({ childOrigin: "https://wrong.test" });
  await assert.rejects(() => run(wrongDomain.target, { submit: false, fetchImpl: mock.fetchImpl }), /cross-origin child/);

  const wrongKey = prepareWork("wrong-key");
  await assert.rejects(() => run(wrongKey.target, { submit: false, fetchImpl: makeFetch({ keyText: "wrong" }).fetchImpl }), /key file/);
});

test("the formal POST payload exactly matches the dry-run payload", async () => {
  const { target } = prepareWork("payload-equality");
  const dry = makeFetch();
  const dryRun = await run(target, { submit: false, fetchImpl: dry.fetchImpl });
  const submit = makeFetch({ submitStatus: 202 });
  await run(target, { submit: true, fetchImpl: submit.fetchImpl });
  const post = submit.calls.find((call) => call.method === "POST");
  assert.deepEqual(JSON.parse(post.body), dryRun.payload);
});

test("CLI works from English, Chinese, spaced and mixed paths, and module import has no side effect", async () => {
  const scenarios = [
    ["plain-path", templateRoot],
    ["中文路径", templateRoot],
    ["path with spaces", templateRoot],
    ["中文 path mixed", os.tmpdir()],
  ];
  for (const [label, cwd] of scenarios) {
    const target = path.join(workRoot, "cli", label);
    copyEngine(target);
    fs.symlinkSync(path.join(templateRoot, "web/node_modules"), path.join(target, "web/node_modules"), "dir");
    const fixture = createSite(target);
    const { manifest } = fixture;
    writeJson(path.join(target, ".cache/build-manifest.json"), manifest);
    writeJson(path.join(target, ".cache/build-manifest.json"), { ...manifest, buildId: manifest.buildId });

    const script = path.join(target, "scripts/push-indexnow.mjs");
    const mockFile = path.join(target, ".cache/indexnow-fetch-mock.mjs");
    fs.writeFileSync(mockFile, `globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const body = (value, type) => ({
    status: 200,
    headers: { get: (name) => (name.toLowerCase() === "content-type" ? type : null) },
    text: async () => value,
    json: async () => JSON.parse(value),
  });
  if (init.method === "POST") return { status: 200, headers: { get: () => null }, text: async () => "", json: async () => ({}) };
  if (url.pathname === "/build-meta.json") return body(JSON.stringify({ buildId: process.env.ONLINE_BUILD_ID }), "application/json");
  if (url.pathname === "/${key}.txt") return body("${key}", "text/plain");
  if (url.pathname === "/sitemap-index.xml") return body(\`<sitemapindex><loc>\${url.origin}/sitemap-0.xml</loc></sitemapindex>\`, "application/xml");
  if (url.pathname === "/sitemap-0.xml") return body(\`<urlset><loc>\${url.origin}/</loc><loc>\${url.origin}/contact/</loc></urlset>\`, "application/xml");
  return body("<!doctype html><html><body>fixture</body></html>", "text/html");
};`);
    const env = {
      ...process.env,
      ONLINE_BUILD_ID: manifest.buildId,
    };
    const child = spawnSync(process.execPath, [
      "--import", pathToFileURL(mockFile).href, script, "--dry-run",
    ], { cwd, env, encoding: "utf8" });
    assert.equal(child.status, 0, `${label}: ${child.stderr}`);
    const output = JSON.parse(child.stdout);
    assert.equal(output.dryRun, true);
    assert.equal(output.payload.keyLocation, `${siteUrl}/${key}.txt`);
    assert.ok(output.payload.urlList.every((url) => url.startsWith(`${siteUrl}/`)));
    assert.equal(fs.existsSync(path.join(target, ".cache/indexnow-state.json")), false);

    const importChild = spawnSync(process.execPath, [
      "--input-type=module", "-e",
      "const { pathToFileURL } = await import('node:url'); const script = process.env.INDEXNOW_SCRIPT; await import(pathToFileURL(script).href); console.log('import-only');",
    ], {
      cwd, env: { ...env, INDEXNOW_SCRIPT: script }, encoding: "utf8",
    });
    assert.equal(importChild.status, 0, `${label}: ${importChild.stderr}`);
    assert.equal(importChild.stdout.trim(), "import-only");
  }
});
