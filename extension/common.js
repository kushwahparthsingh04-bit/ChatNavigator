"use strict";
globalThis.CN = (() => {
  const sites = {
    "chatgpt.com": "ChatGPT",
    "gemini.google.com": "Gemini",
    "claude.ai": "Claude",
    "perplexity.ai": "Perplexity",
    "grok.com": "Grok",
  };
  const presets = [
    "#087F71",
    "#2365CA",
    "#7546C7",
    "#B33670",
    "#C24129",
    "#926006",
    "#475569",
  ];
  const color = (s) => typeof s === "string" && /^#[a-f0-9]{6}$/i.test(s);
  function settings(raw) {
    const v = raw || {};
    const size = (x, min, max, fallback) =>
      Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : fallback;
    return {
      enabled: v.enabled !== false,
      collapsed: !!v.collapsed,
      previews: !!v.previews,
      width: size(v.width, 260, 700, 316),
      height: size(v.height, 240, 1400, 478),
      x: size(v.x, 0, 20000, null),
      y: size(v.y, 0, 20000, 84),
      dock: ["left", "right"].includes(v.dock) ? v.dock : "float",
      mode: ["light", "dark"].includes(v.mode) ? v.mode : "system",
      accent: color(v.accent) ? v.accent : presets[0],
    };
  }
  return {
    sites,
    presets,
    settings,
    color,
    adapters: {},
    site: location.hostname.replace(/^www\./, ""),
  };
})();
