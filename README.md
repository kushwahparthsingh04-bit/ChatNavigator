<img src="extension/icon.svg" width="52" alt="">

# ChatNavigator

Navigate long conversations in Firefox with a searchable, local outline. The extension indexes the user turns a page exposes, pairs them with rendered replies and makes no network requests.

**Status** — unsigned v1.0.0 for local testing. Desktop Firefox 140.12.0 or later. The minimum was exercised on Linux. Use a currently maintained Firefox release. The manifest sets an Android floor of 142 for Mozilla's data declaration. Mobile behavior is unverified.

## Install locally

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Choose **Load Temporary Add-on** and select `extension/manifest.json` or the built `dist/ChatNavigator-1.0.0.zip`.
3. Allow the requested website access. Reload existing conversation tabs after installation or extension reload. The Firefox Extensions menu manages site permissions.
4. Open a supported chat. The toolbar popup lets you disable individual platforms, clear saved outlines, reset preferences and choose cache retention.

Temporary installation ends on restart. Firefox Release requires a Mozilla-signed XPI for ordinary permanent installation. No dependency installation or build is needed to load the source.

## Using the outline

- Select a numbered prompt to jump to its verified message. A short outline marks the destination. The two icons at the end of each row copy the prompt and current answer. Missing answers have a disabled button.
- Search matches entire extracted prompts and answers without regard to case. The counter shows matching turns over indexed turns. Use Down from search, arrows, Home and End to move through matches. Enter in search jumps to the first result.
- **Ctrl+Shift+F** requests search focus outside editable fields. Firefox controls shortcut assignment and conflicts. Change it from **about:addons → gear → Manage Extension Shortcuts**. Escape in the panel cancels an operation, returns from a subpage, clears a query or collapses the panel in that order.
- **Scan chat** scrolls toward the beginning, then the end. Its percentage is the current scroll position. Cancel, interact with the page or change tabs to stop. Normal scans attempt to restore the original position. Interrupted scans leave scrolling under your control.
- Drag the header to float, drag the lower corner or focus it and use the arrows to resize. Choose a side in layout settings to dock. Collapse with the minus button. The header also accepts arrow keys to move the panel. The panel overlays the page, so move or collapse it if a native control is underneath.
- The sliders button opens answer previews, docking, seven accent presets, HEX and hue controls, system/light/dark mode and **Apply colors to all sites**. Changes save per platform. Small windows initially open collapsed.
- **Export** copies or downloads all indexed prompts, including those outside the search results. Markdown uses indented literal text. Answers are copied individually. Browser policies can block copying or saving. A download request cannot confirm that the browser finished writing the file.

## Platform coverage

| Platform | HTTPS hosts | Principal DOM cues | Verification |
| --- | --- | --- | --- |
| ChatGPT | chatgpt.com | Author roles, keyed turns, user bubbles and assistant markdown | Synthetic DOM and Firefox, including recycled turns |
| Gemini | gemini.google.com | User queries and model responses | Synthetic DOM and Firefox |
| Claude | claude.ai | Conversation test IDs and response classes | Synthetic DOM and Firefox |
| Perplexity | perplexity.ai and www.perplexity.ai | Query headings, answer containers and prose | Both hosts in DOM tests, one shared adapter in Firefox |
| Grok | grok.com | User and assistant bubbles | Synthetic DOM and Firefox |

No signed-in production site was verified. Platform owners may change layouts independently. See [QA.md](QA.md) for evidence and the live acceptance checklist.

## What the page can hide

- A scan only reaches rendered or scroll-loadable messages. It never opens branches, expands hidden controls, submits requests, reads private APIs or bypasses sign-in. Reaching both scroll edges cannot prove completeness. Wait for loading to settle, scroll manually, then rescan.
- Navigation stops after 22 seconds, scanning after 60 seconds, or either after 500 steps. Very long or slowly loaded histories may need manual scrolling. Offsets recorded during scans help locate unmounted turns. The extension verifies the target after scrolling. A jump scrolls the nearest pane shared with another mounted prompt when available. Mounted targets scroll directly. Virtual turns without a reliable position may need several steps in the target direction or a rescan. In unusual layouts it may choose the wrong pane.
- Duplicate text is retained. Stable DOM IDs enable remounting. Without stable IDs the extension confines uncertain results to mounted nodes. Cached or previously visited virtual turns can be stale after deletions or branch changes. A successful sweep reconciles observed IDs. Missing or changed targets fail verification.
- Only the active rendered representation is available. Streaming answers can be incomplete. Some citation text, visual math, collapsed blocks, media and attachments have no reliable text equivalent. Image alt text or a fallback label is used. There is no OCR. Hidden or unrecognized selectors can yield a partial or empty outline.
- No visible panel can mean denied site access, a disabled platform, or a tab that predates installation. New, logged-out, unsupported and empty pages may have no detectable messages. Offline indexing works on already rendered content.
- Prompt caching defaults to off. Upgrading from the development v1 cache discards older snapshots and requires a fresh opt-in. Even when enabled it requires strong DOM evidence of an account and a saved chat. Some or all real layouts may lack these markers. Only matching mounted turns authorize background reconciliation of cached prompts. After a change of account or chat, the extension can temporarily omit reused nodes that it cannot distinguish from the old view. Reload the tab if this persists. [Privacy details](PRIVACY.md) explain exactly what is stored.

