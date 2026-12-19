# ChatNavigator privacy notice

ChatNavigator reads rendered user prompts and replies on the enabled HTTPS chat sites listed in the manifest. It uses them locally for the outline, search, answer previews and navigation. It sends no information to the developer or any external service. There are no analytics, ads, remote scripts, external fonts or server components. The website may load more content in response to scrolling, just as it does during manual browsing.

## Where data lives

- The active tab holds the current index and search in memory. Navigation, disabling a site or leaving a page tears down its current view. Replies, search terms, drafts, cookies and authentication tokens are never written to the cache.
- Firefox extension-local storage holds per-platform panel preferences, enablement and the cache policy. These preferences can be shared across private and normal windows. The extension never uses sync or site storage.
- **Saved prompt cache is off by default.** Enabling it allows unencrypted prompt text, stable DOM message IDs, timestamps and a SHA-256 digest of origin, account marker and saved conversation path in extension-local storage. Hashing separates keys. It does not encrypt the contents. Anyone with access to the Firefox profile may be able to read them.
- A cache read or write needs a non-private context, a recognized ordinary saved route without query or fragment, one qualifying account ID, an exact same-origin navigation link to this conversation and no detected temporary or shared marker. A saved outline can supplement a virtualized view only when every mounted prompt matches its saved ID, text and ordering. Account and navigation evidence inside detected messages is ignored. Unstable IDs prevent saving. A private tab is rejected in both the content script and the background writer. Shared links, temporary modes and unidentified accounts use memory only. Sites control their markup, so keep caching off for sensitive conversations.
- Retention choices are 1, 7 or 30 days from the last changed snapshot. Reads and identical writes do not renew the expiry. There are at most 24 recently used conversations, 5,000 turns per entry and a combined budget of two million serialized UTF-16 code units. Oversized entries are skipped. Expired entries are filtered on access, on startup and with an hourly Firefox alarm. Physical cleanup can be delayed while Firefox is closed or asleep. A site deletion does not guarantee immediate local deletion.

## Cache upgrade

The storage format changed to version 2 before release. The old format could capture outgoing prompts while a page changed routes. On first cache access or scheduled cleanup, the extension discards legacy snapshots and resets caching to off. Re-enable it in the toolbar popup if desired. Appearance and site preferences are retained.

## Your controls

In the toolbar popup, choose **Clear cache** to erase saved outlines. A later chat visit can cache again. Choose **Off** to keep caching disabled. Changing retention also clears stored prompts. **Reset settings** clears the cache and restores default preferences. Removing the extension normally removes its local storage. Disabling a platform stops its active panel. Firefox's site permission controls govern injection.

Copying and downloading are explicit user actions. The system clipboard, clipboard managers, downloaded files and their backups are outside the extension's retention controls. Clear or delete them separately. Never send real chat contents with a support report.
