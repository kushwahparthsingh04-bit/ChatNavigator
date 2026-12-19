const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./setup.cjs");
function scenario() {
  const w = fixture(
    '<div data-user-message-bubble data-message-id="first">A</div>',
  );
  w.load("navigation");
  const root = w.document.querySelector("main"),
    n = root.firstChild,
    ix = new w.CN.Index(w.CN.adapters[w.CN.site]);
  ix.update(root);
  root.style.overflow = "auto";
  Object.defineProperties(root, {
    scrollHeight: { value: 1900, configurable: true },
    clientHeight: { value: 300 },
  });
  root.scrollTop = 500;
  root.getBoundingClientRect = () => ({ top: 0, bottom: 300 });
  n.getBoundingClientRect = () => ({
    top: 780 - root.scrollTop,
    bottom: 800 - root.scrollTop,
    width: 100,
    height: 20,
  });
  const moves = [];
  root.scrollTo = ({ top }) => {
    root.scrollTop = Math.min(1600, Math.max(0, top));
    moves.push(root.scrollTop);
  };
  const controller = new w.AbortController();
  const args = {
    index: ix,
    signal: controller.signal,
    valid: () => true,
    refresh() {},
    status() {},
    highlight() {
      assert.fail("wrong target");
    },
    wait: async () => {},
  };
  return { w, n, ix, root, moves, controller, args };
}
test("an unknown target never moves the conversation", async () => {
  const { w, args, moves, root } = scenario();
  args.target = { id: "data-message-id:absent", text: "A" };
  assert.match(await w.CN.travel(args), /unavailable/);
  assert.deepEqual(moves, []);
  assert.equal(root.scrollTop, 500);
  w.close();
});
test("cancel and route supersession do not restore or continue scrolling", async () => {
  for (const change of [true, false]) {
    const { w, args, controller, moves } = scenario();
    let active = true;
    args.valid = () => active;
    args.wait = async () => {
      if (change) controller.abort();
      else active = false;
    };
    await w.CN.travel(args);
    assert.equal(moves.length, 1);
    w.close();
  }
});
test("reject recycled exact target after settling, even with identical prompt", async () => {
  const { w, args, n } = scenario();
  args.target = { id: "data-message-id:first", text: "A" };
  args.wait = async () => {
    n.dataset.messageId = "another";
  };
  assert.match(await w.CN.travel(args), /unavailable/);
  w.close();
});
test("timeout yields explicit partial status", async () => {
  const { w, args } = scenario();
  let now = 0;
  args.clock = () => now;
  args.wait = async () => {
    now += 61000;
  };
  assert.match(await w.CN.travel(args), /Partial/);
  w.close();
});
test("a remount near the end uses a verified scan position within the jump budget", async () => {
  const { w, n, args, ix, root, moves } = scenario();
  const id = "data-message-id:last";
  ix.rows.push({ id, prompt: "A" });
  ix.positions.set(id, 1500);
  args.target = { id, text: "A" };
  let now = 0,
    highlighted = false;
  args.clock = () => now;
  args.wait = async () => {
    now += 500;
  };
  args.refresh = () => {
    if (root.scrollTop === 1500) {
      n.dataset.messageId = "last";
      ix.update(root, 1, true);
    }
  };
  args.highlight = () => {
    highlighted = true;
  };
  n.getBoundingClientRect = () => ({
    top: 5,
    bottom: 30,
    height: 25,
    width: 200,
  });
  root.getBoundingClientRect = () => ({ top: 0, bottom: 300 });
  await w.CN.travel(args);
  assert.ok(now < 22000);
  assert.equal(moves[0], 1500);
  assert.ok(highlighted);
  w.close();
});
test("restoration without a surviving anchor does not treat appended rows as prepends", async () => {
  const { w, root, args, moves } = scenario();
  let height = 1900;
  Object.defineProperty(root, "scrollHeight", { get: () => height });
  args.wait = async () => {
    height = 2000;
  };
  root.scrollTo = ({ top }) => {
    root.scrollTop = Math.min(1700, Math.max(0, top));
    moves.push(root.scrollTop);
  };
  await w.CN.travel(args);
  assert.equal(moves.at(-1), 500);
  w.close();
});
test("no fallback to a different prompt when a previously indexed target is edited without notification", async () => {
  const { w, n, root, args } = scenario();
  args.target = { id: "data-message-id:first", text: "A" };
  n.getBoundingClientRect = () => ({
    top: 10,
    bottom: 20,
    width: 100,
    height: 10,
  });
  root.getBoundingClientRect = () => ({ top: 0, bottom: 300 });
  args.wait = async () => {
    n.textContent = "changed";
  };
  assert.doesNotMatch(await w.CN.travel(args), /located/);
  w.close();
});

