# Security

## Reporting

Use **Security → Report a vulnerability** in the GitHub repository if private reporting is enabled. Otherwise request a private contact channel through a minimal public issue. Do not publish proof-of-concept details, account information, logs, private URLs or chat text. Use synthetic examples and include the ChatNavigator and Firefox versions, operating system, expected behavior and impact.

## Boundaries

- Static content scripts run in the extension's isolated world on the six named HTTPS origins. Site access is necessary to read rendered conversations. No wildcard subdomains, remote resources, page bridge, page-world script, cookie access, network interception, scripting or broad tabs permission is used.
- The only named permissions are storage for settings and optional outlines, and alarms for expiration. The command handler sends a fixed action to Firefox's supplied tab. Messages to the event page must be internal. The event page refuses private or unidentified cache callers.
- Treat the DOM as untrusted. Text is read from nodes and attributes, written with textContent, truncated for display and never used as executable code, CSS, URLs or dynamic selectors. User accent colors must be six-digit HEX. Markdown export indents prompt text. Download links use short-lived, locally created Blob URLs and constant filenames.
- The closed shadow root limits CSS interference. Firefox can retain injected DOM when an extension unloads. A manifest stylesheet controls visibility so the panel hides on disable. Reload open tabs to remove any residual nodes. It is not an authentication boundary. A hostile site can change identities or markup, interfere with clicks or cover the panel. Do not rely on it to hide data from the original chat site or other privileged software. Keep persistent caching off on shared machines. Never paste secrets into support requests.
- The extension does not click native controls, edit conversation nodes, intercept credentials or read app internals. It scrolls and temporarily animates the destination outline. Site scrolling may trigger ordinary lazy loading.
- The background queue serializes writes across tabs. Clearing increments the cache generation so delayed writes cannot undo it. Each writer must also match the version of the snapshot it read. A conflicting tab keeps its current in-memory outline and skips the stale write. No transaction can guarantee a single authoritative branch across multiple tabs. Re-scan suspicious cached results.

## Before release

Run the full verification workflow and review the manifest, generated ZIP, lockfile and changes affecting privacy. Re-evaluate Mozilla data declarations before adding any transmission. Use a clean profile and synthetic fixtures. Never store AMO signing keys in the repository or workflow artifacts.
