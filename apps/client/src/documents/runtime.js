import { getDocument, TextLayer } from "pdfjs-dist/legacy/build/pdf.mjs";
import * as worker from "pdfjs-dist/legacy/build/pdf.worker.mjs";
import mammoth from "mammoth/mammoth.browser.js";
import DOMPurify from "dompurify";
globalThis.pdfjsWorker = worker;
function checkDocx(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let total = 0,
    count = 0;
  for (let i = 0; i + 46 < data.length; i++) {
    if (view.getUint32(i, true) !== 0x02014b50) continue;
    const packed = view.getUint32(i + 20, true),
      unpacked = view.getUint32(i + 24, true);
    total += unpacked;
    if (
      ++count > 1000 ||
      total > 50000000 ||
      unpacked / Math.max(1, packed) > 200
    )
      throw new Error("DOCX expansion limit");
    i +=
      45 +
      view.getUint16(i + 28, true) +
      view.getUint16(i + 30, true) +
      view.getUint16(i + 32, true);
  }
  if (!count) throw new Error("Invalid DOCX archive");
}

const root = document.getElementById("content");
let input,
  pdf,
  page = 1,
  pages = 1,
  zoom = 1,
  rotation = 0,
  serial = 0,
  renderTask = null,
  query = "",
  sensitive = false,
  matches = [],
  matchIndex = 0,
  cache = new Map(),
  ready = false;
const emit = (type, data = {}) => {
  const value = JSON.stringify({ type, ...data });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(value);
  else parent.postMessage(value, "*");
};
const status = () =>
  emit("state", {
    page,
    pages,
    zoom,
    rotation,
    matches: matches.length,
    matchIndex: matches.length ? matchIndex + 1 : 0,
    searchable: !["jpg", "png"].includes(input.format),
  });
