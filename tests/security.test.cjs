const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const manifest = require("../extension/manifest.json");
test("release permissions and scope stay narrow", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["storage", "alarms"]);
  assert.deepEqual(
    manifest.browser_specific_settings.gecko.data_collection_permissions
      .required,
    ["none"],
  );
  assert.equal(manifest.host_permissions, undefined);
  assert.deepEqual(
    manifest.content_scripts[0].matches,
    [
      "chatgpt.com",
      "gemini.google.com",
      "claude.ai",
      "perplexity.ai",
      "www.perplexity.ai",
      "grok.com",
    ].map((host) => "https://" + host + "/*"),
  );
});
test("shipped JS stays offline and avoids executable markup and site mutation APIs", () => {
  for (const name of fs
    .readdirSync("extension", { recursive: true })
    .filter((n) => n.endsWith(".js"))) {
    const js = fs.readFileSync("extension/" + name, "utf8");
    assert.doesNotMatch(
      js,
      /\b(fetch|eval|Function|XMLHttpRequest|WebSocket|EventSource|sendBeacon|insertAdjacentHTML|requestSubmit|submit)\s*\(|\.innerHTML\s*=|\.outerHTML\s*=|console\.|document\.cookie|localStorage|wrappedJSObject|browser\.(webRequest|cookies)/,
      name,
    );
  }
  assert.match(fs.readFileSync("extension/panel.js", "utf8"), /mode: "closed"/);
});
test("packaging contains the MIT grant and only release files, even under optimized Python", (t) => {
  const { spawnSync } = require("node:child_process");
  const os = require("node:os"),
    path = require("node:path");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "chatnavigator-build-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const name of [
    "scripts",
    "extension",
    "LICENSE",
    "package.json",
    "package-lock.json",
  ])
    fs.cpSync(name, path.join(tmp, name), { recursive: true });
  const run = (...args) =>
    spawnSync("python3", ["-O", ...args], { cwd: tmp, encoding: "utf8" });
  const first = run("scripts/build.py");
  assert.equal(first.status, 0, first.stderr);
  const inspect = run(
    "-c",
    `import pathlib,zipfile
with zipfile.ZipFile(next(pathlib.Path("dist").glob("*.zip"))) as z:
    if z.read('LICENSE') != pathlib.Path('LICENSE').read_bytes():raise ValueError()
    if 'host.css' not in z.namelist():raise ValueError()`,
  );
  assert.equal(inspect.status, 0, inspect.stderr);
  fs.writeFileSync(path.join(tmp, "extension", "fixture-debug.js"), "");
  assert.notEqual(run("scripts/build.py").status, 0);
});
