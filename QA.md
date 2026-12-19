# Release review for ChatNavigator 1.0.0

**Decision** — suitable for controlled local testing. Hold public distribution until live-site acceptance, hosted CI and Mozilla review. No open critical or high-priority defect was reproduced on the final local build. These tests cannot establish current site markup or account behavior.

## Evidence

| Check | Local result |
| --- | --- |
| Node 24.22.3 and npm 11.19.1 | Original 26 tests passed before the review. The expanded suite passed 57 tests with zero failures, cancellations or skips. |
| Firefox source and package validation | web-ext 10.10.0 lint and addons-linter 10.17.0 on the ZIP each returned 0 errors, 0 warnings and 0 notices. |
| Linux Firefox desktop ESR 140.12.0 and 153.8.0 | Production ZIP temporary installation and local fixture suites passed. |
| Workflow review | Parsed YAML, checked read-only permissions, validated shell syntax, rejected a mismatched tag and ran the matching-tag packaging step locally. The hosted runner and upload action were not invoked. |
| Packaging | 20 ZIP entries including LICENSE and host.css. Two builds and a rebuild from the extracted source produced identical bytes. No dependency directory, fixture driver, profile, secret, log or test files ship in the extension. |

The unmodified ZIP was installed temporarily and removed through Marionette. UI tests used a disposable copy bound to a loopback server, with synthetic adapter selection, open shadow access for inspection and test-only cache commands. They exercised the actual index, navigation, panel, storage and event page. No login, production conversation or remote platform API was used.

Both Firefox runs covered all five adapters on 30-prompt fixtures with a restrictive page security policy, a bounded visible list, answer search and a nested scroll jump. The ChatGPT fixture also checked keyboard focus during streaming, wheel interruption, route changes including one mid-scan, 20 repeated prompts behind a moving seven-turn DOM window, restoration, remount navigation, theme and collapse controls, clearing, panel hiding on uninstall, reinstall and tab refresh. A private Firefox window and a second normal tab opened the same eligible synthetic chat. The saved outline count increased only for the normal tab. Firefox emitted headless graphics, browser-internal service and child-process shutdown diagnostics. These are distinct from extension script failures.

The Node suite uses jsdom, synthetic storage, simulated navigation and archive checks. The 2,000-prompt fixture includes a 200,000-character response and rejects full snapshots during an incremental token edit. One run alongside Firefox measured 1,080 ms for initial jsdom indexing and 8.6 ms for the first search. This is not a browser latency guarantee. A separate regression test limits document-wide queries during 35 successive token mutations. Actual large-chat rendering and memory use need production profiling.

## Findings and fixes

| Risk | Reproduction and correction |
| --- | --- |
| Cross-conversation and temporary content | An outgoing temporary turn could be stored after a saved URL appeared. The route lifecycle now separates outgoing node identity from current identity, handles retained Back/Forward subtrees, cancels prior work and invalidates hidden UI actions. |
| Account and cache leakage | A missing account element could leave the old panel visible. A matching first turn could expose an obsolete cache before checking the rest. Account and saved-link evidence inside messages is rejected. Only a matching contiguous mounted window can authorize a saved outline. Version 1 entries are discarded and require a fresh opt-in. |
| Simultaneous tabs | A serialized queue alone allowed a late write to overwrite a newer snapshot. Revisions now reject conflicting snapshots and a clear invalidates prior writers. Invalid, oversized and duplicate-key records are rejected before reads. Unchanged content cannot renew retention. |
| Virtualization and scrolling | Detached node reuse could return stale text. Duplicate site IDs could resolve to the wrong element. The index rechecks remounted text, assigns distinct node identities for ambiguous IDs and drops stationary superseded branches. Scan offsets are hints, verified against fresh ID, text and visibility. Appended content no longer shifts restoration by its height. |
| Branches and streaming | Inline-hidden prompts and editor contents could enter the outline. Orphan replies could attach to an unrelated visible prompt. Visibility changes and message boundaries now invalidate the right entries. Previews update without replacing the focused row on an unfiltered token edit. |
| Reload, cleanup and packaging | Old panel nodes could survive uninstall and late preference notifications could reverse a collapse. Visibility now depends on Firefox's manifest stylesheet, reinjection tears down the previous controller and storage notifications apply changed fields. Packaging now includes the MIT notice, checks version agreement and verifies archive contents even under optimized Python. |

## Manual acceptance before public release

Use authorized accounts and synthetic content. Record browser version, platform and layout for each check.

- Verify live ChatGPT, Gemini, Claude, Perplexity on both hosts and Grok. Cover new, saved, temporary, shared and logged-out chats, actual account switching, offline reloads, permission denial and real private-window site access. Check exact DOM identity evidence before claiming persistent caching works on a platform.
- Check long chats on each site, delayed loading, duplicate prompts, branch changes, edits and deletions during scans, regeneration, interrupted output, attachments, visual math, code, multilingual and RTL messages. Verify current selectors and that native controls remain untouched. Browser fixtures cannot cover arbitrary virtualizers or CSS-only branch mechanisms.
- Check restart, signed upgrades, cache expiry over real time, cross-tab branch conflicts, built-in shortcut conflicts and the production closed-shadow UI. Verify OS clipboard and downloaded file contents, including denied permissions. Run screen-reader, zoom, high-contrast, fullscreen, small-window and mobile checks.
- Run hosted GitHub Actions on a reviewed branch. Confirm the add-on ID and name, complete AMO submission validation and testing of Mozilla's signed XPI. No push, signing, publication or external upload was performed.