## How it works

| Path | Responsibility |
| --- | --- |
| `extension/manifest.json`, `icon.svg` | Firefox MV3 entry points, static HTTPS matches and branding |
| `extension/adapters/` | One replaceable selector, route and identity configuration per platform |
| `extension/common.js`, `index.js` | Validated preferences, text extraction, ordered ID reconciliation, search and export |
| `extension/content.js`, `navigation.js` | Route and account lifecycle, observers, cancellation, scroll search and verification |
| `extension/panel.js`, `style.js`, `host.css` | Closed Shadow DOM, native controls and windowed list rendering |
| `extension/popup.*`, `background.js`, `cache.js` | Toolbar settings, command routing, serialized local storage and eviction |
| `tests/`, `scripts/build.py`, `.github/workflows/` | Synthetic tests, Firefox harness, deterministic packaging and CI |

Static scripts load in manifest order in Firefox's isolated world and share one internal namespace. A root observer batches updates over 220 ms. Known message edits invalidate only their owning turns. Structural changes rebuild order from memoized text. A second observer detects root replacement and account changes. A 1.2-second URL comparison covers silent history updates in Firefox 140. No repeated DOM scan runs on that timer.

## Development and packaging

Use Node 24.15 or newer in the 24 series, npm, Python 3.10+ and desktop Firefox on PATH. Set the FIREFOX environment variable to the executable if needed.

```sh
npm ci --ignore-scripts
npm test
npm run lint
npm run smoke
npm run build
node_modules/.bin/addons-linter --warnings-as-errors dist/ChatNavigator-1.0.0.zip
sha256sum dist/ChatNavigator-1.0.0.zip
```

Only development uses npm dependencies. Building also works with `python3 scripts/build.py` alone. The ZIP contains the extension files and MIT license. The builder checks manifest, package and lockfile version agreement. Sorted paths, fixed timestamps and modes, LF checkouts and uncompressed entries make the archive reproducible. The builder fails on unrecognized files. CI checks release tags against the manifest version, runs the tests, lints both the source and ZIP, rebuilds twice, runs Firefox and uploads an unsigned workflow artifact. It has read-only repository permissions.

## Publication and signing

1. Inspect the diff and untracked file list. Keep generated packages, profiles, credentials and personal conversations out of Git. Run the checks above.
2. Confirm the GitHub remote and working branch. Commit the reviewed sources and documentation. Push a feature branch when authorized, open a pull request, and require successful CI. After review, a version tag such as `v1.0.0` also runs packaging. The workflow does not publish a release.
3. Complete the manual checks in [QA.md](QA.md). Confirm ownership and availability of the proposed Gecko ID, the extension name and the listing. Keep the ID stable after first submission. Bump the manifest, package and lockfile versions for subsequent uploads.
4. Sign in to [Mozilla's Developer Hub](https://addons.mozilla.org/developers/). Register a new add-on, choose listed distribution for AMO or unlisted for self-distribution, and upload the unsigned extension ZIP. Verify the no-data-transmission declaration and review automated validation. Supply the privacy policy, support details, synthetic screenshots and testing notes. This package uses readable source with no transpilation. Provide a clean source archive and build steps if requested.
5. Resolve review findings. Download and test Mozilla's signed XPI in a fresh standard Firefox profile, including upgrades and restart. Distribute only after approval. See [Mozilla's signing guide](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/).

## License and reference

MIT. The original repository copyright notice is retained in [LICENSE](LICENSE). [AI Chat TOC](https://github.com/harshmann10/AI-Chat-TOC) by harshmann10 was a functional reference. ChatNavigator has independent code, layout and artwork. See [REFERENCE.md](REFERENCE.md) for the architecture and licensing review.