const bytes = () => Uint8Array.from(atob(input.bytes), (c) => c.charCodeAt(0));
function markMatches() {
  root
    .querySelectorAll("mark")
    .forEach((m) => m.replaceWith(document.createTextNode(m.textContent)));
  if (!query) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.textContent,
      source = sensitive ? text : text.toLocaleLowerCase(),
      needle = sensitive ? query : query.toLocaleLowerCase();
    let index = 0,
      found = source.indexOf(needle);
    if (found < 0) continue;
    const frag = document.createDocumentFragment();
    while (found >= 0) {
      frag.append(text.slice(index, found));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(found, found + query.length);
      frag.append(mark);
      index = found + query.length;
      found = source.indexOf(needle, index);
    }
    frag.append(text.slice(index));
    node.replaceWith(frag);
  }
}
async function draw() {
  const id = ++serial;
  ready = false;
  if (renderTask) {
    renderTask.cancel();
    try {
      await renderTask.promise;
    } catch {}
  }
  root.replaceChildren();
  if (pdf) {
    const p = await pdf.getPage(page);
    if (id !== serial) return;
    const viewport = p.getViewport({ scale: zoom, rotation });
    const wrap = document.createElement("div");
    wrap.style.cssText = `position:relative;width:${viewport.width}px;height:${viewport.height}px;margin:auto;background:white;`;
    const canvas = document.createElement("canvas");
    if (Math.max(viewport.width,viewport.height)>30000) throw new Error("Page exceeds rendering limits");
    const pixelRatio=Math.min(devicePixelRatio,Math.sqrt(16000000/(viewport.width*viewport.height)),10000/Math.max(viewport.width,viewport.height));
    canvas.width = Math.floor(viewport.width * pixelRatio);
    canvas.height = Math.floor(viewport.height * pixelRatio);
    canvas.style.width = viewport.width + "px";
    canvas.style.height = viewport.height + "px";
    wrap.append(canvas);
    root.append(wrap);
    renderTask = p.render({
      canvasContext: canvas.getContext("2d"),
      canvas,
      viewport,
      transform:
        pixelRatio === 1
          ? null
          : [pixelRatio, 0, 0, pixelRatio, 0, 0],
    });
    try {
      await renderTask.promise;
    } catch (error) {
      if (id !== serial) return;
      throw error;
    }
    if (id !== serial) return;
    const text = await p.getTextContent();
    cache.set(page, text.items.map((item) => item.str || "").join(" "));
    const layer = document.createElement("div");
    layer.className = "textLayer";
    layer.style.setProperty("--scale-factor", String(zoom));
    layer.style.setProperty("--total-scale-factor", String(zoom));
    wrap.append(layer);
    await new TextLayer({
      textContentSource: text,
      container: layer,
      viewport,
    }).render();
  } else if (input.format === "txt") {
    const pre = document.createElement("div");
    pre.className = "prose";
    pre.style.whiteSpace = "pre-wrap";
    pre.textContent = new TextDecoder("utf-8", { fatal: true }).decode(bytes());
    root.append(pre);
    pre.style.zoom = String(zoom);
  } else if (input.format === "docx") {
    checkDocx(bytes());
    const result = await mammoth.convertToHtml({ arrayBuffer: bytes().buffer });
    if (id !== serial) return;
    const prose = document.createElement("div");
    prose.className = "prose";
    prose.innerHTML = DOMPurify.sanitize(result.value, {
      FORBID_TAGS: [
        "style",
        "iframe",
        "form",
        "input",
        "video",
        "audio",
        "svg",
        "math",
      ],
      FORBID_ATTR: ["style"],
      ALLOW_DATA_ATTR: false,
    });
    prose.querySelectorAll("[src]").forEach((el) => {
      if (!el.getAttribute("src").startsWith("data:image/"))
        el.removeAttribute("src");
    });
    prose.style.zoom = String(zoom);
    root.append(prose);
  } else {
    const img = document.createElement("img");
    img.alt = "Imported document image";
    img.src = `data:image/${input.format === "jpg" ? "jpeg" : "png"};base64,${input.bytes}`;
    img.style.cssText = `display:block;margin:auto;max-width:none;width:${Math.max(40, zoom * 100)}%;transform:rotate(${rotation}deg);transform-origin:center;`;
    root.append(img);
  }
  if (id !== serial) return;
  markMatches();
  ready = true;
  status();
}
async function search() {
  matches = [];
  matchIndex = 0;
  if (query && pdf) {
    for (let n = 1; n <= pages; n++) {
      if (!cache.has(n)) {
        const p = await pdf.getPage(n),
          text = await p.getTextContent();
        cache.set(n, text.items.map((item) => item.str || "").join(" "));
      }
      const source = sensitive
          ? cache.get(n)
          : cache.get(n).toLocaleLowerCase(),
        needle = sensitive ? query : query.toLocaleLowerCase();
      let offset = 0,
        index;
      while ((index = source.indexOf(needle, offset)) >= 0) {
        matches.push({ page: n, index });
        offset = index + needle.length;
      }
    }
  } else if (query && !["jpg", "png"].includes(input.format)) {
    const source = sensitive
        ? root.textContent
        : root.textContent.toLocaleLowerCase(),
      needle = sensitive ? query : query.toLocaleLowerCase();
    let offset = 0,
      index;
    while ((index = source.indexOf(needle, offset)) >= 0) {
      matches.push({ page: 1, index });
      offset = index + needle.length;
    }
  }
  if (matches.length) {
    page = matches[0].page;
    await draw();
    root.querySelector("mark")?.scrollIntoView({ block: "center" });
  } else {
    markMatches();
    status();
  }
}
async function command(data) {
  try {
    if (data.type === "load") {
      input = data;
      page = data.progress.page;
      zoom = data.progress.zoom;
      rotation = data.progress.rotation;
      if (data.format === "pdf") {
        pdf = await getDocument({
          data: bytes(),
          isEvalSupported: false,
          useSystemFonts: true,
          useWorkerFetch: false,
        }).promise;
        pages = pdf.numPages;
        page = Math.max(1, Math.min(page, pages));
      }
      await draw();
      setTimeout(
        () =>
          scrollTo(
            0,
            data.progress.scroll *
              Math.max(0, document.documentElement.scrollHeight - innerHeight),
          ),
        100,
      );
      return;
    }
    if (!input) return;
    if (data.type === "page") {
      page = Math.max(1, Math.min(pages, data.page));
      await draw();
      scrollTo(0, 0);
    }
    if (data.type === "zoom") {
      zoom = Math.max(0.25, Math.min(4, data.zoom));
      await draw();
    }
    if (data.type === "rotate") {
      rotation = (rotation + 90) % 360;
      await draw();
    }
    if (data.type === "fit") {
      if (pdf) {
        const p = await pdf.getPage(page),
          v = p.getViewport({ scale: 1, rotation });
        zoom = Math.min(
          (innerWidth - 24) / v.width,
          data.mode === "page" ? (innerHeight - 24) / v.height : 4,
        );
      } else zoom = 1;
      await draw();
    }
    if (data.type === "search") {
      query = data.query.slice(0, 200);
      sensitive = data.sensitive;
      await search();
    }
    if (data.type === "match" && matches.length) {
      matchIndex = (matchIndex + data.delta + matches.length) % matches.length;
      page = matches[matchIndex].page;
      await draw();
      const localIndex = matches
        .slice(0, matchIndex)
        .filter((m) => m.page === page).length;
      root
        .querySelectorAll("mark")
        [localIndex]?.scrollIntoView({ block: "center" });
      status();
    }
  } catch (error) {
    ready = false;
    emit("error", {
      message:
        input?.format === "pdf"
          ? "This PDF cannot be opened. It may be password-protected or damaged."
          : "This file cannot be rendered. Choose a valid document in a supported format.",
    });
  }
}
window.mypadCommand = command;
window.addEventListener("message", (event) => {
  try {
    command(
      typeof event.data === "string" ? JSON.parse(event.data) : event.data,
    );
  } catch {}
});
document.addEventListener("click", (event) => {
  if (event.target.closest("a")) event.preventDefault();
});
let timer;
addEventListener("scroll", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (ready)
      emit("progress", {
        page,
        zoom,
        rotation,
        scroll:
          scrollY /
          Math.max(1, document.documentElement.scrollHeight - innerHeight),
      });
  }, 150);
});
emit("ready");
