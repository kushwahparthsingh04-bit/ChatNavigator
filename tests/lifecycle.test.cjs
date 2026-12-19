const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./setup.cjs");
const delay = (n) => new Promise((r) => setTimeout(r, n));
const turn = (s) =>
  '<article data-message-author-role="user">' + s + "</article>";
async function app({
  storageError = false,
  html,
  privateTab = false,
  respond,
} = {}) {
  const w = fixture(
    html ?? turn("&lt;svg onload=alert(1)&gt;") + "<textarea></textarea>",
  );
  w.TextEncoder = TextEncoder;
  Object.defineProperty(w.crypto, "subtle", { value: crypto.subtle });
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const listeners = new Set(),
    commands = new Set(),
    requests = [];
  const hook = (set) => ({
    addListener: (f) => set.add(f),
    removeListener: (f) => set.delete(f),
  });
  w.browser = {
    extension: { inIncognitoContext: privateTab },
    storage: {
      onChanged: hook(listeners),
      local: {
        get: async () => {
          if (storageError) throw Error("blocked");
          return {};
        },
      },
    },
    runtime: {
      onMessage: hook(commands),
      async sendMessage(msg) {
        requests.push(msg);
        return respond ? respond(msg) : { days: 0 };
      },
    },
  };
  let shadow;
  const original = w.HTMLElement.prototype.attachShadow;
  w.HTMLElement.prototype.attachShadow = function (opts) {
    // Mirror host.css, which jsdom does not inject from the manifest.
    this.style.setProperty("--chatnavigator-mounted", "flex");
    shadow = original.call(this, opts);
    return shadow;
  };
  for (const name of ["cache", "navigation", "style", "panel", "content"])
    w.load(name);
  await delay(30);
  const q = (s) => shadow.querySelector(s);
  return {
    w,
    q,
    listeners,
    commands,
    requests,
    close: () => {
      w.dispatchEvent(new w.Event("pagehide"));
      w.close();
    },
  };
}
test("safe text, clipboard/download denial, contextual shortcut and Escape", async () => {
  const { w, q, commands, close } = await app();
  try {
    assert.equal(q(".text").textContent, "<svg onload=alert(1)>");
    assert.equal(q(".text svg"), null);
    q(".copy").click();
    assert.match(q(".status").textContent, /Copy unavailable/);
    q("footer button:last-child").click();
    q(".actions button:last-child").click();
    assert.match(q(".status").textContent, /Download unavailable/);
    const field = w.document.querySelector("textarea");
    field.focus();
    const find = () => [...commands][0]({ type: "find" });
    find();
    assert.equal(w.document.activeElement, field);
    field.blur();
    find();
    const input = q("input");
    input.value = "query";
    const esc = () =>
      input.dispatchEvent(
        new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    esc();
    assert.equal(input.value, "");
    esc();
    assert.ok(q(".pill"));
  } finally {
    close();
  }
});
test("SPA clears old nodes, root replacement binds again, disable/re-enable, page cleanup", async () => {
  const { w, q, listeners, commands, close } = await app();
  try {
    w.history.pushState(null, "", "/c/second");
    w.dispatchEvent(new w.Event("popstate"));
    assert.equal(q("output").textContent, "0 / 0");
    const root = w.document.createElement("main");
    root.innerHTML = turn("replacement");
    w.document.querySelector("main").replaceWith(root);
    await delay(320);
    assert.equal(q(".text").textContent, "replacement");
    const toggle = (enabled) =>
      [...listeners].forEach((fn) =>
        fn({ "chatgpt.com": { newValue: { enabled } } }, "local"),
      );
    toggle(false);
    assert.equal(w.document.querySelector("#chatnavigator-outline"), null);
    toggle(true);
    assert.equal(q("output").textContent, "1 / 1");
    w.dispatchEvent(new w.Event("pagehide"));
    assert.equal(listeners.size + commands.size, 0);
    assert.equal(w.document.querySelector("#chatnavigator-outline"), null);
  } finally {
    close();
  }
});
test("storage failure still allows local indexing, tiny viewport stays bounded", async () => {
  const { w, q, close } = await app({ storageError: true });
  try {
    assert.match(q(".status").textContent, /unavailable/);
    w.innerWidth = 230;
    w.innerHeight = 280;
    w.dispatchEvent(new w.Event("resize"));
    assert.ok(parseFloat(q("section").style.width) < 230);
    assert.equal(q("output").textContent, "1 / 1");
  } finally {
    close();
  }
});
test("theme input validation and numeric settings bounds", () => {
  const w = fixture();
  w.load("panel");
  assert.equal(w.CN.presets.length, 7);
  assert.equal(
    w.CN.settings({ accent: "url(https://invalid)", width: Infinity }).accent,
    w.CN.presets[0],
  );
  for (let h = 0; h < 360; h++) assert.ok(w.CN.color(w.CN.hueColor(h)));
  assert.equal(w.CN.contrast("#FFFFFF"), "#000");
  assert.equal(w.CN.contrast("#000000"), "#fff");
  w.close();
});
test("new chat receiving a saved URL keeps its first turn, including hash changes", async () => {
  const { w, q, close } = await app();
  try {
    w.history.pushState(null, "", "/");
    w.dispatchEvent(new w.Event("popstate"));
    w.document.querySelector("main").innerHTML = turn("new");
    await delay(270);
    for (const route of ["/c/new-id", "/c/new-id#turn"]) {
      w.history.pushState(null, "", route);
      w.dispatchEvent(new w.Event("popstate"));
      assert.equal(q(".text").textContent, "new");
    }
  } finally {
    close();
  }
});
const stable = (k, s) =>
  '<article data-message-id="' +
  k +
  '" data-message-author-role="user">' +
  s +
  "</article>";
const identified =
  '<header data-testid="user-menu" data-account-id="account1"></header><nav><a href="/c/test">saved</a></nav>';
const policy = (msg) => ({ days: 1, epoch: 1 });
test("a collapsed panel releases outgoing rows even when it stays collapsed", async (t) => {
  const { w, q, close } = await app();
  t.after(close);
  q("header button:last-child").click();
  w.history.replaceState(null, "", "/c/another");
  w.dispatchEvent(new w.Event("popstate"));
  assert.equal(q(".entry"), null);
});
test("during a scan a route switch cancels scrolling, cached work and old copy actions", async (t) => {
  const { w, q, close } = await app({ html: stable("first", "old") });
  t.after(close);
  const moves = [],
    clip = [];
  w.document.documentElement.scrollTo = (p) => moves.push(p);
  w.navigator.clipboard = { writeText: (v) => clip.push(v) };
  const old = q(".copy");
  q("footer button").click();
  assert.equal(moves.length, 1);
  w.history.pushState(null, "", "/c/b");
  w.document.querySelector("main").innerHTML = stable("first", "new");
  await delay(340);
  old.click();
  assert.deepEqual(clip, []);
  assert.equal(moves.length, 1);
  assert.equal(q(".text").textContent, "new");
  assert.equal(q("footer button").textContent, "Scan chat");
});
test("temporary chat URL transition cannot persist its outgoing prompt under a saved route", async (t) => {
  const { w, q, requests, close } = await app({
    html: identified + stable("a", "temporary"),
    respond: policy,
  });
  t.after(close);
  for (const path of ["/?temporary-chat=true", "/c/test"]) {
    w.history.replaceState(null, "", path);
    w.dispatchEvent(new w.Event("popstate"));
    if (path.includes("temporary")) {
      w.document.querySelector("article").outerHTML = stable(
        "temp",
        "private text",
      );
      await delay(280);
    }
  }
  await delay(1510);
  assert.equal(
    requests.some((r) => r.type === "write"),
    false,
  );
  assert.equal(q("output").textContent, "0 / 0");
});
test("private tabs never request prompt storage even when retention changes", async (t) => {
  const { requests, listeners, close } = await app({
    html: identified + stable("a", "private"),
    privateTab: true,
    respond: policy,
  });
  t.after(close);
  for (const fn of listeners)
    fn({ cache: { newValue: { days: 1, epoch: 1 } } }, "local");
  await delay(100);
  assert.equal(requests.length, 0);
});
test("a late cache read cannot cross accounts", async (t) => {
  let resolve;
  const { w, q, close } = await app({
    html: identified + "<div data-virtualized>" + stable("a", "old") + "</div>",
    respond: (m) =>
      m.type === "read" ? new Promise((r) => (resolve = r)) : policy(m),
  });
  t.after(close);
  await delay(160);
  assert.equal(typeof resolve, "function");
  w.document.querySelector("header").dataset.accountId = "account2";
  resolve({
    epoch: 1,
    days: 1,
    rows: [
      { id: "data-message-id:a", prompt: "old" },
      { id: "data-message-id:b", prompt: "old cached" },
    ],
  });
  await delay(320);
  assert.equal(q("output").textContent, "0 / 0");
});
test("the active account vanishing inside the observed chat clears old messages", async (t) => {
  const { w, q, close } = await app({ html: identified + stable("a", "old") });
  t.after(close);
  await delay(110);
  w.document.querySelector("header").remove();
  await delay(300);
  assert.equal(q("output").textContent, "0 / 0");
});
test("a matching first turn cannot authorize stale cache entries before other mounted turns reconcile", async (t) => {
  const { q, close } = await app({
    html:
      identified +
      "<section data-virtualized>" +
      stable("a", "same") +
      stable("b", "changed") +
      "</section>",
    respond: (m) => ({
      ...policy(m),
      rows:
        m.type === "read"
          ? [
              { id: "data-message-id:a", prompt: "same" },
              { id: "data-message-id:b", prompt: "previous" },
              { id: "data-message-id:c", prompt: "unrelated" },
            ]
          : undefined,
    }),
  });
  t.after(close);
  await delay(180);
  assert.equal(q("output").textContent, "2 / 2");
});
test("class-only branch switch and draft mutations never index hidden or edited drafts", async (t) => {
  const { w, q, close } = await app({
    html: turn("a") + '<div class="hidden">' + turn("b") + "</div>",
  });
  t.after(close);
  const main = w.document.querySelector("main");
  main.firstChild.className = "hidden";
  main.lastChild.className = "";
  await delay(280);
  assert.equal(q(".text").textContent, "b");
  main.lastChild.firstChild.setAttribute("contenteditable", "");
  await delay(280);
  assert.equal(q("output").textContent, "0 / 0");
});
test("recycled node modified off-tree must be re-read after remount", async (t) => {
  const { w, q, close } = await app({ html: stable("1", "stale") });
  t.after(close);
  const node = w.document.querySelector("article");
  node.remove();
  await delay(275);
  node.dataset.messageId = "2";
  node.textContent = "replacement";
  w.document.querySelector("main").append(node);
  await delay(275);
  assert.equal(q(".text").textContent, "replacement");
});
test("a lagging storage notification must not undo a more recent collapse", async (t) => {
  const { w, q, close, listeners } = await app();
  t.after(close);
  q("header button").click();
  q(".colors button:nth-child(2)").click();
  q("header button:last-child").click();
  for (const fn of listeners)
    fn(
      { "chatgpt.com": { newValue: w.CN.settings({ accent: "#2365CA" }) } },
      "local",
    );
  assert.ok(q(".pill"));
});
test("reinjecting the extension leaves one panel and one active listener set", async (t) => {
  const { w, close, listeners, commands } = await app();
  t.after(close);
  w.load("content");
  await delay(30);
  assert.equal(w.document.querySelectorAll("#chatnavigator-outline").length, 1);
  assert.equal(listeners.size, 2);
  assert.equal(commands.size, 1);
});
test("streaming tokens avoid document-wide privacy and selector queries per mutation", async (t) => {
  const { w, close } = await app({
    html:
      turn("sample") +
      '<article data-message-author-role="assistant">one</article>',
  });
  t.after(close);
  const node = w.document.querySelector("main").lastChild.firstChild;
  const one = w.document.querySelector.bind(w.document),
    all = w.document.querySelectorAll.bind(w.document);
  let queries = 0;
  w.document.querySelector = (...args) => {
    queries++;
    return one(...args);
  };
  w.document.querySelectorAll = (...args) => {
    queries++;
    return all(...args);
  };
  for (let i = 0; i < 35; i++) {
    node.appendData("x");
    await Promise.resolve();
  }
  assert.ok(queries < 10, "document queries: " + queries);
});
test("the exact same tab cannot save a late snapshot after a cache clear", async (t) => {
  const { requests, listeners, close } = await app({
    html: identified + stable("key", "saved"),
    respond: policy,
  });
  t.after(close);
  await delay(60);
  for (const fn of listeners)
    fn(
      {
        cache: {
          newValue: { days: 1, epoch: 2 },
          oldValue: { days: 1, epoch: 1 },
        },
      },
      "local",
    );
  await delay(1450);
  assert.ok(!requests.some((m) => m.type === "write"));
});
test("SPA atomically recycling a turn with a distinct ID indexes only its new text", async (t) => {
  const { w, q, close } = await app({ html: stable("old", "before") });
  t.after(close);
  const el = w.document.querySelector("article");
  w.history.pushState(null, "", "/c/other");
  el.dataset.messageId = "new";
  el.textContent = "after";
  await delay(270);
  assert.equal(q(".text")?.textContent, "after");
});
test("streaming with answer previews keeps focus and updates in place", async (t) => {
  const { w, q, close } = await app({
    html:
      turn("prompt") +
      '<article data-message-author-role="assistant">a</article>',
  });
  t.after(close);
  q("header button").click();
  q(".page input[type=checkbox]").click();
  q("header button").click();
  const jump = q(".jump");
  jump.focus();
  w.document.querySelector("main").lastChild.textContent = "new token";
  await delay(275);
  assert.equal(q("small").textContent, "new token");
  assert.equal(q(".jump"), jump);
  assert.equal(jump.getRootNode().activeElement, jump);
});
test("back navigation can restore the original mounted conversation subtree", async (t) => {
  const { w, q, close } = await app({ html: stable("a", "first") });
  t.after(close);
  const first = w.document.querySelector("main").firstChild;
  w.history.pushState(null, "", "/c/second");
  w.document.querySelector("main").innerHTML = stable("b", "second");
  await delay(75);
  assert.equal(q(".text")?.textContent, "second");
  w.history.back();
  await delay(75);
  w.document.querySelector("main").replaceChildren(first);
  await delay(300);
  assert.equal(q(".text")?.textContent, "first");
});
test("inline branch hiding excludes the old prompt and its reply until it is reactivated", async (t) => {
  const { w, q, close } = await app({
    html:
      '<div style="display:none">' +
      stable("hidden", "hidden") +
      '</div><article data-message-author-role="assistant">hidden answer</article><div>' +
      stable("active", "active") +
      "</div>",
  });
  t.after(close);
  assert.equal(q("output").textContent, "1 / 1");
  assert.equal(q(".text").textContent, "active");
  const root = w.document.querySelector("main");
  root.firstChild.style.display = "block";
  root.lastChild.style.visibility = "hidden";
  await delay(285);
  assert.equal(q("output").textContent, "1 / 1");
  assert.equal(q(".text").textContent, "hidden");
});

test("rapid duplicate clicks share a jump and only the latest target is highlighted", async (t) => {
  const { w, q, close } = await app({ html: turn("a") + turn("b") });
  t.after(close);
  const root = w.document.querySelector("main");
  root.style.overflowY = "auto";
  Object.defineProperties(root, {
    clientHeight: { value: 300 },
    scrollHeight: { value: 1800 },
  });
  root.getBoundingClientRect = () => ({ top: 0, bottom: 300 });
  root.scrollTop = 500;
  const calls = [],
    flashes = [];
  root.scrollTo = ({ top, behavior }) => {
    calls.push([top, behavior]);
    root.scrollTop = behavior === "smooth" && calls.length === 1 ? 530 : top;
  };
  for (const [i, node] of [...root.children].entries()) {
    node.getBoundingClientRect = () => {
      const top = 800 + i * 200 - root.scrollTop;
      return { top, bottom: top + 20, width: 100, height: 20 };
    };
    node.animate = () => {
      flashes.push(i);
      return { cancel() {} };
    };
  }
  q(".jump").click();
  q(".jump").click();
  q('[data-pos="1"] .jump').click();
  await delay(350);
  assert.deepEqual(calls, [
    [660, "smooth"],
    [530, "instant"],
    [860, "smooth"],
  ]);
  assert.deepEqual(flashes, [1]);
  assert.equal(q(".status").textContent, "Prompt located");
});
