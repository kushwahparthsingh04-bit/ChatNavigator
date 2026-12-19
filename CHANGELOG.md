# Changelog

## 1.0.0 — unsigned candidate

- Added five Firefox MV3 conversation adapters and a shared, event-driven index.
- Added search across prompts and replies, exact-target checks, bounded scan and jump operations, interruption handling and a windowed outline.
- Added floating and docked positions, per-site preferences, keyboard controls, light and dark modes, custom accents and optional answer previews.
- Added local copy and text or Markdown downloads, a toolbar control panel and optional expiring, account-scoped prompt storage.
- Added synthetic DOM tests, a desktop Firefox smoke harness, reproducible ZIP packaging and read-only GitHub Actions verification.

### Pre-release review

- Reset version 1 caches and require new consent. Validate live account and prompt evidence, bound stored snapshots and reject conflicting writes from other tabs.
- Isolate outgoing DOM and async operations across chat or account changes. Clear hidden rows and download URLs on reset and hide the panel on extension unload.
- Handle hidden and recycled turns, duplicate site IDs, stale jump targets, streamed previews and back navigation. Use recorded scan positions to reach distant turns and recheck text before highlighting.
- Include the MIT notice in every extension ZIP. Validate release versions, check the built archive and exercise multi-tab, private-window and reinstall behavior in Firefox.
