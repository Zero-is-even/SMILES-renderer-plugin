/*
 * SMILES Renderer 2.0.0 — Digital Garden plugin
 *
 * Syntaxes: `$smiles=CCO` (inline code), $smiles=CCO (bare text),
 * and fenced ```smiles blocks with one SMILES per line.
 * Loads smiles-drawer 2.1.7 from unpkg if it isn't already on the page.
 * Colours come from the surrounding text colour, so any theme works.
 */
(() => {
  "use strict";

  const PREFIX = "$smiles=";
  const CDN_FALLBACK = "https://unpkg.com/smiles-drawer@2.1.7/dist/smiles-drawer.min.js";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const SIZE = {
    inline: { width: 420, height: 260 },
    block: { width: 640, height: 340 }
  };

  const items = new Set();
  let libraryPromise = null;

  function hasLibrary() {
    return !!(window.SmilesDrawer && window.SmilesDrawer.SvgDrawer && window.SmilesDrawer.parse);
  }

  function loadLibrary() {
    if (hasLibrary()) return Promise.resolve(window.SmilesDrawer);
    if (libraryPromise) return libraryPromise;
    libraryPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = CDN_FALLBACK;
      s.onload = () => (hasLibrary() ? resolve(window.SmilesDrawer) : reject(new Error("SmilesDrawer has no SvgDrawer")));
      s.onerror = () => reject(new Error("Could not load SmilesDrawer"));
      document.head.appendChild(s);
    });
    return libraryPromise;
  }

  function parseColor(value) {
    const m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(value || "");
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  }

  function toHex(rgb) {
    return "#" + rgb.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
  }

  function themeFor(box) {
    const style = getComputedStyle(box);
    const text = parseColor(style.color) || [34, 34, 34];
    const luminance = (0.299 * text[0] + 0.587 * text[1] + 0.114 * text[2]) / 255;
    const onDark = luminance > 0.5;
    const carbon = toHex(text);
    const hydrogen = toHex(text.map((n) => n * 0.7 + (onDark ? 0 : 255) * 0.3));
    const hetero = onDark
      ? { O: "#ff6b5e", N: "#6aa6ff", F: "#7fd18a", CL: "#4fd1b5", BR: "#ff9f5a", I: "#b98cff", P: "#ff9f5a", S: "#f2c94c", B: "#ffa94d", SI: "#ffa94d" }
      : { O: "#d93c2e", N: "#2c6fd1", F: "#1f9a44", CL: "#0f8f78", BR: "#c2570f", I: "#7b3fc4", P: "#c2570f", S: "#b8860b", B: "#c46a0a", SI: "#c46a0a" };
    const theme = Object.assign({ C: carbon, H: hydrogen, BACKGROUND: "transparent" }, hetero);
    return { light: theme, dark: theme };
  }

  function newSvg(smiles, size) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(size.width));
    svg.setAttribute("height", String(size.height));
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Chemical structure: " + smiles);
    svg.classList.add("smiles-renderer-svg");
    return svg;
  }

  function showError(entry, message, error) {
    console.warn("[smiles-renderer]", message, entry.smiles, error || "");
    entry.svg.replaceChildren();
    entry.svg.classList.add("smiles-renderer-failed");
    const note = entry.box.querySelector(".smiles-renderer-error") || document.createElement("div");
    note.className = "smiles-renderer-error";
    note.textContent = message;
    if (!note.parentNode) entry.box.appendChild(note);
  }

  async function draw(entry) {
    let lib;
    try {
      lib = await loadLibrary();
    } catch (e) {
      return showError(entry, "Structure renderer could not be loaded.", e);
    }
    const size = SIZE[entry.kind];
    const target = newSvg(entry.smiles, size);
    try {
      const drawer = new lib.SvgDrawer({
        width: size.width,
        height: size.height,
        padding: 12,
        bondLength: 24,
        themes: themeFor(entry.box)
      });
      lib.parse(
        entry.smiles,
        (tree) => {
          try {
            // draw(tree, target, themeName, weights, infoOnly)
            // weights MUST be null (not false) or the drawer throws.
            drawer.draw(tree, target, "light", null, false);
            entry.svg.replaceWith(target);
            entry.svg = target;
            const err = entry.box.querySelector(".smiles-renderer-error");
            if (err) err.remove();
          } catch (e) {
            showError(entry, "Could not draw this structure.", e);
          }
        },
        (e) => showError(entry, "Invalid SMILES.", e)
      );
    } catch (e) {
      showError(entry, "Could not draw this structure.", e);
    }
  }

  function sourceDetails(smiles) {
    const details = document.createElement("details");
    details.className = "smiles-renderer-source";
    const summary = document.createElement("summary");
    summary.textContent = "SMILES";
    const code = document.createElement("code");
    code.textContent = smiles;
    details.append(summary, code);
    return details;
  }

  function build(smiles, kind) {
    const box = document.createElement(kind === "block" ? "figure" : "span");
    box.className = kind === "block" ? "smiles-renderer-block" : "smiles-renderer-inline";
    box.dataset.smilesRendered = "true";
    const svg = newSvg(smiles, SIZE[kind]);
    box.append(svg, sourceDetails(smiles));
    const entry = { svg, smiles, kind, box };
    items.add(entry);
    draw(entry);
    return box;
  }

  function scanInlineCode(root) {
    root.querySelectorAll("code:not([data-smiles-rendered])").forEach((code) => {
      if (code.closest("pre")) return;
      const text = (code.textContent || "").trim();
      if (!text.startsWith(PREFIX)) return;
      const smiles = text.slice(PREFIX.length).split(/\s/)[0];
      if (!smiles) return;
      code.dataset.smilesRendered = "true";
      code.replaceWith(build(smiles, "inline"));
    });
  }

  function scanFenced(root) {
    const selector = [
      'pre[class*="language-smiles"]',
      'pre[class*="lang-smiles"]',
      'pre[data-language="smiles"]',
      'pre > code[class*="language-smiles"]',
      'pre > code[class*="lang-smiles"]'
    ].join(",");
    root.querySelectorAll(selector).forEach((node) => {
      const pre = node.tagName === "PRE" ? node : node.closest("pre");
      if (!pre || pre.dataset.smilesRendered) return;
      pre.dataset.smilesRendered = "true";
      const lines = (pre.textContent || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (!lines.length) return;
      const list = document.createElement("div");
      list.className = "smiles-renderer-list";
      lines.forEach((smiles) => list.appendChild(build(smiles, "block")));
      pre.replaceWith(list);
    });
  }

  function scanText(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.includes(PREFIX)) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent || parent.closest("code, pre, script, style, textarea, input, svg, [data-smiles-rendered]")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach((node) => {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let cursor = 0;
      let changed = false;
      for (;;) {
        const start = text.indexOf(PREFIX, cursor);
        if (start < 0) break;
        let end = start + PREFIX.length;
        while (end < text.length && !/\s/.test(text[end])) end++;
        if (end === start + PREFIX.length) { cursor = end; continue; }
        if (start > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, start)));
        frag.appendChild(build(text.slice(start + PREFIX.length, end), "inline"));
        cursor = end;
        changed = true;
      }
      if (changed) {
        if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
        node.replaceWith(frag);
      }
    });
  }

  function scanAll() {
    scanFenced(document.body);
    scanInlineCode(document.body);
    scanText(document.body);
  }

  let scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      try { scanAll(); } catch (e) { console.warn("[smiles-renderer] scan failed", e); }
    });
  }

  let themeTimer = null;
  function redrawAll() {
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => {
      items.forEach((entry) => {
        if (!entry.box.isConnected) { items.delete(entry); return; }
        draw(entry);
      });
    }, 120);
  }

  function start() {
    scanAll();
    new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
    const themeObserver = new MutationObserver(redrawAll);
    [document.documentElement, document.body].forEach((el) =>
      themeObserver.observe(el, { attributes: true, attributeFilter: ["class", "data-theme", "data-md-color-scheme", "style"] })
    );
    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(redrawAll);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
