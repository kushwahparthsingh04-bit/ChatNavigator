# ChatNavigator development

- Work in this checkout. Preserve the existing MIT notice and avoid generated files in Git.
- Target Firefox MV3 and the minimum in extension/manifest.json. Check Mozilla documentation for new APIs. Keep runtime code local, dependency-free and directly reloadable from extension/.
- Keep platform DOM cues and routes in extension/adapters/. Use shared indexing and navigation for behavior. Never deduplicate by text alone. Test both working and deliberately broken synthetic layouts.
- Page content is hostile input. Use text nodes, fixed selectors, validated settings and static SVG paths. No conversation logging, remote scripts, private APIs, credentials, app internals or host message actions.
- Recheck the active route, account and operation after async work. Stop on user intervention and preserve partial results. Disconnect observers and timers when disabled. Avoid document-wide work on each token.
- Cache only opt-in, positively identified saved chats. Keep private, temporary and unknown-account paths memory-only. Apply storage changes through the background queue. Document schema changes and test expiry, invalidation and cross-tab races.
- Run npm test, npm run lint, npm run smoke and two deterministic builds. Inspect the release ZIP. Document browser versions, failed checks and missing live coverage honestly.
- Do not push, publish, sign or upload any material without explicit authorization.
