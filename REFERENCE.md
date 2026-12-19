# Reference and compatibility review

Reviewed the [AI Chat TOC repository](https://github.com/harshmann10/AI-Chat-TOC) by harshmann10, including its README, LICENSE, Firefox manifest declaring 2.0.0, main router, storage wrapper, store and virtual navigation implementation.

| Area | Observation | ChatNavigator decision |
| --- | --- | --- |
| Firefox | Manifest V2, nonpersistent background scripts, browser action, suggested shortcut, host and storage access. The source manifest includes a development harness filtered by packaging. | Firefox MV3 event page, native promise APIs, HTTPS-only content matches. Tests live outside the package. |
| Architecture | Site definitions and lifecycle in main.js, shared UI and themes, cross-browser storage, outline store and specialized ChatGPT virtualization logic. | Independent site adapters, a shared DOM index, a bounded scroller and a closed shadow panel. |
| Coverage | The reference documents a hybrid ChatGPT backend and DOM approach. Its virtual module includes private backend paths. The store and main router include interval-based checks. | Read rendered DOM only. Give up on unavailable targets with a visible status. Accept less coverage where the site withholds messages. |
| Maintenance | Markup-specific selectors and virtualization heuristics can drift. The reference store includes a nonstandard :has-text selector in a login check. | Keep selectors local to adapters and avoid guessed login status. Treat missing evidence as a cache miss. |
| License | The reference LICENSE grants MIT terms with the notice “Copyright (c) 2026”. Its README also credits sk5268/chatgpt_toc. | Functional reference only. No upstream source, artwork or substantial portions were incorporated. The existing ChatNavigator MIT license applies. |

## Mozilla API review

Checked the following MDN WebExtensions documentation through the [official MDN content sources](https://github.com/mdn/content/tree/main/files/en-us/mozilla/add-ons/webextensions).

- [Gecko settings and data declaration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings), [content scripts](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/content_scripts), [background](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background), [action](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/action) and [commands](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/commands)
- [Local storage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/local), StorageArea.get/set and [storage.onChanged](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/onChanged)
- [Runtime](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/runtime) id, sendMessage, onMessage, MessageSender and onStartup
- [Commands](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/commands) getAll and onCommand, [tabs.sendMessage](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/sendMessage) and tabs.Tab. The command callback supplies the tab ID.
- [Private context](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/extension/inIncognitoContext), [alarms](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/alarms) get, create and onAlarm

For reinjection Firefox exposes [element.openOrClosedShadowRoot](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/dom/openOrClosedShadowRoot) to the content script. Cleanup checks only a marked ChatNavigator host.

No runtime library or cross-browser shim is shipped. jsdom and web-ext are development tools. Their dependency licenses and integrity hashes are recorded in the npm lockfile.