test("one centered move in the shared conversation pane, respecting reduced motion", async () => {
  for (const reduced of [false, true]) {
    const { w, root, n, ix, args } = scenario();
    w.matchMedia = () => ({ matches: reduced });
    const wrap = w.document.createElement("div");
    root.append(wrap);
    wrap.append(n);
    wrap.style.overflowY = "auto";
    Object.defineProperties(wrap, {
      clientHeight: { value: 100 },
      scrollHeight: { value: 200 },
    });
    wrap.getBoundingClientRect = () => n.getBoundingClientRect();
    wrap.scrollTo = () => assert.fail("scrolled an individual prompt");
    root.insertAdjacentHTML(
      "beforeend",
      '<div data-user-message-bubble data-message-id="peer">A</div>',
    );
    ix.update(root);
    ix.positions.set(ix.key(n), 0);
    n.scrollIntoView = () => assert.fail("scrolled outer ancestors");
    root.getBoundingClientRect = () => ({ top: 40, bottom: 340 });
    const calls = [];
    root.scrollTo = ({ top, behavior }) => {
      calls.push([top, behavior]);
      root.scrollTop = top;
    };
    args.target = { id: ix.key(n), text: "A" };
    args.highlight = (el) => assert.equal(el, n);
    assert.equal(await w.CN.travel(args), "Prompt located");
    assert.deepEqual(calls, [[600, reduced ? "instant" : "smooth"]]);
    w.close();
  }
});

test("a verified remount while scrolling needs no second move", async () => {
  const { w, root, n, ix, args, moves } = scenario();
  args.target = { id: ix.key(n), text: "A" };
  const replacement = n.cloneNode(true);
  replacement.getBoundingClientRect = n.getBoundingClientRect;
  args.refresh = () => {
    n.replaceWith(replacement);
    ix.update(root, 1, true);
  };
  args.highlight = (el) => assert.equal(el, replacement);
  assert.equal(await w.CN.travel(args), "Prompt located");
  assert.deepEqual(moves, [640]);
  w.close();
});

test("a later virtual turn without a useful offset never triggers an upward sweep", async () => {
  for (const hint of [undefined, 0]) {
    const { w, root, n, ix, args, moves } = scenario();
    const id = "data-message-id:next";
    ix.rows.push({ id, prompt: "A" });
    if (hint !== undefined) ix.positions.set(id, hint);
    args.target = { id, text: "A" };
    args.refresh = () => {
      n.dataset.messageId = "next";
      ix.update(root, 1, true);
    };
    args.highlight = (el) => assert.equal(el, n);
    assert.equal(await w.CN.travel(args), "Prompt located");
    assert.deepEqual(moves, [746]);
    w.close();
  }
});

test("cancelling an in-flight smooth move brakes at its current offset", async () => {
  const { w, root, n, ix, args, controller } = scenario();
  const calls = [];
  args.target = { id: ix.key(n), text: "A" };
  root.scrollTo = ({ top, behavior }) => calls.push([top, behavior]);
  args.wait = async () => {
    root.scrollTop = 550;
    controller.abort();
  };
  await w.CN.travel(args);
  assert.deepEqual(calls, [
    [640, "smooth"],
    [550, "instant"],
  ]);
  w.close();
});

test("a stalled native animation stops within the polling budget without retrying", async () => {
  const { w, root, n, ix, args } = scenario();
  let samples = 0;
  const calls = [];
  args.target = { id: ix.key(n), text: "A" };
  root.scrollTo = ({ top, behavior }) => calls.push([top, behavior]);
  args.wait = async () => {
    samples++;
  };
  assert.match(await w.CN.travel(args), /unavailable/);
  assert.ok(samples <= 32);
  assert.deepEqual(calls, [
    [640, "smooth"],
    [500, "instant"],
  ]);
  w.close();
});

test("a late virtual remount verifies the measured offset without another scroll", async () => {
  const { w, root, ix, args, moves } = scenario();
  const id = "data-message-id:late";
  ix.rows.push({ id, prompt: "A" });
  ix.positions.set(id, 850);
  args.target = { id, text: "A" };
  let mounted;
  args.wait = async (ms) => {
    if (ms !== 220) return;
    mounted = w.document.createElement("article");
    mounted.dataset.messageId = "late";
    mounted.dataset.messageAuthorRole = "user";
    mounted.textContent = "A";
    mounted.getBoundingClientRect = () => ({
      top: 140,
      bottom: 160,
      height: 20,
      width: 100,
    });
    root.append(mounted);
  };
  args.refresh = () => ix.update(root, 1, true);
  args.highlight = (el) => assert.equal(el, mounted);
  assert.equal(await w.CN.travel(args), "Prompt located");
  assert.deepEqual(moves, [850]);
  w.close();
});
