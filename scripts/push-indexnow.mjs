#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { preflight } from "../web/scripts/preflight.mjs";

const templateRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENDPOINT = "https://api.indexnow.org/indexnow";
const BATCH_SIZE = 10000;
const STATUS_LABELS = {
  200: "SUCCESS",
  202: "ACCEPTED_PENDING",
  400: "FAILED",
  403: "FAILED",
  422: "FAILED",
  429: "RATE_LIMITED",
};

function parseArguments(argv) {
  const options = { mode: "all", routes: [], submit: false };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--changed") options.mode = "changed";
    else if (value === "--routes") {
      options.mode = "routes";
      const raw = argv[++index];
      if (typeof raw !== "string" || raw.trim() === "") throw new Error("--routes requires one or more comma-separated URLs");
      options.routes.push(...raw.split(",").map((entry) => entry.trim()).filter(Boolean));
    } else if (value === "--submit") options.submit = true;
    else if (value === "--dry-run") options.submit = false;
    else throw new Error(`Unknown argument: ${value}`);
  }
  return options;
}

function normalizeRoute(route, origin) {
  let url;
  try {
    url = new URL(route, `${origin}/`);
  } catch {
    throw new Error(`Invalid route URL: ${route}`);
  }
  if (url.origin !== origin || url.pathname.includes("//") || url.pathname.includes("..") || url.search || url.hash) {
    throw new Error(`Route must be same-origin and path-only: ${route}`);
  }
  return url.pathname === "/" ? "/" : `${url.pathname.replace(/\/+$/, "")}/`;
}

function readState(cachePath) {
  if (!fs.existsSync(cachePath)) throw new Error(`Success manifest is missing: ${cachePath}`);
  return JSON.parse(fs.readFileSync(cachePath, "utf8"));
}

function readOptionalState(cachePath) {
  return fs.existsSync(cachePath) ? readState(cachePath) : { version: 1, urls: {} };
}

function submissionStatus(httpStatus) {
  return STATUS_LABELS[httpStatus] ?? "FAILED";
}

function isAcceptedStatus(httpStatus) {
  return [200, 202].includes(httpStatus);
}

async function onlineGate({ site, manifest, desired, deleted, fetchImpl = fetch }) {
  const origin = site.siteUrl;
  const fetchJson = async (pathname) => {
    const response = await fetchImpl(`${origin}${pathname}`, { redirect: "manual" });
    if (response.status !== 200) throw new Error(`Online gate failed for ${pathname}: HTTP ${response.status}`);
    return response.json();
  };
  const onlineMeta = await fetchJson("/build-meta.json");
  if (onlineMeta.buildId !== manifest.buildId) throw new Error(`Online buildId mismatch: local ${manifest.buildId}, online ${onlineMeta.buildId}`);
  const keyResponse = await fetchImpl(`${origin}/${site.indexNow.key}.txt`, { redirect: "manual" });
  if (keyResponse.status !== 200 || await keyResponse.text() !== site.indexNow.key) throw new Error("Online IndexNow key file does not match configuration");
  const sitemapResponse = await fetchImpl(`${origin}/sitemap-index.xml`, { redirect: "manual" });
  if (sitemapResponse.status !== 200) throw new Error("Online sitemap index is unavailable");
  const children = [...(await sitemapResponse.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]).href);
  const onlineUrls = new Set();
  for (const child of children) {
    if (!child.startsWith(`${origin}/`)) throw new Error(`Online sitemap has cross-origin child: ${child}`);
    const childResponse = await fetchImpl(child, { redirect: "manual" });
    if (childResponse.status !== 200) throw new Error(`Online child sitemap unavailable: ${child}`);
    for (const match of (await childResponse.text()).matchAll(/<loc>(.*?)<\/loc>/g)) onlineUrls.add(new URL(match[1]).href);
  }
  const missingUrls = desired.filter((route) => !onlineUrls.has(`${origin}${route}`));
  if (missingUrls.length) throw new Error(`Desired URLs are absent from the live sitemap: ${missingUrls.join(", ")}`);
  for (const route of desired) {
    const response = await fetchImpl(`${origin}${route}`, { redirect: "manual" });
    if (response.status !== 200) throw new Error(`Live target page is not available: ${route} HTTP ${response.status}`);
  }
  for (const route of deleted) {
    const response = await fetchImpl(`${origin}${route}`, { redirect: "manual" });
    const location = response.headers.get("location");
    const mutationTarget = response.headers.get("location") ? new URL(location, `${origin}${route}`).href : null;
    const isMutationRedirect = [301, 302, 307, 308].includes(response.status) && desired.some((target) => `${origin}${target}` === mutationTarget);
    if (!isMutationRedirect && ![404, 410].includes(response.status)) {
      throw new Error(`Deleted URL must return HTTP 404/410 or redirect to a notified target: ${route} HTTP ${response.status}`);
    }
  }
  return { children, onlineUrls };
}

