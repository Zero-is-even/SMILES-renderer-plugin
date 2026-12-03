(() => {
  "use strict";

  const PREFIX = "$smiles=";
  const DRAWER_URL =
    "https://unpkg.com/smiles-drawer@2.1.7/dist/smiles-drawer.min.js";
  const DRAWER_SCRIPT_ID = "smiles-renderer-drawer-library";

  let nextCanvasId = 0;
  let drawerPromise;

  function loadSmilesDrawer() {
    if (window.SmilesDrawer && window.SmilesDrawer.Drawer) {
      return Promise.resolve(window.SmilesDrawer);
    }
    if (drawerPromise) return drawerPromise;

    drawerPromise = new Promise((resolve, reject) => {
      let script = document.getElementById(DRAWER_SCRIPT_ID);
      if (!script) {
        script = document.createElement("script");
        script.id = DRAWER_SCRIPT_ID;
        script.src = DRAWER_URL;
        script.async = true;
        document.head.appendChild(script);
      }

      script.addEventListener("load", () => {
        if (window.SmilesDrawer && window.SmilesDrawer.Drawer) {
          resolve(window.SmilesDrawer);
        } else {
          reject(new Error("Smiles Drawer loaded without its API."));
        }
      }, { once: true });

      script.addEventListener("error", () => {
        reject(new Error("Could not load Smiles Drawer."));
      }, { once: true });

      // The script may have finished loading between the initial check and
      // listener registration.
      if (window.SmilesDrawer && window.SmilesDrawer.Drawer) {
        resolve(window.SmilesDrawer);
      }
    });

    return drawerPromise;
  }

  function currentTheme() {
    const root = document.documentElement;
    const body = document.body;
    const themeValue = [
      root.getAttribute("data-theme"),
      root.getAttribute("data-md-color-scheme"),
      body && body.getAttribute("data-theme"),
      body && body.getAttribute("data-md-color-scheme")
    ].filter(Boolean).join(" ").toLowerCase();

    if (
      themeValue.includes("dark") ||
      root.classList.contains("theme-dark") ||
      (body && body.classList.contains("theme-dark"))
    ) return "dark";

    return "light";
  }

  function createCanvas(width, height, smiles) {
    const canvas = document.createElement("canvas");
    canvas.id = "smiles-renderer-canvas-" + (++nextCanvasId);
    canvas.width = width;
    canvas.height = height;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Chemical structure: " + smiles);
    return canvas;
  }

  function showError(container, message) {
    const error = document.createElement("span");
    error.className = "smiles-renderer-error";
    error.textContent = message;
    container.appendChild(error);
  }

  async function drawMolecule(smiles, canvas, container) {
    try {
      const library = await loadSmilesDrawer();
      const drawer = new library.Drawer({
        width: canvas.width,
        height: canvas.height,
        bondLength: 30,
        padding: 18
      });

      library.parse(
        smiles,
        (tree) => {
          try {
            drawer.draw(tree, canvas.id, currentTheme(), false);
          } catch (error) {
            showError(container, "This structure could not be drawn.");
          }
        },
        () => showError(container, "This SMILES string could not be parsed.")
      );
    } catch (error) {
      showError(container, "The chemical structure renderer could not be loaded.");
    }
  }

  function addSourceDisclosure(container, smiles) {
    const details = document.createElement("details");
    details.className = "smiles-renderer-source";
    const summary = document.createElement("summary");
    summary.textContent = "SMILES";
    const code = document.createElement("code");
    code.textContent = smiles;
    details.append(summary, code);
    container.appendChild(details);
  }

  function renderFencedBlocks() {
    const blocks = document.querySelectorAll(
      'pre > code.language-smiles:not([data-smiles-rendered]), ' +
      'pre > code.lang-smiles:not([data-smiles-rendered])'
    );

    blocks.forEach((code) => {
      code.dataset.smilesRendered = "true";
      const pre = code.parentElement;
      if (!pre || !pre.parentNode) return;

      const smilesLines = (code.textContent || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      if (!smilesLines.length) return;

      const list = document.createElement("div");
      list.className = "smiles-renderer-list";

      smilesLines.forEach((smiles) => {
        const figure = document.createElement("figure");
        figure.className = "smiles-renderer-molecule";
        const canvas = createCanvas(640, 260, smiles);
        figure.appendChild(canvas);
        addSourceDisclosure(figure, smiles);
        list.appendChild(figure);
        drawMolecule(smiles, canvas, figure);
      });

      pre.parentNode.replaceChild(list, pre);
    });
  }

  function isExcludedTextNode(node) {
    const parent = node.parentElement;
    if (!parent) return true;

    return Boolean(parent.closest(
      "code, pre, script, style, textarea, input, select, option, " +
      "svg, canvas, .smiles-renderer-inline, .smiles-renderer-list"
    ));
  }

  function renderInlineExpressions() {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.includes(PREFIX)) {
            return NodeFilter.FILTER_REJECT;
          }
          return isExcludedTextNode(node)
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);

    textNodes.forEach((textNode) => {
      const originalText = textNode.nodeValue;
      const fragment = document.createDocumentFragment();
      let cursor = 0;
      let found = false;

      while (true) {
        const start = originalText.indexOf(PREFIX, cursor);
        if (start === -1) break;

        // Obsidian Chem's default inline format consumes the SMILES value
        // through the next whitespace character.
        const valueStart = start + PREFIX.length;
        let end = valueStart;
        while (end < originalText.length && !/\s/.test(originalText[end])) {
          end++;
        }

        if (end === valueStart) {
          cursor = valueStart;
          continue;
        }

        found = true;
        if (start > cursor) {
          fragment.appendChild(
            document.createTextNode(originalText.slice(cursor, start))
          );
        }

        const smiles = originalText.slice(valueStart, end);
        const inline = document.createElement("span");
        inline.className = "smiles-renderer-inline";
        inline.setAttribute("aria-label", "Chemical structure: " + smiles);

        const canvas = createCanvas(320, 170, smiles);
        inline.appendChild(canvas);
        addSourceDisclosure(inline, smiles);
        fragment.appendChild(inline);
        drawMolecule(smiles, canvas, inline);

        cursor = end;
      }

      if (found) {
        if (cursor < originalText.length) {
          fragment.appendChild(
            document.createTextNode(originalText.slice(cursor))
          );
        }
        textNode.parentNode.replaceChild(fragment, textNode);
      }
    });
  }

  function renderAll() {
    renderFencedBlocks();
    renderInlineExpressions();
  }

  function start() {
    renderAll();

    // Digital Garden can replace content during client-side navigation.
    // The observer only processes unrendered text and SMILES code blocks.
    const observer = new MutationObserver(() => renderAll());
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
