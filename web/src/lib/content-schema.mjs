import fs from "node:fs";
import path from "node:path";
import { parseInlineMarkdown, extractInlineLinks } from "./inline-markdown.mjs";
import { readJsonFile, safeJoin } from "./game-loader.mjs";

const BLOCK_TYPES = new Set(["paragraph", "list", "steps", "table", "image", "callout", "faq"]);

function fail(message) {
  throw new Error(message);
}

function object(value, label, allowed, optional = false) {
  if (value === undefined && optional) return {};
  if (value === null || Array.isArray(value) || typeof value !== "object") fail(`${label} must be an object`);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (unknown.length) fail(`${label} has unknown fields: ${unknown.join(", ")}`);
  return value;
}

function text(value, label, { required = true } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string" || value.trim() === "") fail(`${label} must be a non-empty string`);
  parseInlineMarkdown(value);
  return value;
}

function optionalText(value, label) {
  if (value === undefined || value === null) return null;
  return text(value, label);
}

function isoDate(value, label, required = false) {
  if (value === undefined || value === null) {
    if (required) fail(`${label} is required`);
    return null;
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(`${label} must be YYYY-MM-DD`);
  return value;
}

function stringArray(value, label) {
  if (!Array.isArray(value) || value.length === 0) fail(`${label} must be a non-empty array`);
  return value.map((entry, index) => text(entry, `${label}[${index}]`));
}

function validateSources(value, label) {
  if (!Array.isArray(value)) fail(`${label} must be an array`);
  return value.map((source, index) => {
    const item = object(source, `${label}[${index}]`, new Set(["label", "url", "verifiedAt"]));
    text(item.label, `${label}[${index}].label`);
    if (typeof item.url !== "string" || !/^https?:\/\/\S+$/.test(item.url)) {
      fail(`${label}[${index}].url must use HTTP or HTTPS`);
    }
    isoDate(item.verifiedAt, `${label}[${index}].verifiedAt`);
    return item;
  });
}

function assertInternalLinks(value, pages, label) {
  for (const href of extractInlineLinks(value)) {
    const clean = href.split("#", 1)[0];
    if (clean === "" || clean.startsWith("/")) {
      const route = clean === "/" ? "/" : `${clean.replace(/\/+$/, "")}/`;
      const match = pages.find((page) => page.status === "published" && page.route === route);
      if (!match) fail(`${label} links to a draft or unknown page: ${href}`);
    }
  }
}

function validatePublicAsset(gameDir, assetPath, label) {
  if (typeof assetPath !== "string" || !assetPath.startsWith("/") || assetPath.includes("..")) {
    fail(`${label} must be a root-relative public asset path`);
  }
  const target = safeJoin(path.join(gameDir, "public"), assetPath.slice(1));
  if (!fs.existsSync(target)) fail(`${label} does not exist: ${assetPath}`);
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) fail(`${label} must not be a symbolic link: ${assetPath}`);
  if (!stat.isFile()) fail(`${label} is not a regular file: ${assetPath}`);
  return target;
}

