# Content Contract

This document describes the machine-enforced content contract for Game Site Astro Template 1.0.1. `web/src/lib/content-schema.mjs` is the executable source of truth. A valid JSON shape is not sufficient by itself: pages must also be registered and published in `game/pages.json`.

The formal `game/` directory starts uninitialized and contains no example business content. Test fixtures live only under `examples/`.

## Global Rules

- Unknown fields are rejected at every schema-defined object level.
- Required fields on published pages must be present and valid.
- Optional values use the documented default; invalid types and enum values never fall back silently.
- Draft pages may omit content. They are excluded from routes, navigation, Sitemap, and build output.
- Every string rendered as inline content is parsed by the shared restricted Markdown implementation.
- Raw HTML, unsupported Markdown blocks, script/style injection, and unsafe URL schemes are rejected.
- Internal Markdown links may target `/` or root-relative routes only. Each target must identify a published page.
- External links use HTTP or HTTPS only and must not contain credentials.
- Public assets are root-relative paths under the active `game/public/` directory, must exist, and must be regular files rather than symbolic links.
- Dates use `YYYY-MM-DD`. Times belong to pages or business JSON as defined below; the build never refreshes them automatically.
- A `sources` value may be empty. Each source requires `label`, `url`, and `verifiedAt`; `url` must use HTTP or HTTPS. Source presence is format validation only and does not imply online fact checking.

## Page Registration

`game/pages.json` is the only authority for page routes, publication state, page SEO, navigation, `publishedAt`, and `updatedAt`.

Valid page types are `home`, `article`, `catalog`, `catalog-detail`, `codes`, `updates`, `about`, `contact`, `privacy`, and `custom`. Valid status values are `published` and `draft`.

Route rules:

- The home route is exactly `/`; no other page may use it.
- Non-home routes start and end with `/`.
- Segments contain lowercase ASCII letters, numbers, and hyphens only.
- Empty segments, repeated slashes, `..`, query strings, hashes, and file extensions are rejected.
- Reserved build paths and the active IndexNow key path are rejected.
- Page IDs, routes, titles, and descriptions must be unique.
- A catalog detail references its catalog data with `dataFile` and the exact item with `itemId`.
- Unregistered catalog items do not receive detail URLs or links.
- A published custom page requires `componentId`, and its component must exist in the restricted registry.

## Restricted Inline Markdown

Inline Markdown supports exactly:

- `**bold**`
- `*italic*`
- `` `inline code` ``
- `[label](target)`

Links use these targets:

- Internal: root-relative paths ending in the registered page route, optionally followed by a fragment.
- External: `http:` or `https:` URLs without credentials.
- Protocol-relative and unknown schemes are rejected.

The same shared parser is used by Node validation and Astro rendering.

## Semantic Content Blocks

Every block has a required `type`. Block arrays may be empty only where a parent field explicitly says so. The seven block shapes are:

### paragraph

Required: `text` containing one restricted inline Markdown paragraph.

### list

Required: `items` as a non-empty array of inline Markdown strings. Optional `ordered` defaults to unordered and must be boolean when present.

### steps

Required: `items` as a non-empty array of inline Markdown strings. Rendering adds visible numeric step order.

### table

Required: `columns` as a non-empty array and `rows` as an array. A column has `key`, `label`; keys are lowercase ASCII identifiers and are unique. A row may omit a declared key. Cell values are string, finite number, boolean, or `null`; omitted or null cells display as `Unknown` and are not changed to zero.

### image

Required: `src` and `alt`. `src` is a public asset that exists under the active game public directory. Optional `caption` defaults to no caption and supports inline Markdown.

### callout

Required: `text` as inline Markdown. Optional `tone` defaults to `info`; valid values are `info`, `success`, and `warning`. Optional `title` supports inline Markdown and defaults to no title.

### faq

Required: `items` as a non-empty array. Each item requires `question` and `answer`; `answer` supports inline Markdown.

## Sections

Sections are objects with `id`, `heading`, and optional `blocks`. Section IDs are lowercase ASCII identifiers and unique within the containing array. `blocks` defaults to an empty array.

Home sections may be empty. Article sections must contain at least one section. Privacy supplemental sections may be empty.

## Content Types

### home

Fields:

- `heading`: required non-empty text.
- `summary`: required non-empty text.
- `featuredPageIds`: required array; every ID must identify a published page.
- `sections`: optional array; defaults to empty.

### article

Fields:

- `heading`: required non-empty text.
- `summary`: required non-empty text.
- `sections`: required non-empty section array.

### catalog and catalog-detail

Both page types validate the same catalog document.

Fields:

- `heading`: required non-empty text.
- `intro`: required non-empty text.
- `fields`: required non-empty array.
- `items`: required array; it may represent an empty catalog.

A field has:

- `key`: required lowercase ASCII identifier, unique in the catalog.
- `label`: required non-empty text.
- `type`: required enum `string`, `number`, `boolean`, or `date`.
- `unit`: optional non-empty text.
- `sortable`, `filterable`, `showInList`: optional booleans.

An item has:

- `id`: required lowercase ASCII identifier, unique in the catalog.
- `name`: required non-empty text.
- `description`: optional inline Markdown; absent or null renders as no description.
- `image`: optional public asset; absent or null renders as no image.
- `attributes`: optional object; defaults to empty. Keys must match declared fields, and values must match the declared type or be null. Unknown attributes are rejected and missing attributes are never completed with zero.
- `obtaining`: optional non-empty string array; absent or null defaults to an empty array.
- `sources`: optional source array; defaults to empty.
- `relatedPageIds`: required array; every ID must identify a published page.

A catalog detail must point to an existing item in the same data file and have a published catalog page owning that file. Catalog summary links are generated only from published detail registrations.

### codes

Fields:

- `heading`: required non-empty text.
- `intro`: required non-empty text.
- `codes`: required array.
- `redeemSteps`: required non-empty array of inline Markdown strings.
- `faq`: optional array; when present it may contain only `faq` blocks; defaults to empty.

A code has:

- `code`: required unique non-empty text.
- `reward`: optional inline Markdown.
- `status`: required enum `active`, `expired`, or `unknown`.
- `verifiedAt`: optional date.
- `expiresAt`: optional date.
- `sources`: optional source array; defaults to empty.

An empty `codes` array is valid only when `intro` and redemption guidance explain the real empty state.

### updates

Fields:

- `heading`: required non-empty text.
- `intro`: required non-empty text.
- `entries`: required array.

An entry has:

- `id`: required lowercase ASCII identifier, unique in the document.
- `title`: required non-empty text.
- `type`: required enum `update` or `event`.
- `releasedAt`: required date.
- `summary`: required non-empty inline Markdown.
- `changes`: required non-empty array of inline Markdown strings.
- `sources`: optional source array; defaults to empty.

### about

Fields:

- `introduction`: required non-empty text.
- `contentScope`: required non-empty array of text values.
- `editorialPolicy`: required non-empty text.

### contact

Contact pages have no content JSON. The site configuration must provide at least one of `contact.email` or `contact.operatorName`.

### privacy

`dataFile` is optional. Without it, the engine renders its static baseline privacy policy. With it, the document has:

- `supplementalSections`: optional section array; defaults to empty.

### custom

Custom pages do not load content JSON. A published custom page requires a valid `componentId`; the matching component is registered by filename through the restricted Astro glob. The dynamic route wraps the component in the shared layout, and a missing component blocks the build.

## Validation Boundary

Schema validation checks structure, types, references, public asset existence, safe links, and publication relationships. It does not verify game facts, contact external services, refresh verification dates, generate content, or decide whether a fictional claim is accurate.
