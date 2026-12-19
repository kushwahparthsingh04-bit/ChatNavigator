"use strict";
(() => {
  const local = browser.storage.local;
  // The event page is the only writer. Re-read after every wake and serialize tabs.
  let queue = Promise.resolve();
  function transact(fn) {
    const job = queue.then(fn);
    queue = job.catch(() => {});
    return job;
  }
  async function cache(msg) {
    const { cache } = await local.get("cache");
    const { state, reply } = CN.reduce(cache, msg);
    if (JSON.stringify(state) !== JSON.stringify(cache))
      await local.set({ cache: state });
    return reply;
  }
  const all = Object.keys(CN.sites);
  browser.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id !== browser.runtime.id || !msg) return;
    if (["read", "write"].includes(msg.type) && sender.tab?.incognito !== false)
      return Promise.resolve({ days: 0 });
    if (["read", "write", "retention", "clear", "status"].includes(msg.type))
      return transact(() => cache(msg));
    if (["setting", "theme", "reset"].includes(msg.type))
      return transact(async () => {
        const keys =
          msg.type === "setting" ? all.filter((k) => k === msg.site) : all;
        const prev = await local.get(keys);
        const changes = {};
        for (const key of keys) {
          const patch =
            msg.type === "theme"
              ? { accent: msg.accent, mode: msg.mode }
              : msg.patch;
          changes[key] = CN.settings(
            msg.type === "reset" ? {} : { ...CN.settings(prev[key]), ...patch },
          );
        }
        if (msg.type === "reset") await cache({ type: "retention", days: 0 });
        await local.set(changes);
        return true;
      });
  });
  browser.commands.onCommand.addListener((name, tab) => {
    if (name === "find" && tab?.id >= 0)
      browser.tabs.sendMessage(tab.id, { type: "find" }).catch(() => {});
  });
  const purge = () => transact(() => cache({ type: "status" })).catch(() => {});
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "expire") purge();
  });
  browser.runtime.onStartup.addListener(purge);
  // Recreating a named alarm on each event-page wake postpones expiration.
  browser.alarms
    .get("expire")
    .then((alarm) => {
      if (!alarm)
        return browser.alarms.create("expire", { periodInMinutes: 60 });
    })
    .catch(() => {});
})();
