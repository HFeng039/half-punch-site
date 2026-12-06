# Changelog

### Initial public release

- Published the accepted Half Punch guide site and production deployment configuration.

## 1.0.1 - 2026-12-04

### Fixed

- BUG-001: initialized-site CI now builds template fixtures before `test:site`, which independently runs formal validation and browser regression; both CI jobs also run local unit regression.
- BUG-002: browser coverage extends from fixtures to the validated real site when a formal `web/dist/` build is present, across all published pages and three viewports.
- BUG-003: legal and article URLs wrap long Roblox links instead of causing mobile horizontal overflow.
- BUG-004: info, success, and warning callouts use theme-aware translucent backgrounds with readable foreground contrast.
- BUG-005: accent buttons derive an explicit accessible foreground token instead of assuming white text.
- BUG-006: IndexNow builds an absolute HTTPS key URL, prints the exact dry-run payload, reports real HTTP status semantics, keeps HTTP 202 pending, preserves existing state on failures, stops on rate limits, and resolves CLI and project paths safely across symlinked, Chinese, and spaced paths.

### Changed

- Bumped the template schema and package version to 1.0.1.
- Added local-only IndexNow protocol and path compatibility regression tests.
