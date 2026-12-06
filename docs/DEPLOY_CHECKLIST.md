# Deployment Checklist

M4 requires explicit user authorization. Items marked `[M4 实机核对]` are operational checks that cannot be completed by this local template release.

## Repository And Site Preparation

1. Create a private repository from this local template and configure GitHub as the remote only after explicit M4 authorization. Do not include `.local/`, caches, build output, credentials, or local audit history.
2. Run `node scripts/init-site.mjs` with exactly `--name`, `--platform`, `--domain`, and `--email`. Initialization refuses real existing content and has no `--force`.
3. Replace draft pages with complete published data in `game/pages.json`, then add content, UI, and public assets under `game/`.
4. Run `npm run check`, `npm run validate`, and `npm run test:browser` locally. Do not deploy after a failed or skipped gate.
5. Configure the GitHub private repository, Cloudflare Pages build command `npm run build` in `web/`, output directory `web/dist/`, and the locked Node version. `[M4 实机核对]`

## Cloudflare Pages

- Use the classic Pages build path. Avoid the newer Workers project entry unless it is separately revalidated. `[M4 实机核对]`
- Confirm production and preview environments receive the same build command and environment. Preview must remain non-crawlable through `_headers`. `[M4 实机核对]`
- Verify `/_headers` is applied: preview `noindex`, immutable fingerprinted assets, `build-meta.json` no-store, and correct security headers. `[M4 实机核对]`
- Confirm `web/dist/404.html` renders as a real HTTP 404, not HTTP 200. `[M4 实机核对]`

## DNS And Domain

1. Remove only conflicting parked-domain `A`/`AAAA` records before adding Cloudflare DNS records. Do not delete unrelated DNS. `[M4 实机核对]`
2. Add the bare production domain and `www` binding in Cloudflare Pages. `[M4 实机核对]`
3. Create a dynamic redirect rule from `www.<domain>` to `https://<domain>`, preserving scheme and path. `[M4 实机核对]`
4. Verify HTTPS certificate issuance, apex and `www` responses, and no redirect loop. `[M4 实机核对]`

## Post-Deploy Verification

1. Download `/build-meta.json`, verify `Cache-Control: no-store`, and compare its `buildId` with the local successful validation report.
2. Verify every published page returns HTTP 200, each canonical matches its route, every image and font loads, and 404 behavior is real.
3. Verify preview-domain responses are `noindex` and cannot be crawled. `[M4 实机核对]`
4. Validate `/robots.txt`, `/sitemap-index.xml`, every same-origin child sitemap, and all published URLs.
5. Add the domain in Google Search Console and submit the sitemap. `[M4 实机核对]`
6. Confirm the IndexNow key TXT is publicly served byte-for-byte.
7. Run `node scripts/push-indexnow.mjs` first as dry-run. Confirm the printed payload has the production host, same-origin `keyLocation`, and only URLs from the live sitemap. Use `--changed` for updates or `--routes /old/,/new/` for mutations. Use `--submit` only after all online gates pass. `[M4 实机核对]`
8. After submission, verify the reported HTTP status and real page status. HTTP 200 is `SUCCESS`; HTTP 202 is only `ACCEPTED_PENDING`; HTTP 400/403/422 are `FAILED`; HTTP 429 is `RATE_LIMITED` and stops later batches. Never rerun 202 as if it had already succeeded. `[M4 实机核对]`

## Operational Boundaries

- Never deploy from a build whose input buildId drifted or whose success manifest is missing.
- Never bypass deleted-URL 404/410 validation or mutation redirect validation.
- Never store advertising configuration or `ads.txt`; this template intentionally has no advertising system.
- Keep `.cache/` local. Do not commit success or IndexNow state caches.
