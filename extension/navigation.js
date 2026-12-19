"use strict";
(() => {
  // A scrollable wrapper around one long prompt is not the conversation.
  function scroller(node, peer) {
    for (let n = node?.parentElement; n; n = n.parentElement) {
      if (
        (!peer || n.contains(peer)) &&
        n.scrollHeight > n.clientHeight + 2 &&
        /(auto|scroll|overlay)/.test(getComputedStyle(n).overflowY)
      )
        return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  function delay(ms, signal) {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      signal.addEventListener("abort", done, { once: true });
    });
  }
  function visible(n) {
    const rect = n.getBoundingClientRect();
    let top = 0,
      bottom = innerHeight;
    for (let p = n.parentElement; p; p = p.parentElement) {
      if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) {
        const r = p.getBoundingClientRect();
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
    }
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > top &&
      rect.top < bottom &&
      top < bottom
    );
  }
  function conversationBox(index, target) {
    const mounted = index.live.values();
    const first = mounted.next().value;
    const node = index.live.get(target?.id) || first;
    return scroller(node, node === first ? mounted.next().value : first);
  }

  function viewportTop(box) {
    return box === document.scrollingElement
      ? 0
      : box.getBoundingClientRect().top + box.clientTop;
  }

  function destination(rect, origin, height) {
    // Keep the beginning of a multi-screen prompt visible.
    return origin + rect.top - Math.max(0, (height - rect.height) / 2);
  }

  // Remember individual turn coordinates before a virtualizer removes them,
  // including windows visited by hand. Avoid measuring an entire long thread.
  function rememberPositions(index, box) {
    if (!index.windowed || index.live.size > 128) return;
    const origin = box.scrollTop - viewportTop(box);
    const height = box.clientHeight;
    for (const [id, node] of index.live) {
      if (id.startsWith("node:")) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width && rect.height)
        index.positions.set(id, destination(rect, origin, height));
    }
  }

  // Native smooth scrolling outlives scrollTo(). Wait for this pane alone,
  // and brake synchronously on interruption before a new jump can take over.
  async function scrollAndSettle(box, top, signal, alive, wait) {
    const initial = box.scrollTop;
    let previous = initial;
    const reduced = globalThis.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    function stop() {
      if (box.isConnected)
        box.scrollTo({ top: box.scrollTop, behavior: "instant" });
    }
    if (Math.abs(top - previous) <= 1 || reduced) {
      if (Math.abs(top - previous) > 1)
        box.scrollTo({ top, behavior: "instant" });
      await wait(130, signal);
      return alive();
    }
    signal.addEventListener("abort", stop, { once: true });
    try {
      box.scrollTo({ top, behavior: "smooth" });
      let quiet = 0;
      for (let i = 0; i < 32; i++) {
        await wait(65, signal);
        if (!alive()) return false;
        const now = box.scrollTop;
        quiet = now === previous ? quiet + 1 : 0;
        if (quiet >= 2 && now !== initial) return true;
        previous = now;
      }
      stop();
      return false;
    } finally {
      signal.removeEventListener("abort", stop);
    }
  }

  // A jump never runs the two-edge scan or its scroll restoration.
  async function jump(
    {
      index,
      target,
      signal,
      refresh,
      highlight,
      status,
      clock = () => performance.now(),
      wait = delay,
    },
    box,
    alive,
  ) {
    const deadline = clock() + 22000;
    const hint = index.positions.get(target.id);
    const lookup = () => {
      const node = index.live.get(target.id);
      if (!node?.isConnected || index.key(node) !== target.id) return null;
      index.dirty(node);
      const text = index.read(node).value || "[Attachment or empty message]";
      return text === target.text ? node : null;
    };
    status("Locating prompt…");
    let direction = 0;
    for (let step = 0; step < 500 && clock() < deadline; step++) {
      if (!alive()) return;
      const node = lookup();
      const start = box.scrollTop;
      let top;
      if (node) {
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) break;
        top = destination(rect, start - viewportTop(box), box.clientHeight);
      } else {
        if (index.live.has(target.id) || target.id.startsWith("node:")) break;
        // Cold cache or stale offset: seek only towards the indexed turn.
        // Never guess a direction if the mounted window straddles a gap.
        const row = index.rows.findIndex((r) => r.id === target.id);
        const first = index.rows.findIndex((r) => index.live.has(r.id));
        const last = index.rows.findLastIndex((r) => index.live.has(r.id));
        const toward =
          row < 0 || first < 0 ? 0 : row < first ? -1 : row > last ? 1 : 0;
        if (!toward || (direction && toward !== direction)) break;
        if (
          !step &&
          Number.isFinite(hint) &&
          Math.sign(hint - start) === toward
        ) {
          top = hint;
        } else {
          top = start + toward * Math.max(80, box.clientHeight * 0.82);
          status("Locating " + (toward > 0 ? "↓ " : "↑ ") + (row + 1));
        }
      }
      top = Math.max(
        0,
        Math.min(Math.round(top), box.scrollHeight - box.clientHeight),
      );
      if (!node && Math.abs(top - start) <= 1) break;
      direction = Math.sign(top - start);
      if (!(await scrollAndSettle(box, top, signal, alive, wait)) || !alive())
        break;
      refresh(direction);
      if (!alive()) return;
      let current = lookup();
      // A virtual window can mount a little after the scroll comes to rest.
      if (
        !current &&
        !index.live.has(target.id) &&
        (node || top === Math.round(hint))
      ) {
        await wait(220, signal);
        if (!alive()) return;
        refresh(direction);
        if (!alive()) return;
        current = lookup();
      }
      if (current && visible(current)) {
        highlight(current);
        return "Prompt located";
      }
      if (node || Math.abs(box.scrollTop - start) < 1) break;
    }
    return "Prompt unavailable or changed. Retry or rescan.";
  }

  // The caller owns the generation check. Every asynchronous boundary rechecks it.
  async function travel(options) {
    const {
      index,
      target,
      signal,
      valid,
      refresh,
      status,
      onSweep = () => {},
      clock = () => performance.now(),
      wait = delay,
    } = options;
    const ok = () => !signal.aborted && valid();
    if (!ok()) return;
    const first = index.live.values().next().value;
    if (!first) return "No mounted prompts. Load the conversation and retry.";
    const box = conversationBox(index, target);
    const alive = () => ok() && box.isConnected;
    if (target) return jump(options, box, alive);
    const start = box.scrollTop;
    const visited = new Set();
    const startTime = clock();
    const anchor = [...index.live.values()].slice(0, 100).find(visible);
    const initialTop = anchor?.getBoundingClientRect().top;
    const anchorKey = anchor && index.key(anchor);
    const move = (top) => box.scrollTo({ top, behavior: "instant" });
    function restore() {
      if (!alive()) return;
      if (
        anchor?.isConnected &&
        index.live.get(anchorKey) === anchor &&
        Number.isFinite(initialTop)
      ) {
        move(box.scrollTop + anchor.getBoundingClientRect().top - initialTop);
      } else move(start);
    }

    let direction = -1,
      still = 0,
      last = "";
    let observedWindow;
    for (let step = 0; step < 500 && clock() - startTime < 60000; step++) {
      if (!alive()) return "Conversation moved. Retry.";
      refresh(direction);
      if (!alive()) return;
      if (direction > 0 && observedWindow !== index.live) {
        observedWindow = index.live;
        for (const id of observedWindow.keys()) visited.add(id);
      }
      const max = Math.max(0, box.scrollHeight - box.clientHeight);
      const pos = box.scrollTop;
      const signature = [
        Math.round(pos),
        max,
        index.live.size,
        index.rows.length,
        index.live.keys().next().value,
      ].join("|");
      still = signature === last ? still + 1 : 0;
      last = signature;
      const edge = direction < 0 ? pos <= 2 : pos >= max - 2;
      if (still >= 4) {
        if (!edge) break;
        if (direction < 0) {
          direction = 1;
          still = 0;
          last = "";
          continue;
        }
        if (visited.size) onSweep(visited);
        restore();
        return index.rows.length === 0 ||
          index.ambiguous ||
          (index.windowed && index.rows.some((r) => r.id.startsWith("node:")))
          ? "Partial scan · Unstable messages. Scroll manually and retry."
          : index.rows.length +
              " found · Reached both edges. Hidden turns may be missing.";
      }
      const pct = Math.round((100 * pos) / Math.max(1, max));
      status(
        "Scanning" +
          (direction < 0 ? " ↑ " : " ↓ ") +
          pct +
          "% · " +
          index.rows.length +
          " prompts",
      );
      move(
        edge
          ? direction < 0
            ? 0
            : max
          : pos + direction * Math.max(80, box.clientHeight * 0.82),
      );
      await wait(edge ? 240 : 105, signal);
    }
    restore();
    return "Partial scan · Time or progress limit. Scroll manually and retry.";
  }
  Object.assign(CN, { conversationBox, rememberPositions, travel });
})();