function validateBlock(value, gameDir, label) {
  const block = object(value, label, new Set(["type", "text", "ordered", "items", "columns", "rows", "src", "alt", "caption", "priority", "tone", "title", "question", "answer"]));
  if (!BLOCK_TYPES.has(block.type)) fail(`${label}.type is not a supported semantic block`);
  switch (block.type) {
    case "paragraph":
      object(block, label, new Set(["type", "text"]));
      block.text = text(block.text, `${label}.text`);
      return block;
    case "list":
    case "steps":
      object(block, label, new Set(block.type === "list" ? ["type", "ordered", "items"] : ["type", "items"]));
      if (block.type === "list" && block.ordered !== undefined && typeof block.ordered !== "boolean") {
        fail(`${label}.ordered must be boolean`);
      }
      block.items = stringArray(block.items, `${label}.items`);
      return block;
    case "table": {
      object(block, label, new Set(["type", "columns", "rows"]));
      if (!Array.isArray(block.columns) || block.columns.length === 0) fail(`${label}.columns must be non-empty`);
      const keys = new Set();
      block.columns = block.columns.map((column, index) => {
        const item = object(column, `${label}.columns[${index}]`, new Set(["key", "label"]));
        if (typeof item.key !== "string" || !/^[a-z0-9-]+$/.test(item.key)) fail(`${label}.columns[${index}].key is invalid`);
        if (keys.has(item.key)) fail(`${label} has a duplicate column key: ${item.key}`);
        keys.add(item.key);
        text(item.label, `${label}.columns[${index}].label`);
        return item;
      });
      if (!Array.isArray(block.rows)) fail(`${label}.rows must be an array`);
      block.rows = block.rows.map((row, rowIndex) => {
        const item = object(row, `${label}.rows[${rowIndex}]`, keys);
        return Object.fromEntries([...keys].map((key) => {
          const cell = item[key];
          if (cell !== null && cell !== undefined && typeof cell !== "string" && typeof cell !== "number" && typeof cell !== "boolean") {
            fail(`${label}.rows[${rowIndex}].${key} must be text, number, boolean or null`);
          }
          return [key, cell ?? null];
        }));
      });
      return block;
    }
    case "image": {
      object(block, label, new Set(["type", "src", "alt", "caption", "priority"]));
      validatePublicAsset(gameDir, block.src, `${label}.src`);
      text(block.alt, `${label}.alt`);
      block.caption = optionalText(block.caption, `${label}.caption`);
      if (block.priority !== undefined && block.priority !== "high") fail(`${label}.priority must be "high" or omitted`);
      return block;
    }
    case "callout": {
      object(block, label, new Set(["type", "tone", "title", "text"]));
      if (!["info", "success", "warning"].includes(block.tone ?? "info")) fail(`${label}.tone is invalid`);
      block.tone = block.tone ?? "info";
      block.title = optionalText(block.title, `${label}.title`);
      block.text = text(block.text, `${label}.text`);
      return block;
    }
    case "faq": {
      object(block, label, new Set(["type", "items"]));
      if (!Array.isArray(block.items) || block.items.length === 0) fail(`${label}.items must be non-empty`);
      block.items = block.items.map((item, index) => {
        const entry = object(item, `${label}.items[${index}]`, new Set(["question", "answer"]));
        entry.question = text(entry.question, `${label}.items[${index}].question`);
        entry.answer = text(entry.answer, `${label}.items[${index}].answer`);
        return entry;
      });
      return block;
    }
    default:
      fail(`${label}.type is invalid`);
  }
}

function validateBlocks(value, gameDir, label) {
  if (!Array.isArray(value)) fail(`${label} must be an array`);
  return value.map((block, index) => validateBlock(block, gameDir, `${label}[${index}]`));
}

function validateSections(value, gameDir, label, { allowEmpty = false } = {}) {
  if (!Array.isArray(value)) fail(`${label} must be an array`);
  if (value.length === 0 && !allowEmpty) fail(`${label} must be a non-empty array`);
  const seen = new Set();
  return value.map((section, index) => {
    const item = object(section, `${label}[${index}]`, new Set(["id", "heading", "blocks"]));
    if (typeof item.id !== "string" || !/^[a-z0-9-]+$/.test(item.id)) fail(`${label}[${index}].id is invalid`);
    if (seen.has(item.id)) fail(`${label} has duplicate section id: ${item.id}`);
    seen.add(item.id);
    item.heading = text(item.heading, `${label}[${index}].heading`);
    item.blocks = validateBlocks(item.blocks ?? [], gameDir, `${label}[${index}].blocks`);
    return item;
  });
}

function validateHome(content, gameDir, pages, label) {
  const value = object(content, label, new Set(["heading", "summary", "featuredPageIds", "sections"]));
  value.heading = text(value.heading, `${label}.heading`);
  value.summary = text(value.summary, `${label}.summary`);
  if (!Array.isArray(value.featuredPageIds)) fail(`${label}.featuredPageIds must be an array`);
  const published = new Set(pages.filter((page) => page.status === "published").map((page) => page.id));
  value.featuredPageIds = value.featuredPageIds.map((id, index) => {
    if (typeof id !== "string" || !published.has(id)) fail(`${label}.featuredPageIds[${index}] is not a published page`);
    return id;
  });
  value.sections = validateSections(value.sections ?? [], gameDir, `${label}.sections`, { allowEmpty: true });
  return value;
}

function validateArticle(content, _gameDir, _pages, label) {
  const value = object(content, label, new Set(["heading", "summary", "sections"]));
  value.heading = text(value.heading, `${label}.heading`);
  value.summary = text(value.summary, `${label}.summary`);
  value.sections = validateSections(value.sections, _gameDir, `${label}.sections`);
  return value;
}

