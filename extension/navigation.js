"use strict";
(() => {
  function scroller(node) {
    for (let n = node?.parentElement; n; n = n.parentElement) {
      if (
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
  // The caller owns the generation check. Every asynchronous boundary rechecks it.
  async function travel({
    index,
    target,
    signal,
    valid,
    refresh,
    status,
    highlight,
    onSweep = () => {},
    clock = () => performance.now(),
    wait = delay,
  }) {
    const ok = () => !signal.aborted && valid();
    if (!ok()) return;
    const first = index.live.values().next().value;
    if (!first) return "No mounted prompts. Load the conversation and retry.";
    const box = scroller(first);
    const alive = () => ok() && box.isConnected;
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

    const lookup = () => {
      const n = index.live.get(target.id);
      if (!n?.isConnected || index.key(n) !== target.id) return null;
      // A recycled node may have changed while detached from the observer.
      index.dirty(n);
      const text = index.read(n).value || "[Attachment or empty message]";
      return text === target.text ? n : null;
    };
    let direction = -1,
      still = 0,
      last = "",
      passes = 0;
    // An offset is only a hint. It never substitutes for verifying the
    // mounted ID, text and visibility after the page settles.
    const hint = target && index.positions.get(target.id);
    if (Number.isFinite(hint) && !index.live.has(target.id)) {
      direction = hint > start ? 1 : -1;
      move(hint);
      await wait(170, signal);
      if (!alive()) return;
      refresh(direction);
      if (!alive()) return;
      direction = -1;
    }
    let observedWindow;
    for (
      let step = 0;
      step < 500 && clock() - startTime < (target ? 22000 : 60000);
      step++
    ) {
      if (!alive()) return "Conversation moved. Retry.";
      refresh(direction);
      if (!alive()) return;
      if (!target && direction > 0 && observedWindow !== index.live) {
        observedWindow = index.live;
        for (const id of observedWindow.keys()) {
          if (!visited.has(id) && index.windowed && !id.startsWith("node:"))
            index.positions.set(id, box.scrollTop);
          visited.add(id);
        }
      }
      if (target) {
        const node = lookup();
        if (node) {
          node.scrollIntoView({
            block: "center",
            inline: "nearest",
            behavior: "instant",
          });
          await wait(130, signal);
          if (!alive()) return;
          refresh(0);
          if (!alive()) return;
          if (lookup() === node && visible(node)) {
            highlight(node);
            return "Prompt located";
          }
          if (++passes >= 3) break;
          continue;
        }
        if (index.live.has(target.id) || target.id.startsWith("node:")) break;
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
        if (!target && visited.size) onSweep(visited);
        restore();
        return target
          ? "Prompt unavailable. Rescan the current branch."
          : index.rows.length === 0 ||
              index.ambiguous ||
              (index.windowed &&
                index.rows.some((r) => r.id.startsWith("node:")))
            ? "Partial scan · Unstable messages. Scroll manually and retry."
            : index.rows.length +
              " found · Reached both edges. Hidden turns may be missing.";
      }
      const pct = Math.round((100 * pos) / Math.max(1, max));
      status(
        (target ? "Locating" : "Scanning") +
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
    return target
      ? "Prompt unavailable or changed. Retry or rescan."
      : "Partial scan · Time or progress limit. Scroll manually and retry.";
  }
  Object.assign(CN, { scroller, travel });
})();
