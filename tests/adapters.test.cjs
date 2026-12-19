const { fixture } = require("./setup.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");
const variants = [
  [
    "chatgpt.com",
    "chatgpt",
    '<div data-unit-key="a:user"><div data-user-message-bubble>One</div></div>',
    '<div data-unit-key="a:assistant">Two</div>',
  ],
  [
    "claude.ai",
    "claude",
    '<div data-testid="user-message">One</div>',
    '<article class="font-claude-response">Two</article>',
  ],
  [
    "gemini.google.com",
    "gemini",
    '<user-query><div class="query-text"><p class="query-text-line">One</p></div></user-query>',
    "<model-response><message-content>Two</message-content></model-response>",
  ],
  [
    "www.perplexity.ai",
    "perplexity",
    '<h1 class="group/query">One</h1>',
    '<div data-testid="answer"><div class="prose">Two</div></div>',
  ],
  [
    "perplexity.ai",
    "perplexity",
    '<div data-testid="query">One</div>',
    '<div class="prose">Two</div>',
  ],
  [
    "grok.com",
    "grok",
    '<div class="message-bubble bg-surface-l1">One</div>',
    '<div class="message-bubble">Two</div>',
  ],
];
for (const [site, adapter, prompt, answer] of variants) {
  test(
    site +
      " extraction, duplicates, edits, regeneration, delete, missing selector",
    () => {
      const w = fixture(answer + prompt + answer + prompt, site, "/share/x", [
        "common",
        "index",
        "adapters/" + adapter,
      ]);
      const a = w.CN.adapters[w.CN.site],
        ix = new w.CN.Index(a),
        root = w.CN.rootFor(a);
      let rows = ix.update(root);
      assert.equal(rows.length, 2);
      assert.notEqual(rows[0].id, rows[1].id);
      assert.equal(rows[0].prompt, "One");
      assert.equal(rows[0].answer, "Two");
      assert.equal(rows[1].answer, "");
      const last = root.lastElementChild;
      last.textContent = "Edited";
      ix.dirty(last);
      assert.ok(ix.patch([last]));
      assert.equal(rows[1].prompt, "Edited");
      const response = last.previousElementSibling;
      response.textContent = "新しい 🔥";
      ix.dirty(response);
      assert.ok(ix.patch([response]));
      assert.equal(rows[0].answer, "新しい 🔥");
      last.remove();
      assert.equal(ix.update(root).length, 1);
      root.innerHTML =
        "<form><textarea>draft</textarea></form><article>broken layout</article>";
      assert.equal(ix.update(root).length, 0);
      w.close();
    },
  );
}
test("image attachments, UI controls, untrusted strings, duplicate IDs", () => {
  const w = fixture(
    '<div data-message-id="a" data-user-message-bubble><img alt="photo"><button>ignore</button></div><div data-message-id="a" data-user-message-bubble>&lt;img onerror=alert(1)&gt;</div>',
  );
  const ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  const rows = ix.update(w.document.body);
  assert.equal(rows[0].prompt, "photo");
  assert.equal(rows[1].prompt, "<img onerror=alert(1)>");
  assert.ok(ix.partial);
  assert.notEqual(rows[0].id, rows[1].id);
  w.close();
});
test("large index and single streamed edit avoid full re-extraction", (t) => {
  const w = fixture(
    Array.from(
      { length: 2000 },
      (_, i) =>
        '<div data-user-message-bubble data-message-id="' +
        i +
        '">Prompt ' +
        i +
        "</div>",
    ).join("") +
      '<div data-message-author-role="assistant">' +
      "z".repeat(200000) +
      "</div>",
  );
  const ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  let then = performance.now();
  ix.update(w.document.body);
  t.diagnostic("jsdom index ms " + Math.round(performance.now() - then));
  assert.equal(ix.rows.length, 2000);
  then = performance.now();
  assert.equal(w.CN.search(ix.rows, "prompt 1999").length, 1);
  t.diagnostic("search ms " + (performance.now() - then).toFixed(1));
  ix.snapshot = () => assert.fail("stream must not rescan");
  const n = w.document.querySelector("main").lastChild;
  n.firstChild.appendData("last TOKEN");
  ix.dirty(n.firstChild);
  assert.ok(ix.patch([n]));
  assert.equal(w.CN.search(ix.rows, "token")[0], 1999);
  w.close();
});