function validateCatalog(content, gameDir, pages, label) {
  const value = object(content, label, new Set(["heading", "intro", "fields", "items"]));
  value.heading = text(value.heading, `${label}.heading`);
  value.intro = text(value.intro, `${label}.intro`);
  if (!Array.isArray(value.fields)) fail(`${label}.fields must be an array`);
  const fieldKeys = new Set();
  value.fields = value.fields.map((field, index) => {
    const item = object(field, `${label}.fields[${index}]`, new Set(["key", "label", "type", "unit", "sortable", "filterable", "showInList"]));
    if (typeof item.key !== "string" || !/^[a-z0-9-]+$/.test(item.key) || fieldKeys.has(item.key)) {
      fail(`${label}.fields[${index}].key is invalid or duplicate`);
    }
    fieldKeys.add(item.key);
    text(item.label, `${label}.fields[${index}].label`);
    if (!["string", "number", "boolean", "date"].includes(item.type)) fail(`${label}.fields[${index}].type is invalid`);
    if (item.unit !== undefined && item.unit !== null) text(item.unit, `${label}.fields[${index}].unit`);
    for (const flag of ["sortable", "filterable", "showInList"]) {
      if (item[flag] !== undefined && typeof item[flag] !== "boolean") fail(`${label}.fields[${index}].${flag} must be boolean`);
    }
    return item;
  });
  if (!Array.isArray(value.items)) fail(`${label}.items must be an array`);
  const itemIds = new Set();
  value.items = value.items.map((item, index) => {
    const entry = object(item, `${label}.items[${index}]`, new Set(["id", "name", "description", "image", "attributes", "obtaining", "sources", "relatedPageIds"]));
    if (typeof entry.id !== "string" || !/^[a-z0-9-]+$/.test(entry.id) || itemIds.has(entry.id)) {
      fail(`${label}.items[${index}].id is invalid or duplicate`);
    }
    itemIds.add(entry.id);
    text(entry.name, `${label}.items[${index}].name`);
    entry.description = optionalText(entry.description, `${label}.items[${index}].description`);
    if (entry.image !== undefined && entry.image !== null) validatePublicAsset(gameDir, entry.image, `${label}.items[${index}].image`);
    const attributes = object(entry.attributes ?? {}, `${label}.items[${index}].attributes`, fieldKeys);
    for (const [key, cell] of Object.entries(attributes)) {
      if (!fieldKeys.has(key)) fail(`${label}.items[${index}].attributes has undefined field: ${key}`);
      const type = value.fields.find((field) => field.key === key).type;
      const valid = cell === null || cell === undefined || (type === "string" && typeof cell === "string") || (type === "number" && typeof cell === "number" && Number.isFinite(cell)) || (type === "boolean" && typeof cell === "boolean") || (type === "date" && typeof cell === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cell));
      if (!valid) fail(`${label}.items[${index}].attributes.${key} does not match its declared field type`);
    }
    entry.attributes = attributes;
    if (entry.obtaining === undefined || entry.obtaining === null) entry.obtaining = [];
    else entry.obtaining = stringArray(entry.obtaining, `${label}.items[${index}].obtaining`);
    entry.sources = validateSources(entry.sources ?? [], `${label}.items[${index}].sources`);
    if (!Array.isArray(entry.relatedPageIds)) fail(`${label}.items[${index}].relatedPageIds must be an array`);
    entry.relatedPageIds = entry.relatedPageIds.map((id, relatedIndex) => {
      if (typeof id !== "string" || !pages.some((page) => page.id === id && page.status === "published")) {
        fail(`${label}.items[${index}].relatedPageIds[${relatedIndex}] is not published`);
      }
      return id;
    });
    return entry;
  });
  return value;
}

function validateCodes(content, gameDir, label) {
  const value = object(content, label, new Set(["heading", "intro", "codes", "redeemSteps", "faq"]));
  value.heading = text(value.heading, `${label}.heading`);
  value.intro = text(value.intro, `${label}.intro`);
  if (!Array.isArray(value.codes)) fail(`${label}.codes must be an array`);
  const seen = new Set();
  value.codes = value.codes.map((item, index) => {
    const entry = object(item, `${label}.codes[${index}]`, new Set(["code", "reward", "status", "verifiedAt", "expiresAt", "sources"]));
    text(entry.code, `${label}.codes[${index}].code`);
    if (seen.has(entry.code)) fail(`${label} has duplicate code: ${entry.code}`);
    seen.add(entry.code);
    entry.reward = optionalText(entry.reward, `${label}.codes[${index}].reward`);
    if (!["active", "expired", "unknown"].includes(entry.status)) fail(`${label}.codes[${index}].status is invalid`);
    isoDate(entry.verifiedAt, `${label}.codes[${index}].verifiedAt`);
    isoDate(entry.expiresAt, `${label}.codes[${index}].expiresAt`);
    entry.sources = validateSources(entry.sources ?? [], `${label}.codes[${index}].sources`);
    return entry;
  });
  value.redeemSteps = stringArray(value.redeemSteps, `${label}.redeemSteps`);
  if (value.codes.length === 0 && (value.intro.trim() === "" || value.redeemSteps.length === 0)) {
    fail("An empty codes page must have a real intro and redemption guidance");
  }
  if (value.faq !== undefined && value.faq !== null) {
    const faqBlocks = validateBlocks(value.faq, gameDir, `${label}.faq`);
    if (faqBlocks.some((block) => block.type !== "faq")) fail(`${label}.faq may contain only FAQ blocks`);
    value.faq = faqBlocks;
  } else {
    value.faq = [];
  }
  return value;
}