async function requireMutationRedirect(oldUrl, desiredUrls, fetchImpl) {
  const response = await fetchImpl(oldUrl, { redirect: "manual" });
  const location = response.headers.get("location");
  if (![301, 302, 307, 308].includes(response.status) || !location || !desiredUrls.includes(new URL(location, oldUrl).href)) {
    throw new Error(`URL mutation redirect validation failed for ${oldUrl}`);
  }
}

export async function runIndexNow({
  fetchImpl = fetch,
  submit = false,
  mode = "all",
  routes = [],
  engineRoot = path.join(templateRoot, "web"),
  cachePath = path.join(templateRoot, ".cache"),
  templateRoot: executionRoot = templateRoot,
} = {}) {
  const manifestPath = path.join(cachePath, "build-manifest.json");
  const statePath = path.join(cachePath, "indexnow-state.json");
  const gameDir = path.join(executionRoot, "game");
  const context = preflight({ engineRoot, gameDir, requirePublishedHome: true });
  const manifest = readState(manifestPath);
  const current = computeCurrent(manifest, context);
  if (context.site.indexNow.enabled !== true || !/^[a-f0-9]{32}$/.test(context.site.indexNow.key ?? "")) {
    throw new Error("IndexNow is disabled or its key is invalid; submission is blocked");
  }
  if (manifest.buildId !== context.buildId) throw new Error("Local build inputs changed after the success manifest was written");
  const state = readOptionalState(statePath);
  let desired = [];
  let deleted = [];
  if (mode === "all") desired = current.map((entry) => entry.route);
  if (mode === "routes") {
    const requested = routes.map((route) => normalizeRoute(route, context.site.siteUrl));
    desired = requested.filter((route) => current.some((entry) => entry.route === route));
    deleted = requested.filter((route) => !current.some((entry) => entry.route === route));
    if (!desired.length && !deleted.length) throw new Error("No recognized routes were supplied");
  }
  if (mode === "changed") {
    const stateUrls = state.urls ?? {};
    desired = current.filter((entry) => {
      const previous = stateUrls[entry.route];
      return !previous || previous.contentHash !== entry.contentHash || previous.updatedAt !== entry.updatedAt;
    }).map((entry) => entry.route);
    deleted = Object.keys(stateUrls).filter((route) => !current.some((entry) => entry.route === route));
    const desiredSet = new Set(desired);
    const added = desired.filter((route) => !stateUrls[route]);
    if (added.length && deleted.length) {
      const candidates = desiredUrls(context.site, added);
      for (const removed of deleted) await requireMutationRedirect(`${context.site.siteUrl}${removed}`, candidates, fetchImpl);
    }
  }
  if (!desired.length && !deleted.length) return { submitted: [], pending: [], deleted: [], dryRun: !submit };
  await onlineGate({ site: context.site, manifest, desired, deleted, fetchImpl });
  const payloadBase = {
    host: new URL(context.site.siteUrl).hostname,
    key: context.site.indexNow.key,
    keyLocation: new URL(`/${context.site.indexNow.key}.txt`, context.site.siteUrl).href,
  };
  const urlList = [...desired, ...deleted].map((route) => `${context.site.siteUrl}${route}`);
  const payloads = [];
  for (let offset = 0; offset < urlList.length; offset += BATCH_SIZE) {
    payloads.push({ ...payloadBase, urlList: urlList.slice(offset, offset + BATCH_SIZE) });
  }
  if (!submit) {
    return {
      submitted: desired,
      pending: [],
      deleted,
      dryRun: true,
      payload: payloads[0],
      payloads,
      stateWritten: false,
    };
  }
  const endpoint = "https://api.indexnow.org/indexnow";
  const submitted = [];
  const pending = [];
  const batchResults = [];
  let httpStatus;
  let failedStatus;
  for (const [index, payload] of payloads.entries()) {
    const batch = payload.urlList;
    const response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    httpStatus = response.status;
    const status = submissionStatus(httpStatus);
    if (!isAcceptedStatus(httpStatus)) {
      batchResults.push({ index, urlCount: batch.length, httpStatus, submissionStatus: status, stateWritten: false });
      failedStatus = status;
      break;
    }
    let accepted = batch;
    let batchPending = [];
    if (response.status === 202) batchPending = batch;
    else {
      const body = await response.text();
      if (body) {
        const parsed = JSON.parse(body);
        accepted = parsed.submitted ?? batch;
        batchPending = parsed.pending ?? [];
      }
    }
    if (response.status === 200) {
      updateState(state, context.site.siteUrl, accepted, "submitted", current);
      updateState(state, context.site.siteUrl, batchPending, "pending", current);
      submitted.push(...accepted.map((href) => normalizeRoute(href, context.site.siteUrl)));
      pending.push(...batchPending.map((href) => normalizeRoute(href, context.site.siteUrl)));
    } else {
      updateState(state, context.site.siteUrl, batchPending, "pending", current);
      pending.push(...batchPending.map((href) => normalizeRoute(href, context.site.siteUrl)));
    }
    if (response.status === 200 && deleted.length) {
      for (const route of deleted) delete state.urls[route];
    } else if (response.status === 202 && deleted.length) {
      for (const route of deleted) state.urls[route] = { ...(state.urls[route] ?? {}), state: "deleted", submittedAt: new Date().toISOString() };
    }
    fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
    batchResults.push({ index, urlCount: batch.length, httpStatus, submissionStatus: status, stateWritten: true });
  }
  return {
    submitted,
    pending,
    deleted,
    dryRun: false,
    httpStatus: httpStatus ?? null,
    submissionStatus: failedStatus ?? (batchResults.some((entry) => entry.httpStatus === 202) ? "ACCEPTED_PENDING" : "SUCCESS"),
    batches: batchResults,
    stateWritten: batchResults.some((entry) => entry.stateWritten),
  };
}

