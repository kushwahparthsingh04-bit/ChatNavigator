"use strict";
(() => {
  const paths = {
    mark: "M3 5h18M3 11h10M3 17h6M11 16l10-5-4 11-2-5z",
    search: "M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
    settings:
      "M3 7h4m5 0h9M3 17h9m5 0h4M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
    hide: "M5 13h14",
    close: "M6 6l12 12M18 6 6 18",
    copy: "M9 9h11v12H9zM15 6V3H4v13h2",
    reply: "M3 4h18v13H9l-6 4zM7 9h10M7 13h6",
    scan: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M2 12h20",
    export: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  };
  function el(tag, cls = "", text = "") {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    return n;
  }
  function icon(name) {
    const ns = "http://www.w3.org/2000/svg",
      svg = document.createElementNS(ns, "svg");
    for (const [key, value] of Object.entries({
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.9",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    }))
      svg.setAttribute(key, value);
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", paths[name]);
    svg.append(p);
    return svg;
  }
  function button(label, fn, image, caption = false) {
    const b = el("button");
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label", label);
    if (image) b.append(icon(image));
    if (!image || caption) b.append(label);
    b.onclick = (e) => {
      e.stopPropagation();
      fn(e);
    };
    return b;
  }
  function label(text, input) {
    const n = el("label", "", text);
    n.append(input);
    return n;
  }
  function contrast(hex) {
    const values = hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722 > 0.179
      ? "#000"
      : "#fff";
  }
  function hueColor(h) {
    const f = (n) => {
      const k = (n + h / 30) % 12;
      return Math.round(
        255 * (0.44 - 0.32 * Math.max(-1, Math.min(k - 3, 9 - k, 1))),
      )
        .toString(16)
        .padStart(2, "0");
    };
    return "#" + f(0) + f(8) + f(4);
  }

  function panel(host, prefs, actions, signal) {
    const shadow = host.attachShadow({ mode: "closed" });
    const sheet = el("style", "", CN.css);
    shadow.append(sheet);
    const box = el("section");
    box.setAttribute("aria-label", "ChatNavigator");
    box.setAttribute("data-cn-panel", "");
    shadow.append(box);
    const media = matchMedia("(prefers-color-scheme:dark)");
    const head = el("header"),
      logo = el("span", "mark"),
      bar = el("div", "bar"),
      input = el("input"),
      count = el("output");
    const list = el("div", "list"),
      space = el("div", "space"),
      page = el("div", "page");
    const notice = el("div", "status"),
      foot = el("footer");
    notice.setAttribute("role", "status");
    list.setAttribute("role", "list");
    list.setAttribute("aria-label", "Prompts");
    input.type = "search";
    input.placeholder = "Search prompts & answers";
    input.setAttribute("aria-label", input.placeholder);
    logo.append(icon("mark"));
    const gear = button(
      "Appearance and layout",
      () => view(current === "settings" ? "" : "settings"),
      "settings",
    );
    const hide = button(
      "Collapse outline",
      () => {
        save({ collapsed: true });
        pill.focus();
      },
      "hide",
    );
    const pill = button("Open outline", () => {
      save({ collapsed: false });
      input.focus();
    });
    pill.textContent = "";
    const badge = el("span", "mark");
    badge.append(icon("mark"));
    const total = el("span");
    pill.append(badge, total);
    head.tabIndex = 0;
    head.setAttribute("aria-label", "Move outline with arrow keys");
    head.onkeydown = (e) => {
      if (e.target !== head || !e.key.startsWith("Arrow")) return;
      e.preventDefault();
      const r = box.getBoundingClientRect();
      save({
        dock: "float",
        x: r.x + 16 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
        y: r.y + 16 * ((e.key === "ArrowDown") - (e.key === "ArrowUp")),
      });
    };
    head.append(logo, el("strong", "", "ChatNavigator"), gear, hide);
    bar.append(icon("search"), input, count);
    list.append(space);
    const scan = button(
      "Scan chat",
      () => (busy ? actions.cancel() : actions.scan()),
      "scan",
      true,
    );
    scan.className = "primary";
    const exp = button(
      "Export",
      () => view(current === "export" ? "" : "export"),
      "export",
      true,
    );
    foot.append(scan, exp);
    const grip = button("Resize with arrow keys", () => {});
    grip.className = "grip";
    grip.textContent = "";
    box.append(pill, head, bar, list, page, notice, foot, grip);
    let rows = [],
      hits = [],
      busy = false,
      current = "",
      selected = null,
      visibleStart = -1;
    let generation = 0;
    const urls = new Map();
    function revokeDownloads() {
      for (const [url, timer] of urls) {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      urls.clear();
    }
    signal.addEventListener("abort", revokeDownloads, { once: true });
    let stride = 43,
      previousFocus;
    const status = (s) => {
      if (!signal.aborted && notice.textContent !== s) notice.textContent = s;
    };
    function save(patch) {
      if (patch.collapsed && busy) actions.cancel();
      if (patch.previews !== undefined && patch.previews !== prefs.previews) {
        prefs.previews = patch.previews;
        update();
      }
      prefs = CN.settings({ ...prefs, ...patch });
      layout();
      actions.save(patch);
    }
    function theme(accent = prefs.accent) {
      box.classList.toggle(
        "dark",
        prefs.mode === "dark" || (prefs.mode === "system" && media.matches),
      );
      box.style.setProperty("--accent", accent);
      box.style.setProperty("--on", contrast(accent));
    }
    function layout() {
      theme();
      const mini = prefs.collapsed,
        floating = prefs.dock === "float";
      box.classList.toggle("pill", mini);
      pill.hidden = !mini;
      for (const n of [head, foot, notice]) n.hidden = mini;
      bar.hidden = list.hidden = mini || !!current;
      page.hidden = mini || !current;
      grip.hidden = mini || !floating;
      const w = Math.min(mini ? 78 : prefs.width, innerWidth - 12);
      const h = Math.min(
        mini ? 44 : floating ? prefs.height : Math.max(240, innerHeight - 108),
        innerHeight - 12,
      );
      const x =
        prefs.dock === "left"
          ? 8
          : floating && prefs.x !== null
            ? prefs.x
            : innerWidth - w - 14;
      const y = floating ? prefs.y : 56;
      Object.assign(box.style, {
        width: w + "px",
        height: Math.max(44, h) + "px",
        left: Math.max(5, Math.min(x, innerWidth - w - 6)) + "px",
        top: Math.max(5, Math.min(y, innerHeight - h - 6)) + "px",
      });
      render();
    }
    function drag(handle, resize) {
      handle.onpointerdown = (e) => {
        if (e.button !== 0 || (e.target.closest("button") && !resize)) return;
        const r = box.getBoundingClientRect();
        handle.setPointerCapture(e.pointerId);
        let patch;
        handle.onpointermove = (p) => {
          const dx = p.clientX - e.clientX,
            dy = p.clientY - e.clientY;
          patch = resize
            ? { width: r.width + dx, height: r.height + dy }
            : { dock: "float", x: r.x + dx, y: r.y + dy };
          prefs = CN.settings({ ...prefs, ...patch });
          layout();
        };
        handle.onlostpointercapture = () => {
          handle.onpointermove = null;
          if (patch) save(patch);
        };
      };
    }
    drag(head, false);
    drag(grip, true);
    grip.onkeydown = (e) => {
      if (!e.key.startsWith("Arrow")) return;
      e.preventDefault();
      save({
        width:
          prefs.width +
          20 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
        height:
          prefs.height + 20 * ((e.key === "ArrowDown") - (e.key === "ArrowUp")),
      });
    };
    function view(name) {
      current = name;
      page.replaceChildren();
      gear.setAttribute("aria-pressed", String(name === "settings"));
      exp.setAttribute("aria-pressed", String(name === "export"));
      if (name) {
        page.append(
          el(
            "h2",
            "",
            name === "settings"
              ? "Appearance & layout"
              : "Export all " + rows.length + " prompts",
          ),
        );
        if (name === "settings") settings();
        else
          for (const md of [false, true]) {
            const group = el("div", "actions");
            group.setAttribute("role", "group");
            group.setAttribute("aria-label", md ? "Markdown" : "Plain text");
            group.append(
              button("Copy", () => copy(CN.outline(rows, md))),
              button("Download", () => download(md)),
            );
            page.append(el("b", "", md ? "Markdown" : "Plain text"), group);
          }
        page.append(button("Back to outline", () => view(""), "close", true));
      }
      layout();
      if (!name) input.focus();
      else page.querySelector("select,button")?.focus();
    }
    function settings() {
      function choices(title, key, options) {
        const select = el("select");
        for (const value of options) {
          const opt = el("option", "", value[0].toUpperCase() + value.slice(1));
          opt.value = value;
          select.append(opt);
        }
        select.value = prefs[key];
        select.onchange = () => save({ [key]: select.value });
        page.append(label(title, select));
      }
      choices("Panel", "dock", ["float", "left", "right"]);
      choices("Mode", "mode", ["system", "light", "dark"]);
      const preview = el("input");
      preview.type = "checkbox";
      preview.checked = prefs.previews;
      preview.onchange = () => save({ previews: preview.checked });
      page.append(label("Answer previews", preview));
      const colors = el("div", "colors"),
        hex = el("input", "hex"),
        hue = el("input");
      hex.value = prefs.accent;
      hex.maxLength = 7;
      hue.type = "range";
      hue.max = 359;
      hue.value = 170;
      const swatches = () =>
        [...colors.children].forEach((n, i) =>
          n.setAttribute(
            "aria-pressed",
            String(CN.presets[i] === prefs.accent),
          ),
        );
      function apply(accent) {
        if (!CN.color(accent)) {
          hex.value = prefs.accent;
          theme();
          status("Use a HEX color like #087F71");
          return;
        }
        hex.value = accent;
        save({ accent });
        swatches();
      }
      for (const c of CN.presets) {
        const b = button(c, () => apply(c));
        b.textContent = "";
        b.style.background = c;
        colors.append(b);
      }
      swatches();
      hex.oninput = () => {
        if (CN.color(hex.value)) theme(hex.value);
      };
      hex.onchange = () => apply(hex.value);
      hue.oninput = () => {
        hex.value = hueColor(Number(hue.value));
        theme(hex.value);
      };
      hue.onchange = () => apply(hex.value);
      page.append(
        colors,
        label("Accent HEX", hex),
        label("Hue", hue),
        button(
          "Apply colors to all sites",
          () => actions.all(prefs),
          "settings",
          true,
        ),
      );
    }
    async function copy(value) {
      const stamp = generation;
      if (signal.aborted || !actions.valid()) return;
      try {
        if (!value || signal.aborted) throw Error();
        await navigator.clipboard.writeText(value);
        if (generation === stamp) status("Copied");
      } catch {
        if (generation === stamp)
          status("Copy unavailable. Check clipboard access or try Export.");
      }
    }
    function download(md) {
      if (signal.aborted || !actions.valid()) return;
      const a = el("a");
      try {
        const value = CN.outline(rows, md);
        if (!value) throw Error();
        const url = URL.createObjectURL(
          new Blob([value], { type: "text/plain;charset=utf-8" }),
        );
        urls.set(
          url,
          setTimeout(() => {
            urls.delete(url);
            URL.revokeObjectURL(url);
          }, 15000),
        );
        a.href = url;
        a.download = "ChatNavigator." + (md ? "md" : "txt");
        a.hidden = true;
        box.append(a);
        a.click();
        status("Download requested. If blocked, use Copy.");
      } catch {
        status("Download unavailable. Try Copy.");
      } finally {
        a.remove();
      }
    }
    function render(force = false) {
      if (list.hidden) {
        space.replaceChildren();
        visibleStart = -1;
        return;
      }
      const first = Math.max(0, Math.floor(list.scrollTop / stride) - 4);
      if (!force && first === visibleStart) return;
      visibleStart = first;
      const focus = shadow.activeElement,
        focused = focus?.closest(".entry");
      const child = focused && [...focused.children].indexOf(focus);
      const frag = document.createDocumentFragment();
      if (!hits.length)
        frag.append(
          el(
            "div",
            "empty",
            rows.length
              ? "No matches. Try a shorter phrase."
              : "No prompts visible yet.",
          ),
        );
      const end = Math.min(
        hits.length,
        first + Math.ceil(list.clientHeight / stride) + 9,
      );
      for (let i = first; i < end; i++) {
        const j = hits[i],
          row = rows[j],
          stamp = generation;
        const item = el(
          "div",
          "entry" + (row.id === selected ? " current" : ""),
        );
        const active = () =>
          stamp === generation &&
          !signal.aborted &&
          space.contains(item) &&
          rows[j] === row;
        item.dataset.pos = i;
        item.setAttribute("role", "listitem");
        item.setAttribute("aria-posinset", i + 1);
        item.setAttribute("aria-setsize", hits.length);
        item.style.top = i * stride + "px";
        item.style.height = stride + "px";
        const jump = button(
          "Prompt " + (j + 1) + ": " + row.prompt.slice(0, 500),
          () => {
            if (!active()) return;
            selected = row.id;
            actions.jump(row);
            render(true);
          },
        );
        jump.className = "jump";
        jump.textContent = "";
        const text = el("span", "text"),
          prompt = el("span", "", row.prompt.slice(0, 500));
        prompt.dir = "auto";
        text.append(prompt);
        if (prefs.previews) {
          const a = el(
            "small",
            "",
            row.answer.slice(0, 400) || "Answer unavailable",
          );
          a.dir = "auto";
          text.append(a);
        }
        jump.append(el("span", "num", String(j + 1).padStart(2, "0")), text);
        const cp = button(
          "Copy prompt " + (j + 1),
          () => active() && copy(row.prompt),
          "copy",
        );
        const ca = button(
          "Copy answer " + (j + 1),
          () => active() && copy(row.answer),
          "reply",
        );
        cp.className = ca.className = "copy";
        ca.disabled = !row.answer;
        item.append(jump, cp, ca);
        frag.append(item);
      }
      space.replaceChildren(frag);
      if (focused)
        space
          .querySelector('[data-pos="' + focused.dataset.pos + '"]')
          ?.children[child]?.focus({ preventScroll: true });
    }
    function update(data = rows, answersOnly = false) {
      if (answersOnly && !input.value && data === rows) {
        for (const item of space.querySelectorAll(".entry")) {
          const a = rows[hits[Number(item.dataset.pos)]]?.answer;
          if (item.lastChild.disabled !== !a) item.lastChild.disabled = !a;
          const small = item.querySelector("small");
          if (small) {
            const text = a?.slice(0, 400) || "Answer unavailable";
            if (small.textContent !== text) small.textContent = text;
          }
        }
        return;
      }
      rows = data;
      hits = CN.search(rows, input.value);
      stride = prefs.previews ? 62 : 43;
      const counter = hits.length + " / " + rows.length;
      if (count.textContent !== counter) count.textContent = counter;
      if (current === "export")
        page.querySelector("h2").textContent =
          "Export all " + rows.length + " prompts";
      total.textContent = String(rows.length);
      exp.disabled = !rows.length;
      space.style.height = hits.length * stride + "px";
      render(true);
    }
    function focusSearch() {
      if (!shadow.activeElement) previousFocus = document.activeElement;
      if (prefs.collapsed) save({ collapsed: false });
      view("");
      input.select();
    }
    input.oninput = () => {
      list.scrollTop = 0;
      update();
    };
    list.onscroll = () => render();
    box.onkeydown = (e) => {
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (busy) actions.cancel();
        else if (current) view("");
        else if (input.value) {
          input.value = "";
          input.oninput();
          input.focus();
        } else {
          save({ collapsed: true });
          if (previousFocus?.isConnected)
            previousFocus.focus({ preventScroll: true });
          else pill.focus();
        }
        return;
      }
      const item = e.target.closest(".entry");
      if (!item && e.target !== input) return;
      if (e.key === "Enter" && e.target === input && hits.length) {
        e.preventDefault();
        list.scrollTop = 0;
        render(true);
        space.querySelector(".jump")?.click();
        return;
      }
      if (
        !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) ||
        (!item && e.key !== "ArrowDown")
      )
        return;
      e.preventDefault();
      const i =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? hits.length - 1
            : Number(item?.dataset.pos ?? -1) +
              (e.key === "ArrowDown" ? 1 : -1);
      if (i < 0) return input.focus();
      if (i >= hits.length) return;
      if (
        i * stride < list.scrollTop ||
        (i + 1) * stride > list.scrollTop + list.clientHeight
      )
        list.scrollTop = i * stride;
      render(true);
      space
        .querySelector('[data-pos="' + i + '"] .jump')
        ?.focus({ preventScroll: true });
    };
    media.addEventListener("change", () => theme(), { signal });
    window.addEventListener("resize", layout, { signal });
    const observer = new ResizeObserver(() => render(true));
    observer.observe(list);
    signal.addEventListener("abort", () => observer.disconnect(), {
      once: true,
    });
    update();
    layout();
    return {
      update,
      status,
      focusSearch,

      preferences(p) {
        if (p.collapsed && busy) actions.cancel();
        prefs = p;
        update();
        layout();
      },
      busy(value) {
        busy = value;
        scan.replaceChildren(
          icon(value ? "close" : "scan"),
          value ? "Cancel" : "Scan chat",
        );
        scan.title = value ? "Cancel" : "Scan chat";
        scan.setAttribute("aria-label", scan.title);
      },
      reset() {
        generation++;
        revokeDownloads();
        space.replaceChildren();
        previousFocus = null;
        input.value = "";
        current = "";
        gear.setAttribute("aria-pressed", "false");
        exp.setAttribute("aria-pressed", "false");
        page.replaceChildren();
        list.scrollTop = 0;
        selected = null;
        update([]);
        layout();
      },
    };
  }
  Object.assign(CN, { panel, contrast, hueColor });
})();