function validateUpdates(content, _gameDir, label) {
  const value = object(content, label, new Set(["heading", "intro", "entries"]));
  value.heading = text(value.heading, `${label}.heading`);
  value.intro = text(value.intro, `${label}.intro`);
  if (!Array.isArray(value.entries)) fail(`${label}.entries must be an array`);
  const seen = new Set();
  value.entries = value.entries.map((item, index) => {
    const entry = object(item, `${label}.entries[${index}]`, new Set(["id", "title", "type", "releasedAt", "summary", "changes", "sources"]));
    if (typeof entry.id !== "string" || !/^[a-z0-9-]+$/.test(entry.id) || seen.has(entry.id)) {
      fail(`${label}.entries[${index}].id is invalid or duplicate`);
    }
    seen.add(entry.id);
    text(entry.title, `${label}.entries[${index}].title`);
    if (!["update", "event"].includes(entry.type)) fail(`${label}.entries[${index}].type is invalid`);
    isoDate(entry.releasedAt, `${label}.entries[${index}].releasedAt`, true);
    entry.summary = text(entry.summary, `${label}.entries[${index}].summary`);
    entry.changes = stringArray(entry.changes, `${label}.entries[${index}].changes`);
    entry.sources = validateSources(entry.sources ?? [], `${label}.entries[${index}].sources`);
    return entry;
  });
  return value;
}

function validateAbout(content, label) {
  const value = object(content, label, new Set(["introduction", "contentScope", "editorialPolicy"]));
  value.introduction = text(value.introduction, `${label}.introduction`);
  value.contentScope = stringArray(value.contentScope, `${label}.contentScope`);
  value.editorialPolicy = text(value.editorialPolicy, `${label}.editorialPolicy`);
  return value;
}

function validatePrivacy(content, gameDir, label) {
  const value = object(content, label, new Set(["supplementalSections"]));
  value.supplementalSections = validateSections(value.supplementalSections ?? [], gameDir, `${label}.supplementalSections`, { allowEmpty: true });
  return value;
}

function auditContentLinks(content, pages, label) {
  const texts = [];
  const walk = (value) => {
    if (typeof value === "string") texts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(content);
  for (const value of texts) {
    if (/<\s*[a-z][^>]*>|<\s*\/\s*[a-z]/i.test(value)) fail(`${label} contains raw HTML`);
    assertInternalLinks(value, pages, label);
  }
}

export function validateContentForPage(gameDir, pages, site, page) {
  if (page.status !== "published") return null;
  const label = `content for ${page.id}`;
  if (page.type === "custom") {
    if (page.dataFile) fail(`${label}: custom pages cannot load JSON`);
    return null;
  }
  if (page.type === "contact") {
    if (!site.contact.email && !site.contact.operatorName) fail(`${label}: contact configuration is missing`);
    return null;
  }
  if (page.type === "privacy") {
    if (!page.dataFile) return { supplementalSections: [] };
    return validatePrivacy(readJsonFile(gameDir, page.dataFile), gameDir, label);
  }
  if (!page.dataFile) fail(`${label}: dataFile is missing`);
  const content = readJsonFile(gameDir, page.dataFile);
  let result;
  if (page.type === "home") result = validateHome(content, gameDir, pages, label);
  else if (page.type === "article") result = validateArticle(content, gameDir, pages, label);
  else if (page.type === "catalog" || page.type === "catalog-detail") {
    result = validateCatalog(content, gameDir, pages, label);
    if (page.type === "catalog-detail") {
      const item = result.items.find((entry) => entry.id === page.itemId);
      if (!item) fail(`${label}: itemId ${page.itemId} does not exist in ${page.dataFile}`);
      if (!pages.some((entry) => entry.status === "published" && entry.type === "catalog" && entry.dataFile === page.dataFile)) {
        fail(`${label}: no published catalog page owns dataFile ${page.dataFile}`);
      }
      result = { catalog: result, item };
    }
  }
  else if (page.type === "codes") result = validateCodes(content, gameDir, label);
  else if (page.type === "updates") result = validateUpdates(content, gameDir, label);
  else if (page.type === "about") result = validateAbout(content, label);
  else fail(`${label}: unsupported page type ${page.type}`);
  auditContentLinks(result, pages, label);
  return result;
}

export { BLOCK_TYPES };
