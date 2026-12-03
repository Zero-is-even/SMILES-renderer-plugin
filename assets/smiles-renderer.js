(() => {
  "use strict";

  const PREFIX = "$smiles=";
  const LIBRARY_URL =
    "https://unpkg.com/smiles-drawer@2.1.7/dist/smiles-drawer.min.js";

  const SCRIPT_ID = "smiles-renderer-library";

  let libraryPromise;
  let nextId = 0;

  function loadLibrary() {
    if (window.SmilesDrawer?.SvgDrawer) {
      return Promise.resolve(window.SmilesDrawer);
    }

    if (libraryPromise) return libraryPromise;

    libraryPromise = new Promise((resolve, reject) => {
      let script = document.getElementById(SCRIPT_ID);

      const onLoad = () => {
        if (window.SmilesDrawer?.SvgDrawer) {
          resolve(window.SmilesDrawer);
        } else {
          reject(new Error("SvgDrawer is unavailable."));
        }
      };

      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = LIBRARY_URL;
        script.async = true;

        script.addEventListener("load", onLoad, { once: true });

        script.addEventListener("error", () => {
          reject(new Error("Could not load SmilesDrawer."));
        }, { once: true });

        document.head.appendChild(script);
      } else {
        script.addEventListener("load", onLoad, { once: true });
      }
    });

    return libraryPromise;
  }

  function getTheme() {
    const theme = [
      document.documentElement.getAttribute("data-theme"),
      document.documentElement.getAttribute("data-md-color-scheme"),
      document.documentElement.className
    ].join(" ").toLowerCase();

    return theme.includes("dark") ? "dark" : "light";
  }

  function createSVG(smiles, width, height) {
    const svg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );

    svg.id = "smiles-svg-" + (++nextId);
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Chemical structure: " + smiles);

    return svg;
  }

  function showError(container, message, error) {
    console.error("[SMILES Renderer]", message, error || "");

    const element = document.createElement("span");
    element.className = "smiles-renderer-error";
    element.textContent = message;

    container.appendChild(element);
  }

  function addSource(container, smiles) {
    const details = document.createElement("details");
    details.className = "smiles-renderer-source";

    const summary = document.createElement("summary");
    summary.textContent = "SMILES";

    const code = document.createElement("code");
    code.textContent = smiles;

    details.append(summary, code);
    container.appendChild(details);
  }

  async function drawStructure(smiles, svg, container) {
    try {
      const library = await loadLibrary();

      const drawer = new library.SvgDrawer({
        width: Number(svg.getAttribute("width")),
        height: Number(svg.getAttribute("height")),
        bondLength: 30,
        padding: 18
      });

      library.parse(
        smiles,

        (tree) => {
          try {
            drawer.draw(tree, svg, getTheme(), false);
          } catch (error) {
            showError(
              container,
              "The structure could not be drawn (SVG rendering error).",
              error
            );
          }
        },

        (error) => {
          showError(
            container,
            "This SMILES string could not be parsed.",
            error
          );
        }
      );

    } catch (error) {
      showError(
        container,
        "The chemical structure renderer could not be loaded.",
        error
      );
    }
  }

  function createInline(smiles) {
    const wrapper = document.createElement("span");
    wrapper.className = "smiles-renderer-inline";

    const svg = createSVG(smiles, 320, 170);

    wrapper.appendChild(svg);
    addSource(wrapper, smiles);

    drawStructure(smiles, svg, wrapper);

    return wrapper;
  }

  // Handle Markdown inline-code expressions.

  function renderInlineCode() {
    document.querySelectorAll(
      "code:not(pre code):not([data-smiles-rendered])"
    ).forEach((code) => {

      const value = (code.textContent || "").trim();

      if (!value.startsWith(PREFIX)) return;

      const smiles = value.slice(PREFIX.length).split(/\s/)[0];

      if (!smiles) return;

      code.dataset.smilesRendered = "true";

      code.parentNode.replaceChild(
        createInline(smiles),
        code
      );
    });
  }

  // Handle ordinary text expressions.

  function renderPlainText() {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue?.includes(PREFIX)) {
            return NodeFilter.FILTER_REJECT;
          }

          const parent = node.parentElement;

          if (
            !parent ||
            parent.closest(
              "code, pre, script, style, textarea, input, svg, " +
              ".smiles-renderer-inline"
            )
          ) {
            return NodeFilter.FILTER_REJECT;
          }

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const nodes = [];

    while (walker.nextNode()) {
      nodes.push(walker.currentNode);
    }

    nodes.forEach((node) => {
      const text = node.nodeValue;
      const fragment = document.createDocumentFragment();

      let cursor = 0;
      let changed = false;

      while (true) {
        const start = text.indexOf(PREFIX, cursor);

        if (start === -1) break;

        let end = start + PREFIX.length;

        while (end < text.length && !/\s/.test(text[end])) {
          end++;
        }

        if (end === start + PREFIX.length) {
          cursor = end;
          continue;
        }

        if (start > cursor) {
          fragment.appendChild(
            document.createTextNode(text.slice(cursor, start))
          );
        }

        const smiles = text.slice(
          start + PREFIX.length,
          end
        );

        fragment.appendChild(createInline(smiles));

        cursor = end;
        changed = true;
      }

      if (changed) {
        if (cursor < text.length) {
          fragment.appendChild(
            document.createTextNode(text.slice(cursor))
          );
        }

        node.parentNode.replaceChild(fragment, node);
      }
    });
  }

  // Handle fenced SMILES blocks.

  function renderFencedBlocks() {
    document.querySelectorAll(
      "pre > code.language-smiles:not([data-smiles-rendered]), " +
      "pre > code.lang-smiles:not([data-smiles-rendered])"
    ).forEach((code) => {

      code.dataset.smilesRendered = "true";

      const values = (code.textContent || "")
        .split(/\r?\n/)
        .map(value => value.trim())
        .filter(Boolean);

      if (!values.length) return;

      const list = document.createElement("div");
      list.className = "smiles-renderer-list";

      values.forEach((smiles) => {
        const figure = document.createElement("figure");
        figure.className = "smiles-renderer-molecule";

        const svg = createSVG(smiles, 640, 260);

        figure.appendChild(svg);
        addSource(figure, smiles);

        list.appendChild(figure);

        drawStructure(smiles, svg, figure);
      });

      code.parentNode.parentNode.replaceWith(list);
    });
  }

  function renderAll() {
    renderFencedBlocks();
    renderInlineCode();
    renderPlainText();
  }

  function start() {
    renderAll();

    const observer = new MutationObserver(() => {
      renderAll();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      start,
      { once: true }
    );
  } else {
    start();
  }

})();
