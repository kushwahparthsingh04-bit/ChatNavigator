const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture } = require("./setup.cjs");
const key = (n) => String(n).padStart(64, "0");
const rows = [{ id: "data-message-id:123", prompt: "one" }];
const write = (n, epoch = 1) => ({ type: "write", key: key(n), rows, epoch });
const on = { type: "retention", days: 1 };
function make() {
  return fixture(
    '<header data-testid="user-menu" data-account-id="account1"></header><nav><a href="/c/test"></a></nav>',
    "chatgpt.com",
    "/c/test",
    ["common", "adapters/chatgpt", "cache"],
  );
}
test("account, origin, private mode, temporary chats and route gating", () => {
  const w = make(),
    { CN } = w,
    a = CN.adapters[CN.site];
  const first = CN.scope(a, false);
  assert.ok(first);
  for (const priv of [true, undefined]) assert.equal(CN.scope(a, priv), null);
  const account = w.document.querySelector("header");
  account.dataset.accountId = "account2";
  assert.ok(CN.scope(a, false));
  assert.notEqual(CN.scope(a, false), first);
  for (const route of [
    "/share/test",
    "/c/test?temporary-chat=true",
    "/c/other",
    "/app",
    "/",
  ]) {
    w.history.replaceState(null, "", route);
    assert.equal(CN.scope(a, false), null);
  }
  w.history.replaceState(null, "", "/c/test");
  account.dataset.temporaryChat = "true";
  assert.equal(CN.scope(a, false), null);
  delete account.dataset.temporaryChat;
  account.remove();
  assert.equal(CN.scope(a, false), null);
  w.close();
});
test("retention off by default, corrupt/version reset, no arbitrary fields, clear barrier and expiry", () => {
  const w = make(),
    { reduce } = w.CN;
  for (const raw of [
    undefined,
    {},
    { version: 0, days: 30, items: [{}] },
    { version: 1, items: "bad" },
  ]) {
    assert.equal(reduce(raw, write(1)).reply.count, 0);
  }
  let state = reduce(undefined, on).state;
  for (const bad of [
    [null],
    [...rows, ...rows],
    [{ ...rows[0], answer: "not allowed" }],
    [{ id: "node:1", prompt: "x" }],
  ]) {
    assert.equal(reduce(state, { ...write(1), rows: bad }).reply.count, 0);
  }
  state = reduce(state, write(1), 100).state;
  assert.equal(reduce(state, { type: "status" }, 86400100).reply.count, 0);
  state = reduce(state, { type: "clear" }, 101).state;
  assert.equal(reduce(state, write(2), 102).reply.count, 0);
  w.close();
});
test("LRU reads promote, distinct chats isolate, size budget applies", () => {
  const w = make(),
    { reduce } = w.CN;
  let state = reduce(null, on).state;
  for (let n = 1; n <= 24; n++) state = reduce(state, write(n)).state;
  state = reduce(state, { type: "read", key: key(1) }).state;
  state = reduce(state, write(25)).state;
  assert.equal(state.items.length, 24);
  assert.equal(
    reduce(state, { type: "read", key: key(2) }).reply.rows,
    undefined,
  );
  assert.equal(
    reduce(state, { type: "read", key: key(1) }).reply.rows[0].prompt,
    "one",
  );
  const huge = [{ id: rows[0].id, prompt: "a".repeat(1000001) }];
  assert.equal(
    reduce(state, { ...write(26), rows: huge }).state.items[0].key,
    key(25),
  );
  w.close();
});
test("background serializes tab writes, refuses private senders and recovers from storage failure", async () => {
  const w = make();
  let receive,
    fail = false;
  const data = {};
  const event = { addListener() {} };
  w.browser = {
    runtime: {
      id: "test",
      onMessage: {
        addListener(fn) {
          receive = fn;
        },
      },
      onStartup: event,
    },
    storage: {
      local: {
        async get() {
          if (fail) throw Error();
          return structuredClone(data);
        },
        async set(p) {
          await new Promise((r) => setTimeout(r, 5));
          Object.assign(data, p);
        },
      },
    },
    alarms: {
      onAlarm: event,
      async get() {
        return { name: "expire" };
      },
      create() {
        assert.fail("alarm reset");
      },
    },
    commands: { onCommand: event },
  };
  w.load("background");
  const send = (m, incognito = false) =>
    receive(m, { id: "test", tab: { incognito } });
  await send(on);
  await Promise.all([send(write(1)), send(write(2)), send(write(3), true)]);
  assert.equal(data.cache.items.length, 2);
  assert.equal(
    (await send({ type: "read", key: key(1) }, true)).rows,
    undefined,
  );
  await Promise.all(
    [{ enabled: false }, { accent: "#112233" }].map((patch) =>
      send({ type: "setting", site: "chatgpt.com", patch }),
    ),
  );
  assert.equal(data["chatgpt.com"].enabled, false);
  assert.equal(data["chatgpt.com"].accent, "#112233");
  fail = true;
  await assert.rejects(send(write(4)));
  fail = false;
  await send({ type: "clear" });
  assert.equal(data.cache.items.length, 0);
  w.close();
});
test("stale same-chat writes cannot overwrite a newer snapshot or refresh its expiry", () => {
  const w = make(),
    { reduce } = w.CN;
  let state = reduce(null, on, 10).state;
  const first = reduce(state, { ...write(1), revision: 0 }, 11);
  const stale = reduce(
    first.state,
    { ...write(1), rows: [{ id: rows[0].id, prompt: "old" }], revision: 0 },
    20,
  );
  assert.equal(stale.state.items[0].rows[0].prompt, "one");
  assert.equal(stale.state.items[0].time, 11);
  assert.equal(stale.reply.saved, false);
  w.close();
});
test("cache refuses forged account and saved-link evidence from message markup", () => {
  const w = make();
  const a = w.CN.adapters[w.CN.site];
  const wrapper = w.document.createElement("article");
  wrapper.dataset.messageAuthorRole = "assistant";
  wrapper.append(
    w.document.querySelector("header"),
    w.document.querySelector("nav"),
  );
  w.document.querySelector("main").append(wrapper);
  assert.equal(w.CN.scope(a, false), null);
  w.close();
});
test("corrupt, oversized, duplicate-key snapshots are discarded before replying", () => {
  const w = make(),
    { reduce } = w.CN;
  const read = { type: "read", key: key(1) },
    entry = { key: key(1), rows, time: 1, revision: 1 };
  for (const items of [
    [entry, entry],
    [{ ...entry, rows: [{ ...rows[0], prompt: "z".repeat(1100000) }] }],
    [{ ...entry, rows: [{ id: "data-secret:x", prompt: "x" }] }],
  ]) {
    assert.equal(
      reduce({ version: 2, epoch: 1, days: 1, sequence: 1, items }, read, 2)
        .reply.rows,
      undefined,
    );
  }
  w.close();
});
test("v1 snapshots and their consent never migrate into the corrected cache", () => {
  const w = make();
  const legacy = {
    version: 1,
    days: 30,
    epoch: 1,
    items: [{ key: key(1), rows, time: 1 }],
  };
  const { state, reply } = w.CN.reduce(
    legacy,
    { type: "read", key: key(1) },
    2,
  );
  assert.equal(state.version, 2);
  assert.equal(state.days, 0);
  assert.equal(reply.count, 0);
  assert.equal(reply.rows, undefined);
  w.close();
});
test("cache reads and identical snapshots do not extend a prompt's expiry", () => {
  const w = make(),
    { reduce } = w.CN;
  const one = reduce(reduce(null, on).state, write(1), 1);
  const two = reduce(one.state, { type: "read", key: key(1) }, 86400000);
  const three = reduce(
    two.state,
    { ...write(1), revision: two.reply.revision },
    86400000,
  );
  assert.equal(three.state.items[0].time, 1);
  assert.equal(
    reduce(three.state, { type: "status" }, 86400001).reply.count,
    0,
  );
  w.close();
});
