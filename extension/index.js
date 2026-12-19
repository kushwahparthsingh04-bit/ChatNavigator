"use strict";
(() => {
  const ignored =
    'script,style,noscript,template,button,textarea,input,select,[aria-hidden="true"],[hidden],nav,aside,[inert],.hidden,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
  // Read authored visibility without forcing computed style or layout for
  // every message. Ignore positioning styles used by virtual lists.
  const hiddenStyle =
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|content-visibility\s*:\s*hidden)\b/i;
  const inlineHidden = (n) => hiddenStyle.test(n.getAttribute("style") || "");
  function excluded(el) {
    if (el.closest(ignored)) return true;
    for (let n = el; n; n = n.parentElement)
      if (n.hasAttribute("style") && inlineHidden(n)) return true;
    return false;
  }
  const idAttrs = [
    "data-message-id",
    "data-message-uuid",
    "data-turn-key",
    "data-turn-id",
    "data-unit-key",
    "data-query-id",
  ];
  const marker = idAttrs.map((a) => "[" + a + "]").join(",");
  // Read text without innerText's synchronous layout. Preserve block and code boundaries.
  function extract(el, body) {
    const pieces = [];
    function line() {
      if (pieces.length && !pieces.at(-1).endsWith("\n")) pieces.push("\n");
    }
    function walk(n) {
      if (n.nodeType === 3) {
        pieces.push(n.data);
        return;
      }
      if (n.nodeType !== 1 || n.matches(ignored) || inlineHidden(n)) return;
      if (n.localName === "br") {
        pieces.push("\n");
        return;
      }
      if (n.localName === "img") {
        pieces.push(n.getAttribute("alt") || "[Image]");
        return;
      }
      if (n.matches("math,.katex")) {
        const formula =
          n.querySelector("annotation")?.textContent ||
          n.getAttribute("alttext");
        if (formula) {
          pieces.push(formula);
          return;
        }
      }
      const block = /^(div|p|li|pre|tr|h[1-6]|blockquote)$/.test(n.localName);
      if (block) line();
      for (let child = n.firstChild; child; child = child.nextSibling)
        walk(child);
      if (block) line();
    }
    // A matching body inside a hidden branch or editor is still private.
    const parts =
      body && !el.matches(body)
        ? [...el.querySelectorAll(body)].filter((n) => {
            if (excluded(n)) return false;
            const parent = n.parentElement.closest(body);
            return !parent || !el.contains(parent);
          })
        : [];
    for (const part of parts.length ? parts : [el]) {
      line();
      walk(part);
    }
    return pieces.join("").trim();
  }

  function rootFor(a) {
    for (const selector of a.roots) {
      const nodes = [...document.querySelectorAll(selector)].filter(
        (n) => !excluded(n),
      );
      if (nodes.length) return nodes.at(-1);
    }
    return document.body;
  }

  class Index {
    constructor(adapter, excluded = new WeakMap(), context = null) {
      this.context = context;
      this.excluded = excluded;
      this.collisions = new Set();
      this.positions = new Map();
      this.a = adapter;
      this.selector = adapter.user + "," + adapter.answer;
      this.nodes = new WeakMap();
      this.serial = 0;
      this.rows = [];
      this.live = new Map();
      this.partial = false;
      this.links = new Map();
    }
    read(n) {
      let memo = this.nodes.get(n);
      if (!memo) {
        memo = { fallback: "node:" + ++this.serial };
        this.nodes.set(n, memo);
      }
      if (memo.value === undefined) memo.value = extract(n, this.a.body);
      return memo;
    }
    dirty(n) {
      const el = n.nodeType === 1 ? n : n.parentElement;
      let msg = el?.closest(this.selector),
        owner;
      while (msg) {
        owner = msg;
        const memo = this.nodes.get(msg);
        if (memo) delete memo.value;
        msg = msg.parentElement?.closest(this.selector);
      }
      return owner;
    }
    rawKey(n) {
      const ancestor = n.closest(marker);
      for (const attr of idAttrs) {
        const id = ancestor?.getAttribute(attr);
        if (id && id.length <= 200) return attr + ":" + id;
      }
      return this.read(n).fallback;
    }
    key(n) {
      const key = this.rawKey(n);
      return this.collisions.has(key) ? this.read(n).fallback : key;
    }
    // A virtualizer can recycle and edit a detached element without a mutation
    // record. Invalidate old text on re-entry, retaining only its node identity.
    reenter(n) {
      if (!this.links.has(n) && this.nodes.has(n)) this.dirty(n);
    }
    // Token and markdown updates inside known messages only touch their owning turns.
    patch(changes) {
      const dirty = new Set();
      for (const n of changes) {
        const link = this.links.get(n);
        if (!link || !n.isConnected) return false;
        dirty.add(link);
      }
      for (const { row, answers } of dirty) {
        row.prompt = this.read(row.el).value || "[Attachment or empty message]";
        row.answer = answers
          .map((a) => this.read(a).value)
          .filter(Boolean)
          .join("\n");
        const saved = this.byId?.get(row.id);
        if (saved)
          Object.assign(saved, { prompt: row.prompt, answer: row.answer });
      }
      return true;
    }
    snapshot(root) {
      const links = new Map();
      const list = [],
        used = new Map();
      let row;
      this.ambiguous = false;
      for (const el of root.querySelectorAll(this.selector)) {
        if (el.parentElement.closest(this.selector)) continue;
        const user = el.matches(this.a.user);
        if (excluded(el)) {
          if (user) row = null;
          continue;
        }
        this.reenter(el);
        const memo = this.read(el);
        // Snapshot the ID before a router can repurpose the same element.
        memo.raw = this.rawKey(el);
        const outgoing = this.excluded.get(el);
        if (
          outgoing &&
          outgoing.context !== this.context &&
          (outgoing.id === memo.raw || outgoing.id.startsWith("node:"))
        ) {
          if (user) row = null;
          continue;
        }
        this.excluded.delete(el);
        if (user) {
          let id = this.collisions.has(memo.raw) ? memo.fallback : memo.raw;
          const earlier = used.get(id);
          if (earlier) {
            // Neither occurrence can safely own an ambiguous site ID.
            this.collisions.add(id);
            earlier.id = this.read(earlier.el).fallback;
            id = memo.fallback;
          }
          if (this.collisions.has(memo.raw)) this.ambiguous = true;
          row = {
            id,
            prompt: memo.value || "[Attachment or empty message]",
            answer: "",
            el,
          };
          list.push(row);
          used.set(id, row);
          links.set(el, { row, answers: [] });
        } else if (row) {
          const link = links.get(row.el);
          link.answers.push(el);
          links.set(el, link);
          row.answer += (row.answer ? "\n" : "") + memo.value;
        }
      }
      this.links = links;
      return list;
    }
    update(root, direction = 0, sweeping = false) {
      const current = this.snapshot(root);
      const before = this.live;
      this.live = new Map(current.map((r) => [r.id, r.el]));
      // A moving window can lose both ends. Never equate identical prompt strings.
      const departed = [...before.keys()].filter((k) => !this.live.has(k));

      const windowed =
        !!root.querySelector(this.a.virtual) ||
        (direction &&
          departed.length &&
          current.some((r) => !before.has(r.id))) ||
        (sweeping && departed.length);
      if (windowed) this.windowed = true;
      // Without scroll movement, ordinary branch changes and tail deletions
      // should supersede a fully mounted list, even on virtual-capable sites.
      if (departed.length && !direction && !sweeping) {
        // A stationary branch replacement or deletion is authoritative.
        this.rows = [];
        this.positions.clear();
        this.partial = false;
      }

      const stable = current.every((r) => !r.id.startsWith("node:"));
      if (this.ambiguous || (this.windowed && !stable)) this.partial = true;
      if (!this.windowed || !stable || this.ambiguous) {
        this.rows = current;
      } else {
        const old = this.rows.map((r) =>
          r.el ? { id: r.id, prompt: r.prompt, answer: r.answer } : r,
        );
        const first = old.findIndex((r) => this.live.has(r.id));
        const last = old.findLastIndex((r) => this.live.has(r.id));
        const entries = current.map(({ id, prompt, answer, el }) => {
          // At the edge of a moving window the paired reply can still be
          // offscreen. An explicitly mounted empty reply clears old text.
          const prior = this.byId?.get(id);
          if (
            (direction || sweeping) &&
            prior?.prompt === prompt &&
            !this.links.get(el).answers.length &&
            el === current.at(-1)?.el
          )
            answer = prior.answer;
          return { id, prompt, answer };
        });
        if (first < 0) {
          if (old.length && current.length) this.partial = true;
          this.rows = direction < 0 ? entries.concat(old) : old.concat(entries);
        } else {
          this.rows = [
            ...old.slice(0, first),
            ...entries,
            ...old.slice(last + 1),
          ];
        }
        if (departed.length) this.partial = true;
      }
      this.byId = new Map(this.rows.map((r) => [r.id, r]));
      for (const key of this.positions.keys())
        if (!this.byId.has(key)) this.positions.delete(key);
      return this.rows;
    }
  }
  const folded = new WeakMap();
  function includes(r, q) {
    let memo = folded.get(r);
    if (!memo || memo.p !== r.prompt || memo.a !== r.answer) {
      memo = {
        p: r.prompt,
        a: r.answer,
        prompt: r.prompt.toLowerCase(),
        answer: r.answer.toLowerCase(),
      };
      folded.set(r, memo);
    }
    return memo.prompt.includes(q) || memo.answer.includes(q);
  }
  function search(rows, input) {
    const q = input.trim().toLowerCase();
    const hits = [];
    rows.forEach((r, i) => {
      if (!q || includes(r, q)) hits.push(i);
    });
    return hits;
  }
  function outline(rows, markdown) {
    // Indented literal blocks keep copied links, tags and fences inert.
    return rows
      .map((r, i) =>
        markdown
          ? i +
            1 +
            ". Prompt\n\n" +
            r.prompt
              .split(/\r\n?|\n/)
              .map((s) => "        " + s)
              .join("\n")
          : i + 1 + ". " + r.prompt.replace(/\n/g, "\n   "),
      )
      .join(markdown ? "\n\n" : "\n");
  }
  Object.assign(CN, { Index, search, outline, rootFor, idAttrs, hiddenStyle });
})();