function desiredUrls(site, routes) {
  return routes.map((route) => `${site.siteUrl}${route}`);
}

function computeCurrent(manifest, context) {
  const byRoute = new Map(manifest.pages.map((entry) => [entry.route, entry]));
  return context.published.map((page) => {
    const reported = byRoute.get(page.route);
    if (!reported || reported.updatedAt !== page.updatedAt) throw new Error(`Success manifest is stale for ${page.route}`);
    return reported;
  });
}

function updateState(state, origin, routes, status, current) {
  const now = new Date().toISOString();
  for (const href of routes) {
    const route = normalizeRoute(href, origin);
    const source = current.find((entry) => entry.route === route);
    state.urls[route] = {
      contentHash: source?.contentHash ?? null,
      updatedAt: source?.updatedAt ?? null,
      state: status === "submitted" && source ? "submitted" : status,
      submittedAt: now,
    };
  }
}

function isCliEntry() {
  if (!process.argv[1]) return false;
  try {
    const entry = fs.realpathSync(path.resolve(process.argv[1]));
    const moduleFile = fs.realpathSync(fileURLToPath(import.meta.url));
    return pathToFileURL(entry).href === pathToFileURL(moduleFile).href;
  } catch {
    return false;
  }
}

if (isCliEntry()) {
  try {
    const result = await runIndexNow(parseArguments(process.argv.slice(2)));
    console.log(JSON.stringify(result, null, 2));
    if (result?.submissionStatus && !["SUCCESS", "ACCEPTED_PENDING"].includes(result.submissionStatus)) process.exitCode = 1;
  } catch (error) {
    console.error(`push-indexnow: ${error.message}`);
    process.exitCode = 1;
  }
}
