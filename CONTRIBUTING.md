# Contributing

Use a feature branch and the tool versions in README.md. Run `npm ci --ignore-scripts`, `npm test`, `npm run lint` and `npm run smoke`. The smoke suite uses a disposable Firefox profile and loopback fixtures. No account is required.

## Adapter changes

1. Reproduce the failure with a small synthetic DOM and show both a normal and a broken layout. Preserve only structural attributes. Replace identifiers, user text, links and attachments.
2. Change the appropriate file under `extension/adapters/`. Prefer stable role and test attributes. Anchor broad classes to a conversation region whenever possible. Avoid matching composers, navigation, alternative branches and decorative controls.
3. Exercise duplicate text, empty answers, streamed edits, deletion and DOM remounts. Verify no match remains when all reliable cues disappear. Do not guess an account identifier.
4. Report the browser versions and distinguish fixture, logged-out and live-account verification in the pull request. Describe permission, privacy, UI and performance changes. Include only synthetic screenshots.

Keep production source readable without a build step. File security findings through the procedure in SECURITY.md.
