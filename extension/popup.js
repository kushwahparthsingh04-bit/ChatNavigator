"use strict";
(() => {
  const $ = (s) => document.querySelector(s),
    send = (msg) => browser.runtime.sendMessage(msg);
  const status = $('[role="status"]'),
    retention = $("#retention");
  const inputs = {};
  function fail() {
    status.textContent = "Settings unavailable. Reopen to retry.";
  }
  async function update(note = "") {
    const prefs = await browser.storage.local.get(Object.keys(CN.sites));
    for (const key of Object.keys(inputs))
      inputs[key].checked = CN.settings(prefs[key]).enabled;
    const result = await send({ type: "status" });
    retention.value = String(result.days);
    status.textContent = note + result.count + " saved outlines";
  }
  async function change(msg) {
    try {
      await send(msg);
      await update("Saved · ");
    } catch {
      fail();
    }
  }
  for (const [site, name] of Object.entries(CN.sites)) {
    const label = document.createElement("label");
    const input = (inputs[site] = document.createElement("input"));
    input.type = "checkbox";
    input.onchange = () =>
      change({ type: "setting", site, patch: { enabled: input.checked } });
    label.append(name, input);
    $("#sites").append(label);
  }
  retention.onchange = () =>
    change({ type: "retention", days: Number(retention.value) });
  $("#clear").onclick = () => change({ type: "clear" });
  $("#reset").onclick = () => change({ type: "reset" });
  browser.commands
    .getAll()
    .then((commands) => {
      $("#shortcut").textContent =
        "Find in chat · " +
        (commands.find((c) => c.name === "find")?.shortcut || "Unassigned");
    })
    .catch(fail);
  update().catch(fail);
})();
