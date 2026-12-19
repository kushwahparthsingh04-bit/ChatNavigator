const { JSDOM } = require("jsdom");
const fs = require("node:fs");
const path = require("node:path");
function fixture(
  html = "",
  host = "chatgpt.com",
  route = "/c/test",
  scripts = ["common", "index", "adapters/chatgpt"],
) {
  const dom = new JSDOM("<main>" + html + "</main>", {
    url: "https://" + host + route,
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const w = dom.window;
  w.load = (name) =>
    dom.getInternalVMContext() &&
    require("node:vm").runInContext(
      fs.readFileSync(path.resolve("extension", name + ".js"), "utf8"),
      dom.getInternalVMContext(),
      { filename: name },
    );
  scripts.forEach(w.load);
  return w;
}
module.exports = { fixture };
