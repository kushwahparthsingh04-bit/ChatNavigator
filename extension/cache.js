"use strict";
(() => {
  const limit = 2_000_000;
  const keyOK = (k) => typeof k === "string" && /^[0-9a-f]{64}$/.test(k);
  function validRows(rows) {
    return (
      Array.isArray(rows) &&
      rows.length > 0 &&
      rows.length <= 5000 &&
      rows.every(
        (r) =>
          r &&
          typeof r.id === "string" &&
          /^data-(?:message-id|message-uuid|turn-key|turn-id|unit-key|query-id):.{1,200}$/.test(
            r.id,
          ) &&
          typeof r.prompt === "string" &&
          Object.keys(r).length === 2,
      ) &&
      new Set(rows.map((r) => r.id)).size === rows.length &&
      JSON.stringify(rows).length < limit / 2
    );
  }

  const restrictedSelector =
    '[data-temporary-chat="true"],[data-testid*="temporary-chat"],[data-shared="true"]';
  function restricted() {
    return (
      /(?:^|[?&])(?:temporary(?:-chat)?|incognito)(?:=|&|$)/i.test(
        location.search,
      ) || !!document.querySelector(restrictedSelector)
    );
  }
  function outsideMessage(node, a) {
    return !node.closest(
      a.user +
        "," +
        a.answer +
        ',[hidden],[inert],[aria-hidden="true"],[contenteditable]',
    );
  }
  function account(a) {
    const markers = document.querySelectorAll(a.identity);
    if (markers.length !== 1 || !outsideMessage(markers[0], a)) return null;
    return markers[0].getAttribute("data-account-id");
  }
  function scope(a, privateTab) {
    if (
      privateTab !== false ||
      !a.route.test(location.pathname) ||
      location.search ||
      location.hash ||
      restricted()
    )
      return null;
    const id = account(a);
    if (!/^[\w-]{8,128}$/.test(id || "")) return null;
    for (const link of document.querySelectorAll(
      "nav a[href], aside a[href]",
    )) {
      if (
        link.origin === location.origin &&
        link.pathname === location.pathname &&
        !link.search &&
        !link.hash &&
        outsideMessage(link, a)
      )
        return JSON.stringify([location.origin, id, location.pathname]);
    }
    return null;
  }

  // v1 could contain snapshots captured during a route transition. Drop them
  // and require a new opt-in. Never return rows before validating the record.
  function reduce(raw, msg, now = Date.now()) {
    const safe = (n) =>
      Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER;
    let {
      epoch = 0,
      days = 0,
      sequence = 0,
      items = [],
    } = raw?.version === 2 && safe(raw.epoch) && safe(raw.sequence) ? raw : {};
    if (![1, 7, 30].includes(days)) days = 0;
    if (!days || !Array.isArray(items) || items.length > 24) items = [];
    const keys = new Set(),
      duplicates = new Set();
    for (const v of items) {
      if (keys.has(v?.key)) duplicates.add(v?.key);
      keys.add(v?.key);
    }
    items = items.filter(
      (v) =>
        v &&
        keyOK(v.key) &&
        !duplicates.has(v.key) &&
        Object.keys(v).length === 4 &&
        safe(v.revision) &&
        v.revision > 0 &&
        v.revision <= sequence &&
        Number.isFinite(v.time) &&
        v.time <= now &&
        now - v.time < days * 86400000 &&
        validRows(v.rows),
    );
    const { type, key } = msg;
    let rows,
      saved = false,
      revision = 0;
    if (type === "clear" || type === "retention") {
      epoch++;
      items = [];
      if (type === "retention")
        days = [1, 7, 30].includes(msg.days) ? msg.days : 0;
    } else if (days && keyOK(key)) {
      const old = items.find((v) => v.key === key);
      revision = old?.revision ?? 0;
      if (type === "read" && old) {
        rows = old.rows;
        items = [old, ...items.filter((v) => v !== old)];
      } else if (
        type === "write" &&
        epoch === msg.epoch &&
        revision === (msg.revision ?? 0) &&
        validRows(msg.rows)
      ) {
        // Same-chat writers compare revisions inside the background queue.
        // Reads and unchanged reconciliations do not extend retention.
        if (!old || JSON.stringify(old.rows) !== JSON.stringify(msg.rows)) {
          revision = ++sequence;
          items = [
            { key, rows: msg.rows, time: now, revision },
            ...items.filter((v) => v !== old),
          ];
        }
        saved = true;
      }
    }
    let size = 0;
    items = items
      .slice(0, 24)
      .filter((v) => (size += JSON.stringify(v).length) <= limit);
    return {
      state: { version: 2, days, epoch, sequence, items },
      reply: { days, epoch, revision, saved, rows, count: items.length },
    };
  }
  Object.assign(CN, { reduce, scope, account, restricted, restrictedSelector });
})();
