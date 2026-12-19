"use strict";
(() => {
  const site = CN.site,
    adapter = CN.adapters[site];
  if (!adapter) return;
  const send = (msg) => browser.runtime.sendMessage(msg);
  const account = () => CN.account(adapter);
  // Reinjection in the same document must never leave two active observers.
  globalThis.disposeChatNavigator?.();
  const orphan = document.querySelector("#chatnavigator-outline[data-cn-host]");
  if (orphan?.openOrClosedShadowRoot?.querySelector("[data-cn-panel]"))
    orphan.remove();
  const privateTab = browser.extension.inIncognitoContext;
  let settingsUnavailable = false;
  let prefs,
    controller,
    ui,
    host,
    version = 0;
  const isField = (n) =>
    n?.matches('input, textarea, select, [role="textbox"]') ||
    n?.isContentEditable;
  function stop() {
    controller?.abort();
    controller = null;
    host?.remove();
    host = null;
    ui = null;
  }
  function apply(next) {
    prefs = CN.settings(next);
    if (!next && innerWidth < 680) prefs.collapsed = true;
    if (!prefs.enabled) stop();
    else if (!controller) mount();
    else ui.preferences(prefs);
  }
  function mount() {
    controller = new AbortController();
    const { signal } = controller;
    const listen = (obj, type, fn, opts = {}) =>
      obj.addEventListener(type, fn, { ...opts, signal });
    host = document.createElement("div");
    host.id = "chatnavigator-outline";
    host.setAttribute("data-cn-host", "");
    function attach() {
      const parent = document.fullscreenElement || document.body;
      if (parent && host.parentNode !== parent) parent.append(host);
    }
    attach();
    let root,
      index,
      url,
      user,
      operation,
      highlight,
      cache,
      saveTimer,
      refreshTimer,
      routeTimer,
      emptyTimer;
    let structural = true,
      dirty = new Set(),
      direction = 0,
      top = 0,
      box,
      previous = new WeakMap();
    let lastScroll = 0;
    let restricted = false;
    let cacheBlocked = false;
    let initialized = false,
      epoch = -1,
      cacheGeneration = 0;
    function valid(ix = index) {
      return (
        !signal.aborted &&
        ix === index &&
        location.href === url &&
        account() === user &&
        restricted === CN.restricted()
      );
    }
    function cancel(reason = "Stopped · Results may be partial") {
      if (!operation) return;
      operation.abort();
      operation = null;
      ui.busy(false);
      ui.status(reason);
    }
    function flash(n) {
      highlight?.cancel();
      const color = {
        outline: "3px solid " + prefs.accent,
        outlineOffset: "4px",
      };
      highlight = n.animate([color, color], {
        duration: matchMedia("(prefers-reduced-motion:reduce)").matches
          ? 600
          : 1100,
      });
      const animation = highlight;
      animation.onfinish = () => {
        if (highlight === animation) highlight = null;
      };
    }
    async function run(row) {
      if (row && operation?.promptId === row.id && valid()) return;
      cancel();
      if (!valid()) return switchRoute();
      if (cache && scope() !== cache.token) return check();
      refresh();
      const ix = index;
      const target = row && { id: row.id, text: row.prompt };
      const task = (operation = new AbortController());
      task.promptId = target?.id;
      ui.busy(true);
      try {
        const result = await CN.travel({
          index: ix,
          target,
          signal: task.signal,
          valid: () => valid(ix) && root.isConnected && task === operation,
          refresh,
          status: ui.status,
          highlight: flash,
          onSweep: (seen) => {
            if (
              !ix.windowed ||
              ix.ambiguous ||
              [...seen].some((k) => k.startsWith("node:"))
            )
              return;
            ix.rows = [...seen].map((k) => ix.byId.get(k)).filter(Boolean);
            ix.byId = new Map(ix.rows.map((r) => [r.id, r]));
            ui.update(ix.rows);
            scheduleSave();
          },
        });
        if (operation === task && valid(ix))
          ui.status(result || "Partial results · Retry");
      } catch {
        if (operation === task && valid(ix))
          ui.status("Navigation stopped. Rescan the loaded chat.");
      } finally {
        if (operation === task) {
          operation = null;
          ui.busy(false);
        }
      }
    }
    function storageError() {
      if (valid()) ui.status("Local storage unavailable · Using memory");
    }
    ui = CN.panel(
      host,
      prefs,
      {
        valid: () => valid() && (!cache || cache.token === scope()),
        scan: () => run(),
        cancel: () => cancel(),
        jump: run,
        save: (patch) => {
          prefs = CN.settings({ ...prefs, ...patch });
          send({ type: "setting", site, patch }).catch(storageError);
        },
        all: ({ accent, mode }) =>
          send({ type: "theme", accent, mode })
            .then(() => {
              if (!signal.aborted) ui.status("Colors applied to all sites");
            })
            .catch(storageError),
      },
      signal,
    );
    function scope() {
      return cacheBlocked || settingsUnavailable
        ? null
        : CN.scope(adapter, privateTab);
    }
    async function loadCache(ix) {
      const token = scope();
      if (
        !token ||
        !ix.rows.length ||
        ix.ambiguous ||
        ix.rows.some((r) => r.id.startsWith("node:"))
      )
        return;
      const generation = ++cacheGeneration;
      const current = () =>
        valid(ix) && generation === cacheGeneration && token === scope();
      try {
        const info = await send({ type: "status" });
        if (!current() || !info.days) return;
        epoch = info.epoch;

        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(token),
        );
        const key = Array.from(new Uint8Array(digest), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
        if (!current()) return;
        const result = await send({ type: "read", key });
        if (!current() || result.epoch !== epoch) return;
        cache = { key, token, epoch, revision: result.revision ?? 0 };
        // Never expose saved turns on the strength of just one matching
        // prompt. All mounted identities and texts must agree in order.
        if (
          result.rows &&
          ix.windowed &&
          !ix.partial &&
          !operation &&
          ix.rows.length &&
          !structural &&
          !dirty.size
        ) {
          const start = result.rows.findIndex((r) => r.id === ix.rows[0].id);
          if (
            start >= 0 &&
            ix.rows.every(
              (r, i) =>
                r.id === result.rows[start + i]?.id &&
                r.prompt === result.rows[start + i].prompt,
            )
          ) {
            ix.rows = result.rows.map((r) => ({ ...r, answer: "" }));
            ix.partial = true;
            structural = true;
            refresh();
            ui.status("Cached prompts · Scan to verify this branch");
          }
        }
        scheduleSave();
      } catch {
        if (valid(ix)) storageError();
      }
    }
    function scheduleSave() {
      clearTimeout(saveTimer);
      if (!cache || !index.rows.length || index.ambiguous) return;
      const ix = index,
        token = cache;
      saveTimer = setTimeout(() => {
        if (
          !valid(ix) ||
          token !== cache ||
          scope() !== token.token ||
          ix.rows.some((r) => r.id.startsWith("node:"))
        )
          return;
        const rows = ix.rows.map(({ id, prompt }) => ({ id, prompt }));
        send({
          type: "write",
          key: token.key,
          epoch: token.epoch,
          revision: token.revision,
          rows,
        })
          .then((reply) => {
            if (!valid(ix) || token !== cache) return;
            if (reply.saved) token.revision = reply.revision;
            else {
              cache = null;
              ui.status("Snapshot skipped · Using current tab");
            }
          })
          .catch(() => {
            if (valid(ix) && token === cache) storageError();
          });
      }, 1300);
    }
    function schedule() {
      if (!refreshTimer)
        refreshTimer = setTimeout(() => {
          refreshTimer = null;
          refresh();
        }, 220);
    }
    const observer = new MutationObserver((records) => {
      if (location.href !== url) return switchRoute();
      for (const m of records) {
        if (m.target === host) continue;
        if (
          m.attributeName === "style" &&
          CN.hiddenStyle.test(m.oldValue || "") ===
            CN.hiddenStyle.test(m.target.getAttribute("style") || "")
        )
          continue;
        if (m.type === "attributes" && m.attributeName === "class") {
          const wasHidden = (m.oldValue || "").split(/\s+/).includes("hidden");
          if (
            wasHidden === m.target.classList.contains("hidden") &&
            !adapter.classMarkers?.some(
              (c) =>
                m.target.classList.contains(c) !==
                (m.oldValue || "").split(/\s+/).includes(c),
            )
          )
            continue;
        }
        if (m.type === "childList")
          for (const node of m.addedNodes) {
            if (node.nodeType === 1 && index.nodes.has(node)) index.dirty(node);
          }
        const msg = index.dirty(m.target);
        if (!msg || m.type === "attributes" || !index.links.has(msg))
          structural = true;
        else dirty.add(msg);
      }
      if (structural || dirty.size) schedule();
    });
    function bind() {
      observer.disconnect();
      root = CN.rootFor(adapter);
      observer.observe(root, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeOldValue: true,
        attributeFilter: [
          "class",
          "style",
          "contenteditable",
          "role",
          "alt",
          "data-user-message-bubble",
          "data-markdown-text-style",
          "hidden",
          "aria-hidden",
          "inert",
          "data-message-author-role",
          "data-testid",
          ...CN.idAttrs,
        ],
      });
      structural = true;
    }
    function refresh(
      dir = performance.now() - lastScroll < 500 ? direction : 0,
    ) {
      if (signal.aborted) return;
      if (!valid()) return switchRoute();
      if (!root?.isConnected) {
        cancel();
        bind();
      }
      if (!structural && !dirty.size) return;
      const promptChanged = [...dirty].some((n) => n.matches(index.a.user));
      const full = structural || !index.patch(dirty);
      if (full) {
        index.update(root, dir, !!operation);
        const node = index.live.values().next().value;
        if (node) {
          const scroll = CN.conversationBox(index);
          CN.rememberPositions(index, scroll);
          if (scroll !== box) {
            box = scroll;
            top = box.scrollTop;
          }
        }
      }
      direction = 0;
      structural = false;
      dirty.clear();
      ui.update(index.rows, !full && !promptChanged);
      if (!operation && (full || !initialized)) {
        const length = index.rows.length;
        if (length) {
          clearTimeout(emptyTimer);
          ui.status(
            index.partial || index.windowed
              ? "Partial outline · Scan to check for more"
              : "Loaded prompts · Scan for more",
          );
          if (!initialized) {
            initialized = true;
            if (!cache) loadCache(index);
          }
        } else {
          ui.status("Waiting for prompts…");
          clearTimeout(emptyTimer);
          emptyTimer = setTimeout(() => {
            if (!signal.aborted && !index.rows.length)
              ui.status(
                adapter.route.test(location.pathname) ||
                  adapter.shared.test(location.pathname)
                  ? "No prompts found. Scroll or reload if the layout changed."
                  : "New chat or unsupported page · Open a conversation",
              );
          }, 2200);
        }
      }
      if (full || promptChanged) scheduleSave();
    }
    function switchRoute() {
      if (signal.aborted) return;
      cancel();
      highlight?.cancel();
      clearTimeout(saveTimer);
      clearTimeout(emptyTimer);
      clearTimeout(refreshTimer);
      refreshTimer = null;
      const old = url && new URL(url);
      const nextAccount = account();
      const nextRestricted = CN.restricted();
      const changedAccount = !!old && user !== nextAccount;
      // Hash-only navigation and a new chat acquiring its first saved URL
      // may legitimately retain the current DOM. Never grant that exception
      // to an outgoing temporary, shared, or account-switched conversation.
      const same =
        old &&
        old.pathname === location.pathname &&
        old.search === location.search;
      const promoted =
        old &&
        adapter.newChat.test(old.pathname) &&
        !old.search &&
        adapter.route.test(location.pathname);
      if (
        old &&
        (changedAccount ||
          nextRestricted !== restricted ||
          (!same && !promoted))
      ) {
        for (const n of index.links.keys())
          previous.set(n, {
            id: index.nodes.get(n).raw,
            context: index.context,
          });
      }
      cacheBlocked =
        nextRestricted || (same && cacheBlocked && !changedAccount);
      cacheGeneration++;
      url = location.href;
      user = nextAccount;
      restricted = nextRestricted;
      cache = null;
      initialized = false;
      index = new CN.Index(
        adapter,
        previous,
        JSON.stringify([user, restricted, location.pathname, location.search]),
      );
      dirty.clear();
      direction = 0;
      box = null;
      bind();
      ui.reset();
      refresh();
    }
    function check() {
      if (signal.aborted) return;
      if (!valid()) return switchRoute();
      if (cache && scope() !== cache.token) {
        cache = null;
        clearTimeout(saveTimer);
        cancel();
        index = new CN.Index(adapter, previous, index.context);
        structural = true;
        refresh();
      }
      if (!host.isConnected) attach();
      if (!root.isConnected || root !== CN.rootFor(adapter)) {
        cancel();
        direction = 0;
        bind();
        refresh();
      }
    }
    // Only inspect changed subtrees for identity evidence. The full privacy
    // check still runs before reconciliation, writes and navigation steps.
    const markers = adapter.identity + "," + CN.restrictedSelector;
    const hasMarker = (node) =>
      node.nodeType === 1 &&
      (node.matches(markers) || node.querySelector(markers));
    const boundary = new MutationObserver((records) => {
      if (signal.aborted) return;
      if (!root.isConnected || !host.isConnected || location.href !== url)
        return check();
      for (const r of records) {
        if (
          r.type === "attributes" ||
          Array.from(r.addedNodes).some(hasMarker) ||
          Array.from(r.removedNodes).some(hasMarker)
        )
          return check();
        if ((!root.contains(r.target) || root === document.body) && !routeTimer)
          routeTimer = setTimeout(() => {
            routeTimer = null;
            check();
          }, 100);
      }
    });
    boundary.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "data-account-id",
        "data-testid",
        "data-temporary-chat",
        "data-shared",
      ],
    });
    listen(document, "fullscreenchange", attach);
    listen(window, "popstate", check);
    listen(window, "hashchange", check);
    listen(document, "visibilitychange", () => {
      if (document.hidden) cancel();
      else check();
    });
    // pushState has no event in Firefox 140. The fallback only compares the URL.
    const guard = setInterval(() => {
      if (location.href !== url) check();
    }, 1200);
    listen(
      document,
      "scroll",
      (e) => {
        if (box && (e.target === box || e.target === document)) {
          const next = box.scrollTop;
          if (next !== top) {
            direction = Math.sign(next - top);
            lastScroll = performance.now();
          }
          top = next;
        }
      },
      { capture: true, passive: true },
    );
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"])
      listen(
        window,
        type,
        (e) => {
          if (
            !operation ||
            e.target === host ||
            e.composedPath().includes(host)
          )
            return;
          cancel();
        },
        { capture: true, passive: true },
      );
    function retention(changes, area) {
      const change = changes.cache;
      if (
        area !== "local" ||
        !change ||
        change.newValue?.epoch === change.oldValue?.epoch
      )
        return;
      cacheGeneration++;
      epoch = change.newValue?.epoch ?? -1;
      if (cache) {
        cache = null;
        clearTimeout(saveTimer);
        index = new CN.Index(adapter, previous, index.context);
        structural = true;
        cancel();
        refresh();
      }
      // Clear invalidates in-flight writers. Re-enable only for a new policy or route.
      if (
        change.newValue?.days &&
        change.newValue.days !== change.oldValue?.days
      )
        loadCache(index);
    }
    browser.storage.onChanged.addListener(retention);
    signal.addEventListener(
      "abort",
      () => {
        cancel();
        highlight?.cancel();
        observer.disconnect();
        boundary.disconnect();
        browser.storage.onChanged.removeListener(retention);
        clearInterval(guard);
        [saveTimer, refreshTimer, routeTimer, emptyTimer].forEach((t) =>
          clearTimeout(t),
        );
      },
      { once: true },
    );
    switchRoute();
  }

  function settings(changes, area) {
    if (area === "local" && changes[site]) {
      version++;
      const change = changes[site];
      const next = CN.settings(change.newValue);
      // An earlier write's full snapshot can arrive after a newer local edit.
      // Apply only keys actually changed by this storage transaction.
      if (prefs && change.newValue) {
        const before = CN.settings(change.oldValue);
        for (const k of Object.keys(next))
          if (next[k] === before[k]) next[k] = prefs[k];
      }
      apply(next);
    }
  }
  function command(msg) {
    if (msg.type === "find" && ui && !isField(document.activeElement))
      ui.focusSearch();
  }
  function start() {
    const current = ++version;
    browser.storage.onChanged.addListener(settings);
    browser.runtime.onMessage.addListener(command);
    browser.storage.local.get(site).then(
      (result) => {
        if (current === version) {
          settingsUnavailable = false;
          apply(result[site]);
        }
      },
      () => {
        if (current === version) {
          settingsUnavailable = true;
          apply({});
          ui.status("Settings unavailable · Memory only");
        }
      },
    );
  }
  function suspend() {
    version++;
    stop();
    browser.storage.onChanged.removeListener(settings);
    browser.runtime.onMessage.removeListener(command);
  }
  const resume = (e) => {
    if (e.persisted) start();
  };
  addEventListener("pagehide", suspend);
  addEventListener("pageshow", resume);
  globalThis.disposeChatNavigator = () => {
    suspend();
    removeEventListener("pagehide", suspend);
    removeEventListener("pageshow", resume);
  };
  start();
})();
