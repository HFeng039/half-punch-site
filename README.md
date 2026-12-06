# Game Site Astro Template

This is a static, data-driven Astro template for independent game guide sites. The production engine is under `web/`; every site identity, route, page, content file, theme token, and public asset is declared under `game/`.

## Commands

Run all commands from `web/` unless noted.

```sh
npm run dev
npm run check
npm run test:unit
npm run template-check
npm run test:browser
node ../scripts/init-site.mjs --name "Game Name" --platform roblox --domain "example.test" --email "editor@example.test"
npm run test:site
node ../scripts/push-indexnow.mjs --changed
node ../scripts/push-indexnow.mjs --routes /old/,/new/ --submit
```

`npm run dev` supports an uninitialized template through the local setup panel. `npm run template-check` builds the Roblox and Steam fixtures into isolated output. `npm run test:site` runs the full formal-site gate and then checks the initialized site in a real browser; it blocks an uninitialized or placeholder site.

`npm run build` also runs preflight, but it is not a substitute for `npm run validate`. IndexNow defaults to dry-run and sends a request only with explicit `--submit`.

The browser suite checks both Roblox and Steam fixtures in three viewports. When `web/dist/index.html` exists after `npm run validate`, it also serves and checks the real site's published pages, including navigation, overflow, assets, codes copy, catalog behavior, article TOC, GA4 consent, and the formal-origin analytics gate.

An IndexNow dry-run prints the exact JSON payload (`host`, `key`, `keyLocation`, and `urlList`) without writing submission state or sending a request. A submit reports `SUCCESS` for HTTP 200, `ACCEPTED_PENDING` for HTTP 202, `FAILED` for HTTP 400/403/422, and `RATE_LIMITED` for HTTP 429; pending acceptance does not imply indexing.

## Site Contract

- `game/site.json` owns identity, contact, basic SEO, GA4, and IndexNow configuration.
- `game/pages.json` is the sole authority for publishing, routes, SEO, navigation, and page dates.
- `game/data/`, `game/ui/`, and `game/public/` contain content, presentation, and assets only.
- `docs/SPECIFICATION.md` and `docs/CONTENT_CONTRACT.md` define the frozen machine-valid contract.
- `.local/` is local audit evidence and is never part of the template or release.

See [docs/DEPLOY_CHECKLIST.md](docs/DEPLOY_CHECKLIST.md) before any authorized deployment.
