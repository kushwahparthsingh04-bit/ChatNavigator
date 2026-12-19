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
test("stalled or missing target is bounded and restores scroll", async () => {
  const { w, args, moves } = scenario();
  args.target = { id: "data-message-id:absent", text: "A" };
  assert.match(await w.CN.travel(args), /unavailable/);
  assert.ok(moves.length < 40);
  assert.equal(moves.at(-1), 500);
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
  n.scrollIntoView = () => {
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
  ix.positions = new Map([[id, 1500]]);
  args.target = { id, text: "A" };
  let now = 0,
    highlighted = false;
  args.clock = () => now;
  args.wait = async () => {
    now += 11500;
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
  n.scrollIntoView = () => {};
  await w.CN.travel(args);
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
  n.scrollIntoView = () => {
    n.textContent = "changed";
  };
  assert.doesNotMatch(await w.CN.travel(args), /located/);
  w.close();
});
