const { fixture } = require("./setup.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");
const user = (id, msg) =>
  `<div data-message-author-role="user" data-message-id="${id}">${msg}</div>`;
const answer = (msg) =>
  `<article data-message-author-role="assistant">${msg}</article>`;
test("ChatGPT duplicate text, multiline, code, math, RTL, hidden branch and export", () => {
  const w = fixture(
    user(1, "مرحبا 🌳<br>line") +
      answer("<pre>a\nb</pre><math><annotation>α²</annotation></math>") +
      user(2, "مرحبا 🌳<br>line") +
      "<div hidden>" +
      user(3, "secret") +
      "</div>",
  );
  const { CN } = w;
  const index = new CN.Index(CN.adapters[CN.site]);
  const rows = index.update(w.document.body);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].answer, "a\nb\nα²");
  assert.equal(rows[1].prompt, "مرحبا 🌳\nline");
  assert.equal(CN.search(rows, "Α²").length, 1);
  assert.match(CN.outline(rows, false), /2\. مرحبا/);
  assert.match(
    CN.outline([{ prompt: "<script>\n![x](url)" }], true),
    /\n        !/,
  );
  w.close();
});
test("recycled ChatGPT turns reconcile by key, including edits and streaming", () => {
  const turn = (i) =>
    `<section data-turn-key="${i}"><div data-user-message-bubble>same</div><div data-markdown-text-style="assistant-message">a</div></section>`;
  const w = fixture(turn(2) + turn(3));
  const index = new w.CN.Index(w.CN.adapters[w.CN.site]);
  const root = w.document.querySelector("main");
  index.update(root);
  root.innerHTML = turn(1) + turn(2);
  assert.equal(index.update(root, -1).length, 3);
  const n = root.querySelector("[data-user-message-bubble]");
  n.textContent = "edit";
  index.dirty(n);
  assert.equal(index.update(root)[0].prompt, "edit");
  w.close();
});
test("nested assistant streaming invalidates its outer indexed message", () => {
  const w = fixture(
    user(1, "Question") +
      answer(
        '<div data-markdown-text-style="assistant-message"><p>one</p></div>',
      ),
  );
  const ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  ix.update(w.document.body);
  const text = w.document.querySelector("p").firstChild;
  text.data = "two";
  const owner = ix.dirty(text);
  assert.equal(owner.localName, "article");
  assert.ok(ix.patch([owner]));
  assert.equal(ix.rows[0].answer, "two");
  w.close();
});
test("hidden body matches and editor drafts cannot bypass extraction exclusions", () => {
  const w = fixture(
    user(
      1,
      '<div hidden><p class="whitespace-pre-wrap">hidden</p></div><span>visible</span>',
    ) + user(2, '<div contenteditable="plaintext-only">draft</div>'),
  );
  const index = new w.CN.Index(w.CN.adapters[w.CN.site]);
  const rows = index.update(w.document.body);
  assert.equal(rows[0].prompt, "visible");
  assert.ok(!rows[1].prompt.includes("draft"));
  w.close();
});
test("duplicate IDs never bind either copy to a different remounted turn", () => {
  const w = fixture(user("same", "one") + user("same", "one"));
  const index = new w.CN.Index(w.CN.adapters[w.CN.site]);
  const rows = index.update(w.document.body);
  for (const row of rows) assert.equal(index.key(row.el), row.id);
  const old = rows.map((r) => r.id);
  rows[0].el.remove();
  index.update(w.document.body);
  assert.ok(!index.live.has(old[0]));
  w.close();
});
test("a virtual branch replacement without scrolling discards the old branch", () => {
  const w = fixture(
    "<section data-virtualized>" +
      user("1", "one") +
      user("2", "two") +
      "</section>",
  );
  const root = w.document.querySelector("section");
  const ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  ix.update(root);
  root.innerHTML = user("2", "two") + user("3", "three");
  ix.update(root, 1);
  root.innerHTML = user("4", "four");
  assert.deepEqual(
    Array.from(ix.update(root), (r) => r.prompt),
    ["four"],
  );
  w.close();
});
test("a returning virtual window retains previously indexed answers outside the mounted transcript", () => {
  const w = fixture(
    "<section data-virtualized>" +
      user("1", "one") +
      answer("reply") +
      user("2", "two") +
      "</section>",
  );
  const root = w.document.querySelector("section");
  const ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  ix.update(root);
  root.innerHTML = user("2", "two") + user("3", "three");
  ix.update(root, 1);
  root.innerHTML = user("1", "one");
  assert.equal(ix.update(root, -1)[0].answer, "reply");
  w.close();
});
test("a hidden prompt boundary cannot attach an orphaned reply to the prior visible prompt", () => {
  const w = fixture(
    user(1, "first") +
      answer("visible") +
      "<div hidden>" +
      user(2, "hidden") +
      "</div>" +
      answer("other branch"),
  );
  const ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  assert.equal(ix.update(w.document.body)[0].answer, "visible");
  w.close();
});
