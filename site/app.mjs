import {
  measureEntry,
  adjustEntry,
  prepareGlyphs,
} from "./field-fit.mjs?v=45e";
import { templateFiles } from "./template-files.mjs?v=45e";
import {
  duplicateAnnotation,
  reviewSummary,
} from "./document-tools.mjs?v=20261015";
import { updateTextFieldAppearance } from "./text-appearance.mjs";
import { updateOptionListAppearance } from "./choice-appearance.mjs";
import * as pdfjs from "./assets/pdf.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "./assets/pdf.worker.mjs",
  import.meta.url,
).href;
const $ = (id) => document.getElementById(id);
const LIB = () => window.PDFLib;
let original = null,
  viewer = null,
  loadingTask = null,
  pageIndex = 1,
  viewport = null,
  baseViewport = null;
let marks = [],
  values = {},
  initialValues = {},
  history = [],
  future = [],
  selected = null,
  tool = "select",
  pending = null;
let signature = null,
  signatureMode = "draw",
  drawn = false,
  drawActive = false,
  busy = false,
  revision = 0,
  downloaded = -1;
let renderToken = 0,
  renderTask = null,
  activePage = null,
  fieldAnnotations = [],
  currentName = "",
  downloadURL = null,
  fontBytes = null;
let fieldPages = {},
  duplicateSource = null,
  thumbnailToken = 0,
  thumbnailTask = null,
  thumbnailStarted = false;
const notice = (message, error = false) => {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
};
const snapshot = () => structuredClone({ marks, values });
function remember() {
  history.push(snapshot());
  if (history.length > 60) history.shift();
  future = [];
}
function dirty() {
  $("download-ready").hidden = true;
  revision++;
  $("save-state").textContent = "Changes in this tab · download to save a copy";
  updateControls();
}
function updateControls() {
  $("undo").disabled = busy || !history.length;
  $("redo").disabled = busy || !future.length;
  $("delete").disabled = busy || !selected;
  $("duplicate").disabled = busy || !selected;
  $("prev").disabled = busy || pageIndex <= 1;
  $("next").disabled = busy || !viewer || pageIndex >= viewer.numPages;
  const m = marks.find((m) => m.id === selected);
  $("selection-controls").hidden = !m || m.kind !== "signature";
  if (m?.kind === "signature") $("item-width").value = m.w;
  $("duplicate-controls").hidden = !m;
  if (m && duplicateSource !== m.id) {
    $("duplicate-page").value = m.page;
    duplicateSource = m.id;
  }
}
function lock(on) {
  if (on) $("download-ready").hidden = true;
  busy = on;
  document.querySelector(".dfcontrols").inert = on;
  document.querySelector(".editor-layout").inert = on;
  for (const id of [
    "download",
    "clear",
    "demo",
    "file",
    "zoom",
    "page-number",
    "place-center",
  ])
    $(id).disabled = on;
  document.querySelectorAll(".tool").forEach((el) => (el.disabled = on));
  updateControls();
}
function setTool(name) {
  tool = name;
  document.querySelectorAll(".tool").forEach((b) => {
    b.classList.toggle("active", b.dataset.tool === name);
    b.setAttribute("aria-pressed", String(b.dataset.tool === name));
  });
  $("page").classList.toggle("placing", name !== "select");
  const hints = {
    select:
      "Fill highlighted fields. Select a mark to move it; double-click text to edit. Arrow keys nudge a selected mark.",
    text: "Click anywhere on the PDF to add text, or use Add at center.",
    signature:
      "Click where the signature belongs. Draw or type, then move and resize it.",
    check: "Click a checkbox or any blank area to add a checkmark.",
    date: "Click where you want today’s date.",
  };
  $("tool-hint").textContent = hints[name];
}
function clampMark(m) {
  if (!baseViewport) return;
  m.w = Math.min(m.w, baseViewport.width);
  m.h = Math.min(m.h, baseViewport.height);
  m.x = Math.max(0, Math.min(m.x, baseViewport.width - m.w));
  m.y = Math.max(0, Math.min(m.y, baseViewport.height - m.h));
}
function textImage(text, size, color, script = false) {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const family = script
    ? 'italic 52px "Segoe Script", "Brush Script MT", cursive'
    : `${size}px Noto, Arial, sans-serif`;
  ctx.font = family;
  const lines = text.split("\n");
  const lineHeight = script ? 78 : size * 1.35;
  const width =
    Math.max(12, ...lines.map((line) => ctx.measureText(line).width)) + 8;
  const height = lines.length * lineHeight + 6;
  if (width > 8000 || height > 8000)
    throw Error(
      "This text is too large for one block. Split it into smaller text blocks.",
    );
  canvas.width = Math.ceil(width * 3);
  canvas.height = Math.ceil(height * 3);
  ctx.scale(3, 3);
  ctx.font = family;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  lines.forEach((line, i) => ctx.fillText(line, 4, 3 + i * lineHeight));
  return { src: canvas.toDataURL("image/png"), w: width, h: height };
}
function newMark(kind, data, point) {
  remember();
  const m = {
    id: crypto.randomUUID(),
    page: pageIndex,
    kind,
    x: point.x,
    y: point.y,
    ...data,
  };
  clampMark(m);
  marks.push(m);
  selected = m.id;
  dirty();
  paintMarks();
  setTool("select");
  notice(
    "Added. Drag to reposition; use Remove selected or Undo to change it.",
  );
}
async function openFile(file) {
  if (!file || busy) return;
  if (original) {
    notice("Clear the current document before opening another.", true);
    return;
  }
  if (!/\.pdf$/i.test(file.name)) {
    notice(
      "Only PDF files open here. Export a PDF from the original app first. For a .dfwork file, use Open a recovery file.",
      true,
    );
    $("file").value = "";
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    notice(
      "This PDF is larger than 25 MB. Choose a smaller copy or split it into sections of up to 25 MB and 100 pages.",
      true,
    );
    $("file").value = "";
    return;
  }
  lock(true);
  notice("Opening your PDF on this device…");
  let bytes, temp;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes("%PDF-"))
      throw Error(
        "This file does not look like a PDF. Download a fresh copy or export it from the original app.",
      );
    const pdf = await LIB().PDFDocument.load(bytes, { updateMetadata: false });
    if (pdf.isEncrypted)
      throw Error(
        "Password-protected PDFs are not supported. Use an unencrypted copy.",
      );
    if (pdf.getPageCount() > 100)
      throw Error(
        "This PDF has more than 100 pages. Please split it into a smaller document.",
      );
    if (
      pdf.catalog
        .lookupMaybe(LIB().PDFName.of("AcroForm"), LIB().PDFDict)
        ?.has(LIB().PDFName.of("XFA"))
    )
      throw Error(
        "This is an XFA form, which is not supported. Export a standard PDF first.",
      );
    for (const field of pdf.getForm().getFields()) {
      if (
        field instanceof LIB().PDFSignature &&
        field.acroField.dict.get(LIB().PDFName.of("V"))
      )
        throw Error(
          "This PDF already has a certificate signature. Editing could invalidate it. Use an unsigned original.",
        );
    }
    loadingTask = pdfjs.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
      enableXfa: false,
      cMapUrl: new URL("./assets/cmaps/", import.meta.url).href,
      cMapPacked: true,
      standardFontDataUrl: new URL("./assets/standard_fonts/", import.meta.url)
        .href,
      wasmUrl: new URL("./assets/wasm/", import.meta.url).href,
    });
    loadingTask.onPassword = () => {
      loadingTask.destroy();
    };
    temp = await loadingTask.promise;
    const fields = await temp.getFieldObjects();
    initialValues = {};
    fieldPages = {};
    if (fields)
      for (const [name, widgets] of fields instanceof Map
        ? fields.entries()
        : Object.entries(fields)) {
        const a = widgets[0];
        initialValues[name] = a.value ?? "";
        fieldPages[name] = [
          ...new Set(
            widgets
              .map((w) => w.page + 1)
              .filter(
                (n) => Number.isInteger(n) && n > 0 && n <= temp.numPages,
              ),
          ),
        ];
      }
    original = bytes;
    viewer = temp;
    values = structuredClone(initialValues);
    currentName = file.name;
    marks = [];
    history = [];
    future = [];
    selected = null;
    revision = 0;
    downloaded = -1;
    pageIndex = 1;
    $("filename").textContent = file.name;
    $("save-state").textContent = "Ready to edit · kept in this tab only";
    $("empty").hidden = true;
    $("editor").hidden = false;
    document.body.classList.add("has-document");
    $("page-count").textContent = viewer.numPages;
    $("page-number").max = viewer.numPages;
    $("duplicate-page").max = viewer.numPages;
    resetThumbnails();
    setTool("select");
    if ((await renderPage()) === false)
      throw Error(
        "This PDF could not be rendered safely. Try a different copy.",
      );
    notice(
      "PDF opened. Fill highlighted fields or place text and signatures anywhere.",
    );
    window.scrollTo({ top: 0, behavior: "instant" });
    document.dispatchEvent(new Event("forge-pdf-opened"));
  } catch (error) {
    if (temp) await temp.loadingTask.destroy();
    if (bytes) bytes.fill(0);
    original = null;
    viewer = null;
    $("empty").hidden = false;
    $("editor").hidden = true;
    document.body.classList.remove("has-document");
    const message = /encrypt|password/i.test(error.message)
      ? "Password-protected PDFs are not supported. Use an unencrypted copy."
      : error.message;
    notice(
      message?.startsWith("This ") || message?.startsWith("Password")
        ? message
        : "We couldn’t open this PDF. It may be damaged or use an unsupported format. Try another copy.",
      true,
    );
  } finally {
    if (!viewer && loadingTask) await loadingTask.destroy();
    loadingTask = null;
    $("file").value = "";
    lock(false);
  }
}
async function renderPage(keepFields = false) {
  if (!viewer) return;
  const token = ++renderToken;
  if (renderTask) {
    renderTask.cancel();
    try {
      await renderTask.promise;
    } catch {}
    renderTask = null;
  }
  try {
    activePage = await viewer.getPage(pageIndex);
    if (token !== renderToken) return;
    baseViewport = activePage.getViewport({ scale: 1 });
    const room = Math.max(
      210,
      $("page-scroll").clientWidth - (innerWidth <= 680 ? 18 : 56),
    );
    let scale =
      $("zoom").value === "fit"
        ? Math.min(1.35, room / baseViewport.width)
        : Number($("zoom").value);
    viewport = activePage.getViewport({ scale });
    const canvas = $("pdf-canvas");
    const pixelScale = Math.min(
      devicePixelRatio || 1,
      2,
      Math.sqrt(14000000 / (viewport.width * viewport.height)),
    );
    canvas.width = Math.ceil(viewport.width * pixelScale);
    canvas.height = Math.ceil(viewport.height * pixelScale);
    $("page").style.width = `${viewport.width}px`;
    $("page").style.height = `${viewport.height}px`;
    if (keepFields) {
      for (const el of $("fields").children) el.positionOnPage?.();
    } else $("fields").replaceChildren();
    $("marks").replaceChildren();
    renderTask = activePage.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      transform: [pixelScale, 0, 0, pixelScale, 0, 0],
      annotationMode: pdfjs.AnnotationMode.ENABLE_FORMS,
    });
    await renderTask.promise;
    if (token !== renderToken) return;
    renderTask = null;
    if (!keepFields) {
      fieldAnnotations = await activePage.getAnnotations();
      if (token !== renderToken) return;
      paintFields();
    }
    paintMarks();
    $("page-number").value = pageIndex;
    updateThumbnailSelection();
    $("page-note").textContent =
      `Page ${pageIndex} of ${viewer.numPages} · ${fieldAnnotations.filter((a) => a.subtype === "Widget").length} form fields`;
    $("prev").disabled = pageIndex === 1;
    $("next").disabled = pageIndex === viewer.numPages;
    updateControls();
  } catch (e) {
    if (e.name !== "RenderingCancelledException")
      notice("This page could not be rendered. Try another PDF or page.", true);
    return false;
  }
}
function paintFields() {
  $("fields").replaceChildren();
  for (const a of fieldAnnotations) {
    if (a.subtype !== "Widget" || a.readOnly || !a.fieldName) continue;
    let el;
    const val = values[a.fieldName] ?? a.fieldValue ?? "";
    if (a.fieldType === "Tx") {
      el = document.createElement(a.multiLine ? "textarea" : "input");
      el.value = val;
      el.maxLength = a.maxLen || 10000;
      if (a.password) el.type = "password";
    } else if (a.fieldType === "Btn" && (a.checkBox || a.radioButton)) {
      el = document.createElement("input");
      el.type = a.radioButton ? "radio" : "checkbox";
      el.name = a.fieldName;
      el.checked = a.radioButton
        ? val === a.buttonValue
        : val !== false && val !== "" && val !== "Off" && val !== null;
    } else if (a.fieldType === "Ch") {
      el = document.createElement("select");
      el.multiple = !!a.multiSelect;
      for (const opt of a.options || []) {
        const o = document.createElement("option");
        o.value = opt.exportValue;
        o.textContent = opt.displayValue;
        el.append(o);
      }
      for (const o of el.options)
        o.selected = Array.isArray(val)
          ? val.includes(o.value)
          : val === o.value;
    } else continue;
    el.positionOnPage = () => {
      const rect = [
          ...viewport.convertToViewportPoint(a.rect[0], a.rect[1]),
          ...viewport.convertToViewportPoint(a.rect[2], a.rect[3]),
        ],
        left = Math.min(rect[0], rect[2]),
        top = Math.min(rect[1], rect[3]);
      Object.assign(el.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${Math.abs(rect[2] - rect[0])}px`,
        height: `${Math.abs(rect[3] - rect[1])}px`,
        fontSize: `${Math.max(5, (a.defaultAppearanceData?.fontSize || 12) * viewport.scale)}px`,
      });
    };
    el.positionOnPage();
    el.setAttribute(
      "aria-label",
      (a.alternativeText || a.fieldName.replaceAll("_", " ")) +
        (a.radioButton && a.buttonValue ? " · " + a.buttonValue : ""),
    );
    el.setAttribute(
      "aria-description",
      "Page " + pageIndex + " of " + viewer.numPages,
    );
    el.autocomplete = "off";
    el.spellcheck = false;
    el.dataset.field = a.fieldName;
    let editing = false;
    el.addEventListener("focus", () => (editing = false));
    el.addEventListener("input", () => {
      if (!editing) {
        remember();
        editing = true;
      }
      if (a.radioButton) values[a.fieldName] = a.buttonValue;
      else if (a.checkBox)
        values[a.fieldName] = el.checked ? a.exportValue || "Yes" : "Off";
      else if (el.multiple)
        values[a.fieldName] = Array.from(el.selectedOptions, (o) => o.value);
      else values[a.fieldName] = el.value;
      dirty();
      for (const other of $("fields").querySelectorAll("[data-field]")) {
        if (
          other !== el &&
          other.dataset.field === a.fieldName &&
          a.fieldType === "Tx"
        )
          other.value = el.value;
      }
    });
    $("fields").append(el);
  }
}
function paintMarks() {
  $("marks").replaceChildren();
  const s = viewport?.scale || 1;
  for (const m of marks.filter((m) => m.page === pageIndex)) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "mark" + (m.id === selected ? " selected" : "");
    el.setAttribute(
      "aria-label",
      `${m.kind === "signature" ? "Signature" : m.text || "Mark"}; drag to move, Enter to edit, Delete to remove`,
    );
    el.dataset.id = m.id;
    const img = document.createElement("img");
    img.src = m.src;
    img.alt = "";
    el.append(img);
    Object.assign(el.style, {
      left: `${m.x * s}px`,
      top: `${m.y * s}px`,
      width: `${m.w * s}px`,
      height: `${m.h * s}px`,
    });
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      selected = m.id;
      updateControls();
      document
        .querySelectorAll(".mark")
        .forEach((x) =>
          x.classList.toggle("selected", x.dataset.id === selected),
        );
    });
    el.addEventListener("dblclick", () => editMark(m));
    el.addEventListener("keydown", (e) => {
      if (
        [
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Delete",
          "Backspace",
          "Enter",
        ].includes(e.key)
      ) {
        e.preventDefault();
        selected = m.id;
        if (e.key === "Enter") return editMark(m);
        if (e.key === "Delete" || e.key === "Backspace")
          return removeSelected();
        remember();
        const n = e.shiftKey ? 10 : 1;
        m.x += e.key === "ArrowLeft" ? -n : e.key === "ArrowRight" ? n : 0;
        m.y += e.key === "ArrowUp" ? -n : e.key === "ArrowDown" ? n : 0;
        clampMark(m);
        dirty();
        paintMarks();
        $("marks").querySelector(`[data-id="${m.id}"]`)?.focus();
      }
    });
    let start = null,
      moved = false;
    el.addEventListener("pointerdown", (e) => {
      if (busy) return;
      e.stopPropagation();
      selected = m.id;
      updateControls();
      start = { cx: e.clientX, cy: e.clientY, x: m.x, y: m.y };
      moved = false;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = (e.clientX - start.cx) / s,
        dy = (e.clientY - start.cy) / s;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 2) {
        remember();
        moved = true;
      }
      if (moved) {
        m.x = start.x + dx;
        m.y = start.y + dy;
        clampMark(m);
        el.style.left = `${m.x * s}px`;
        el.style.top = `${m.y * s}px`;
      }
    });
    const end = () => {
      if (start && moved) {
        dirty();
        paintMarks();
      }
      start = null;
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    $("marks").append(el);
  }
  updateControls();
}
function editMark(m) {
  if (m.kind === "art") {
    notice("Drag to move this mark or use Remove selected to replace it.");
    return;
  }
  if (m.kind === "signature") {
    selected = m.id;
    pending = { editSignature: m.id, x: m.x, y: m.y };
    $("signature-error").textContent = "";
    $("signature-dialog").showModal();
    updateControls();
    return;
  }
  pending = { edit: m.id, x: m.x, y: m.y };
  $("text-value").value = m.text;
  $("text-title").textContent = "Edit text";
  $("text-dialog").showModal();
  $("text-value").focus();
}
function place(point) {
  if (!viewer || busy || !baseViewport) return;
  if (tool === "select") {
    selected = null;
    paintMarks();
    return;
  }
  pending = point;
  if (tool === "text") {
    $("text-value").value = "";
    $("text-title").textContent = "Add text";
    $("text-dialog").showModal();
    $("text-value").focus();
  } else if (tool === "signature") {
    if (signature) newMark("signature", { ...signature }, point);
    else {
      $("signature-error").textContent = "";
      $("signature-dialog").showModal();
    }
  } else {
    const text =
      tool === "check"
        ? "✓"
        : new Date().toLocaleDateString(undefined, {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          });
    const size = Number($("size").value),
      color = $("ink").value;
    newMark(
      "text",
      { ...textImage(text, size, color), text, size, color },
      point,
    );
  }
}
$("page").addEventListener("click", (e) => {
  if (e.target.closest("input,textarea,select,.mark")) return;
  const r = $("page").getBoundingClientRect();
  place({
    x: (e.clientX - r.left) / viewport.scale,
    y: (e.clientY - r.top) / viewport.scale,
  });
});
$("place-center").onclick = () => {
  if (tool === "select") setTool("text");
  place({ x: baseViewport.width * 0.35, y: baseViewport.height * 0.4 });
};
document.querySelectorAll("[data-tool]").forEach(
  (b) =>
    (b.onclick = () => {
      setTool(b.dataset.tool);
      if (b.dataset.tool === "signature" && signature)
        notice(
          "Click to place your signature again, or clear the session to discard it.",
        );
    }),
);
$("text-form").onsubmit = (e) => {
  e.preventDefault();
  try {
    const text = $("text-value").value.trim();
    if (!text) return;
    const size = Number($("size").value),
      color = $("ink").value;
    const data = { ...textImage(text, size, color), text, size, color };
    if (pending.edit) {
      remember();
      const m = marks.find((m) => m.id === pending.edit);
      Object.assign(m, data);
      clampMark(m);
      dirty();
      paintMarks();
    } else newMark("text", data, pending);
    $("text-dialog").close();
    $("text-value").value = "";
    pending = null;
  } catch (err) {
    notice(err.message, true);
  }
};
function removeSelected() {
  if (!selected) return;
  remember();
  marks = marks.filter((m) => m.id !== selected);
  selected = null;
  dirty();
  paintMarks();
}
$("edit-signature").onclick = () => {
  const m = marks.find((m) => m.id === selected);
  if (m) editMark(m);
};
$("delete").onclick = removeSelected;
$("undo").onclick = () => {
  if (!history.length) return;
  future.push(snapshot());
  ({ marks, values } = history.pop());
  selected = null;
  dirty();
  paintFields();
  paintMarks();
};
$("redo").onclick = () => {
  if (!future.length) return;
  history.push(snapshot());
  ({ marks, values } = future.pop());
  selected = null;
  dirty();
  paintFields();
  paintMarks();
};
$("item-width").addEventListener("change", () => {
  const m = marks.find((m) => m.id === selected);
  if (!m) return;
  remember();
  const ratio = m.h / m.w;
  m.w = Number($("item-width").value);
  m.h = m.w * ratio;
  clampMark(m);
  dirty();
  paintMarks();
});
for (const id of ["size", "ink"])
  $(id).addEventListener("change", () => {
    const m = marks.find((m) => m.id === selected);
    if (!m || m.kind !== "text") return;
    remember();
    m.size = Number($("size").value);
    m.color = $("ink").value;
    Object.assign(m, textImage(m.text, m.size, m.color));
    clampMark(m);
    dirty();
    paintMarks();
  });
async function goPage(n) {
  if (!viewer || busy) return;
  n = Math.max(1, Math.min(viewer.numPages, Math.round(n) || 1));
  pageIndex = n;
  selected = null;
  lock(true);
  await renderPage();
  lock(false);
  $("page-scroll").scrollTop = 0;
}
$("prev").onclick = () => goPage(pageIndex - 1);
$("next").onclick = () => goPage(pageIndex + 1);
$("page-number").onchange = () => goPage(Number($("page-number").value));
$("zoom").onchange = () => renderPage();
let resizeTimer;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (
      viewer &&
      !busy &&
      !$("extras").open &&
      $("zoom").value === "fit" &&
      !$("fields").contains(document.activeElement)
    )
      renderPage();
  }, 180);
});
$("file").onchange = (e) => openFile(e.target.files[0]);
for (const type of ["dragenter", "dragover"])
  $("empty").addEventListener(type, (e) => {
    e.preventDefault();
    $("empty").classList.add("dragover");
  });
$("empty").addEventListener("dragleave", () =>
  $("empty").classList.remove("dragover"),
);
$("empty").addEventListener("drop", (e) => {
  e.preventDefault();
  $("empty").classList.remove("dragover");
  if (e.dataTransfer.files.length !== 1) {
    notice("Choose one PDF at a time.", true);
    return;
  }
  openFile(e.dataTransfer.files[0]);
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => e.preventDefault());
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => $(b.dataset.close).close()));
const pad = $("signature-pad"),
  pc = pad.getContext("2d");
function resetPad() {
  pc.clearRect(0, 0, pad.width, pad.height);
  drawn = false;
  drawActive = false;
}
function padPoint(e) {
  const r = pad.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * pad.width) / r.width,
    ((e.clientY - r.top) * pad.height) / r.height,
  ];
}
pad.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  drawActive = true;
  drawn = true;
  pad.setPointerCapture(e.pointerId);
  const [x, y] = padPoint(e);
  pc.strokeStyle = $("ink").value;
  pc.fillStyle = $("ink").value;
  pc.lineWidth = 5;
  pc.lineCap = "round";
  pc.lineJoin = "round";
  pc.beginPath();
  pc.arc(x, y, 2.5, 0, Math.PI * 2);
  pc.fill();
  pc.beginPath();
  pc.moveTo(x, y);
});
pad.addEventListener("pointermove", (e) => {
  if (!drawActive) return;
  const [x, y] = padPoint(e);
  pc.lineTo(x, y);
  pc.stroke();
});
for (const event of ["pointerup", "pointercancel"])
  pad.addEventListener(event, () => (drawActive = false));
$("reset-signature").onclick = resetPad;
function signatureTab(mode) {
  signatureMode = mode;
  $("draw-panel").hidden = mode !== "draw";
  $("type-panel").hidden = mode !== "type";
  for (const m of ["draw", "type"]) {
    $(`${m}-tab`).classList.toggle("active", mode === m);
    $(`${m}-tab`).setAttribute("aria-pressed", String(mode === m));
  }
  if (mode === "type") $("typed-signature").focus();
}
$("draw-tab").onclick = () => signatureTab("draw");
$("type-tab").onclick = () => signatureTab("type");
$("typed-signature").oninput = () => {
  $("typed-preview").textContent =
    $("typed-signature").value || "Your signature";
};
function cropSignature() {
  const pixels = pc.getImageData(0, 0, pad.width, pad.height);
  let x0 = pad.width,
    y0 = pad.height,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < pad.height; y++)
    for (let x = 0; x < pad.width; x++)
      if (pixels.data[(y * pad.width + x) * 4 + 3]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const c = document.createElement("canvas");
  c.width = x1 - x0 + 17;
  c.height = y1 - y0 + 17;
  c.getContext("2d").drawImage(
    pad,
    x0,
    y0,
    x1 - x0 + 1,
    y1 - y0 + 1,
    8,
    8,
    x1 - x0 + 1,
    y1 - y0 + 1,
  );
  return { src: c.toDataURL(), w: 160, h: (160 * c.height) / c.width };
}
$("use-signature").onclick = () => {
  if (signatureMode === "draw") {
    if (!drawn) {
      $("signature-error").textContent =
        "Draw your signature first, or switch to Type.";
      return;
    }
    signature = cropSignature();
  } else {
    const name = $("typed-signature").value.trim();
    if (!name) {
      $("signature-error").textContent = "Type your name first.";
      return;
    }
    const im = textImage(name, 52, $("ink").value, true);
    signature = { src: im.src, w: 180, h: (180 * im.h) / im.w };
  }
  if (pending.editSignature) {
    remember();
    const m = marks.find((m) => m.id === pending.editSignature);
    Object.assign(m, signature);
    clampMark(m);
    dirty();
    paintMarks();
  } else newMark("signature", { ...signature }, pending);
  $("signature-dialog").close();
  resetPad();
  $("typed-signature").value = "";
  $("typed-preview").textContent = "Your signature";
  pending = null;
};
async function exportPDF() {
  const draws = [];
  const pdf = await LIB().PDFDocument.load(original.slice(), {
    updateMetadata: false,
  });
  const form = pdf.getForm();
  let font = null;
  const changed = Object.keys(values).filter(
    (name) =>
      JSON.stringify(values[name]) !== JSON.stringify(initialValues[name]),
  );
  if (changed.length) {
    if (!fontBytes) {
      const response = await fetch("./assets/NotoSans-Regular.ttf");
      if (!response.ok)
        throw Error(
          "The text font could not load. Reconnect and try downloading again.",
        );
      fontBytes = new Uint8Array(await response.arrayBuffer());
    }
    pdf.registerFontkit(window.fontkit);
    font = await pdf.embedFont(fontBytes, { subset: false });
  }
  for (const name of changed) {
    const f = form.getFieldMaybe(name);
    if (!f) continue;
    const val = values[name];
    if (f instanceof LIB().PDFTextField) {
      const info = measureEntry(f, font, val, LIB());
      if (info.image) await prepareGlyphs(pdf, info, draws);
      f.setText(info.image ? "" : String(val));
      adjustEntry(f, info);
      updateTextFieldAppearance(f, font);
    } else if (f instanceof LIB().PDFCheckBox) {
      val !== false && val !== "" && val !== "Off" ? f.check() : f.uncheck();
    } else if (
      f instanceof LIB().PDFDropdown ||
      f instanceof LIB().PDFOptionList
    ) {
      if (val === "" || !val?.length) f.clear();
      else f.select(val);
    } else if (f instanceof LIB().PDFRadioGroup) {
      if (val && val !== "Off") f.select(val);
      else f.clear();
    }
  }
  for (const f of form.getFields())
    if (f instanceof LIB().PDFOptionList) {
      font ||= await pdf.embedFont(LIB().StandardFonts.Helvetica);
      updateOptionListAppearance(f, font, LIB());
    }
  for (const f of form.getFields())
    if (f instanceof LIB().PDFSignature) form.removeField(f);
  form.flatten();
  for (const draw of draws) draw();
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots();
    if (annots) {
      for (let i = annots.size() - 1; i >= 0; i--) {
        if (!pdf.context.lookup(annots.get(i))) annots.remove(i);
      }
    }
  }
  for (const m of marks) {
    const p = pdf.getPages()[m.page - 1];
    const vp = (await viewer.getPage(m.page)).getViewport({ scale: 1 });
    const [a, b, c, d] = vp.transform;
    const det = a * d - b * c;
    const axisX = d / det,
      axisY = -b / det;
    const angle = (Math.atan2(axisY, axisX) * 180) / Math.PI;
    const [x, y] = vp.convertToPdfPoint(m.x, m.y + m.h);
    const image = await pdf.embedPng(m.src);
    p.drawImage(image, {
      x,
      y,
      width: m.w / Math.hypot(a, b),
      height: m.h / Math.hypot(c, d),
      rotate: LIB().degrees(angle),
    });
  }
  return pdf.save();
}
async function prepareDownload() {
  if (!original || busy) return;
  document.activeElement?.blur();
  lock(true);
  notice("Preparing your completed PDF on this device…");
  try {
    const bytes = await exportPDF();
    if (downloadURL) URL.revokeObjectURL(downloadURL);
    downloadURL = URL.createObjectURL(
      new Blob([bytes], { type: "application/pdf" }),
    );
    const link = document.createElement("a");
    link.href = downloadURL;
    link.download = currentName.replace(/\.pdf$/i, "") + "-completed.pdf";
    $("save-copy").href = downloadURL;
    $("save-copy").download = link.download;
    $("download-ready").hidden = false;
    document.body.append(link);
    link.click();
    link.remove();
    downloaded = revision;
    document.dispatchEvent(new Event("forge-pdf-prepared"));
    $("save-state").textContent = "Download requested · check your saved file";
    notice(
      "Your PDF is ready. If the download did not start, choose Save prepared PDF. Review the saved copy before sharing.",
    );
  } catch (e) {
    notice(
      e.message?.startsWith("One form") || e.message?.startsWith("The text")
        ? e.message
        : "We couldn’t save this PDF. Your edits are still here. Try a simpler PDF if the problem continues.",
      true,
    );
  } finally {
    lock(false);
  }
}
async function inspectAnswers() {
  const changes = Object.keys(values).filter(
    (k) =>
      values[k] &&
      typeof values[k] === "string" &&
      values[k] !== initialValues[k],
  );
  if (!changes.length) return [];
  const lib = LIB(),
    pdf = await lib.PDFDocument.load(original.slice(), {
      updateMetadata: false,
    });
  if (!fontBytes) {
    const r = await fetch("./assets/NotoSans-Regular.ttf");
    if (!r.ok) throw Error("Font unavailable");
    fontBytes = new Uint8Array(await r.arrayBuffer());
  }
  pdf.registerFontkit(window.fontkit);
  const font = await pdf.embedFont(fontBytes, { subset: false }),
    form = pdf.getForm(),
    out = [];
  for (const name of changes) {
    const f = form.getFieldMaybe(name);
    if (!(f instanceof lib.PDFTextField)) continue;
    const { image, smaller, risk } = measureEntry(f, font, values[name], lib);
    if (image || smaller || risk)
      out.push({
        name,
        image,
        smaller,
        risk,
        page: fieldPages[name]?.[0],
        label:
          f.acroField.dict.lookup(lib.PDFName.of("TU"))?.decodeText?.() || name,
      });
  }
  return out;
}
async function checkedReview() {
  if (!viewer || busy) return;
  document.activeElement?.blur();
  let issues = [];
  lock(true);
  try {
    issues = await inspectAnswers();
  } catch {
    issues = [
      { label: "Couldn’t check every field. Look over your saved copy." },
    ];
  } finally {
    lock(false);
  }
  document.getElementById("text-fit")?.remove();
  if (issues.length) {
    if (issues.some((i) => i.risk))
      document.dispatchEvent(new Event("df-fit-warning"));
    const group = document.createElement("section");
    group.id = "text-fit";
    group.setAttribute("role", "alert");
    const strong = document.createElement("strong");
    strong.textContent = issues.some((i) => i.risk)
      ? "Some answers may be cut off. Shorten them before saving."
      : "Check these fields before you save.";
    group.append(strong);
    if (issues.some((i) => i.smaller))
      group.append(
        document.createElement("br"),
        "Long answers use smaller type in the saved PDF.",
      );
    if (issues.some((i) => i.image))
      group.append(
        document.createElement("br"),
        "Some characters use your device’s fonts. Those answers will be saved as images and won’t be searchable. Check that every character is visible.",
      );
    group.append(document.createElement("br"));
    for (const { label, page, name, risk, image, smaller } of issues) {
      if (!page) {
        group.append(document.createElement("br"), label);
        continue;
      }
      const btn = document.createElement("button");
      btn.className = "review-page-link";
      btn.textContent =
        "Page " +
        page +
        " · " +
        label +
        (risk
          ? " · Check length"
          : image
            ? " · Image"
            : smaller
              ? " · Smaller type"
              : "");
      btn.onclick = async () => {
        $("export-dialog").close();
        await goPage(page);
        $("fields")
          .querySelector('[data-field="' + CSS.escape(name) + '"]')
          ?.focus();
      };
      group.append(btn);
    }
    $("review-summary").after(group);
  }
  openExportReview();
}

$("download").onclick = checkedReview;
$("confirm-download").onclick = () => {
  $("export-dialog").close();
  prepareDownload();
};

function resetThumbnails() {
  thumbnailToken++;
  thumbnailTask?.cancel();
  thumbnailTask = null;
  thumbnailStarted = false;
  for (const canvas of $("page-thumbnails").querySelectorAll("canvas")) {
    canvas.width = 0;
    canvas.height = 0;
  }
  $("page-thumbnails").replaceChildren();
  $("page-overview").open = false;
  $("overview-current").textContent = viewer
    ? "Page " + pageIndex + " of " + viewer.numPages
    : "";
}
function updateThumbnailSelection() {
  $("overview-current").textContent =
    "Page " + pageIndex + " of " + viewer.numPages;
  for (const button of $("page-thumbnails").querySelectorAll("button")) {
    if (Number(button.dataset.page) === pageIndex)
      button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
}
async function renderThumbnails() {
  if (!viewer || thumbnailStarted) return;
  thumbnailStarted = true;
  const token = thumbnailToken,
    doc = viewer;
  const buttons = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "page-thumbnail";
    button.dataset.page = number;
    button.setAttribute("aria-label", "Go to page " + number);
    const preview = document.createElement("span");
    preview.className = "thumbnail-preview";
    preview.setAttribute("aria-hidden", "true");
    preview.textContent = "…";
    const label = document.createElement("span");
    label.textContent = "Page " + number;
    button.append(preview, label);
    button.onclick = () => goPage(number);
    $("page-thumbnails").append(button);
    buttons.push(preview);
  }
  updateThumbnailSelection();
  for (let number = 1; number <= doc.numPages; number++) {
    try {
      const pdfPage = await doc.getPage(number);
      if (token !== thumbnailToken || doc !== viewer) return;
      const size = pdfPage.getViewport({ scale: 1 });
      const view = pdfPage.getViewport({
        scale: Math.min(96 / size.width, 128 / size.height),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(view.width);
      canvas.height = Math.ceil(view.height);
      thumbnailTask = pdfPage.render({
        canvasContext: canvas.getContext("2d"),
        viewport: view,
        annotationMode: pdfjs.AnnotationMode.ENABLE,
      });
      await thumbnailTask.promise;
      if (token !== thumbnailToken || doc !== viewer) {
        canvas.width = 0;
        canvas.height = 0;
        return;
      }
      buttons[number - 1].replaceChildren(canvas);
      thumbnailTask = null;
    } catch (error) {
      if (token !== thumbnailToken || doc !== viewer) return;
      buttons[number - 1].textContent = "No preview";
      thumbnailTask = null;
    }
  }
}
$("page-overview").addEventListener("toggle", () => {
  if ($("page-overview").open) renderThumbnails();
});
$("duplicate").onclick = async () => {
  const source = marks.find((m) => m.id === selected),
    target = Number($("duplicate-page").value);
  if (!source || busy) return;
  if (!Number.isInteger(target) || target < 1 || target > viewer.numPages) {
    $("duplicate-page").reportValidity();
    notice("Choose a page number in this document.", true);
    return;
  }
  const doc = viewer;
  let copiedId = null;
  lock(true);
  try {
    const targetPage = await doc.getPage(target);
    if (viewer !== doc) return;
    const copy = duplicateAnnotation(
      source,
      targetPage.getViewport({ scale: 1 }),
      crypto.randomUUID(),
    );
    copy.page = target;
    remember();
    marks.push(copy);
    pageIndex = target;
    selected = copy.id;
    copiedId = copy.id;
    dirty();
    setTool("select");
    const rendered = await renderPage();
    if (viewer !== doc) return;
    if (rendered !== false) {
      notice(
        "Copied to page " +
          target +
          ". Move the new mark into place, or Undo to remove the copy.",
      );
      $("page-scroll").scrollTop = 0;
    }
  } catch (error) {
    notice(
      "The mark could not be copied. Try again on a supported page.",
      true,
    );
  } finally {
    if (viewer === doc) {
      lock(false);
      if (copiedId)
        $("marks")
          .querySelector('[data-id="' + copiedId + '"]')
          ?.focus();
    }
  }
};
function openExportReview() {
  if (!viewer || busy) return;
  document.activeElement?.blur();
  const summary = reviewSummary(
    viewer.numPages,
    marks,
    values,
    initialValues,
    fieldPages,
  );
  $("review-summary").textContent =
    (summary.pageCount === 1
      ? "One page"
      : "All " + summary.pageCount + " pages") +
    " will be included. " +
    summary.changedFields +
    " changed form " +
    (summary.changedFields === 1 ? "field" : "fields") +
    " · " +
    summary.marks +
    " added " +
    (summary.marks === 1 ? "mark" : "marks") +
    " (" +
    summary.signatures +
    " " +
    (summary.signatures === 1 ? "signature" : "signatures") +
    ").";
  $("review-pages").replaceChildren();
  for (const item of summary.pages) {
    const li = document.createElement("li"),
      button = document.createElement("button");
    button.type = "button";
    button.className = "review-page-link";
    const details = [];
    if (item.fields)
      details.push(
        item.fields +
          " changed form " +
          (item.fields === 1 ? "field" : "fields"),
      );
    if (item.marks)
      details.push(
        item.marks + " added " + (item.marks === 1 ? "mark" : "marks"),
      );
    button.textContent =
      "Review page " + item.page + " — " + details.join(", ");
    button.onclick = () => {
      $("export-dialog").close();
      goPage(item.page);
    };
    li.append(button);
    $("review-pages").append(li);
  }
  $("review-unmapped").hidden = !summary.unmappedFields;
  $("review-no-changes").hidden = !!summary.changedFields || !!summary.marks;
  $("export-dialog").showModal();
}

async function clearDocument() {
  if (document.fullscreenElement)
    await document.exitFullscreen().catch(() => {});
  $("zoom").value = "fit";
  document.body.classList.remove("dfwide", "dfcompact");
  $("collapse").textContent = "Hide tools";
  $("focusmode").textContent = "Full screen";
  $("extras").replaceChildren();
  clips = [];
  resetThumbnails();
  fieldPages = {};
  duplicateSource = null;
  $("review-pages").replaceChildren();
  $("review-summary").textContent = "";
  renderToken++;
  if (renderTask) {
    renderTask.cancel();
    try {
      await renderTask.promise;
    } catch {}
    renderTask = null;
  }
  if (viewer) await viewer.loadingTask.destroy();
  if (loadingTask) await loadingTask.destroy();
  original?.fill(0);
  original = null;
  viewer = null;
  loadingTask = null;
  activePage = null;
  fieldAnnotations = [];
  marks = [];
  values = {};
  initialValues = {};
  history = [];
  future = [];
  signature = null;
  selected = null;
  pending = null;
  currentName = "";
  revision = 0;
  downloaded = -1;
  viewport = null;
  baseViewport = null;
  resetPad();
  $("pdf-canvas").width = 0;
  $("pdf-canvas").height = 0;
  $("fields").replaceChildren();
  $("marks").replaceChildren();
  $("text-value").value = "";
  $("typed-signature").value = "";
  $("typed-preview").textContent = "Your signature";
  $("signature-error").textContent = "";
  $("filename").textContent = "";
  $("file").value = "";
  if (downloadURL) {
    URL.revokeObjectURL(downloadURL);
    downloadURL = null;
  }
  $("download-ready").hidden = true;
  $("save-copy").removeAttribute("href");
  $("save-copy").removeAttribute("download");
  $("editor").hidden = true;
  document.body.classList.remove("has-document");
  $("empty").hidden = false;
  for (const dlg of document.querySelectorAll("dialog[open]")) dlg.close();
  notice(
    "Session cleared. Your PDF, edits, and signature have been discarded. Downloaded files remain on your device.",
  );
  lock(false);
}
$("clear").onclick = () => $("clear-dialog").showModal();
$("confirm-clear").onclick = () => clearDocument();
addEventListener("beforeunload", (e) => {
  if (original && revision > 0 && revision !== downloaded) {
    e.preventDefault();
    e.returnValue = "";
  }
});
addEventListener("pagehide", () => {
  clearDocument();
});
addEventListener("pageshow", (e) => {
  if (e.persisted) clearDocument();
});
$("demo").onclick = async () => {
  if (original) {
    notice("Clear the current document before trying the sample.", true);
    $("workspace").scrollIntoView();
    return;
  }
  const { PDFDocument, StandardFonts, rgb, degrees } = LIB();
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let p = pdf.addPage([612, 792]);
  p.drawText("DOCUMENT FORGE", {
    x: 50,
    y: 725,
    size: 12,
    font: bold,
    color: rgb(0.15, 0.3, 0.27),
  });
  p.drawText("A little practice paperwork.", { x: 50, y: 674, size: 26, font });
  p.drawText("SAMPLE ONLY - No agreement or legal effect.", {
    x: 50,
    y: 645,
    size: 11,
    font,
  });
  const form = pdf.getForm();
  for (const [name, label, x, y, w] of [
    ["first_name", "First name", 50, 550, 235],
    ["last_name", "Last name", 315, 550, 245],
    ["email", "Email address", 50, 465, 510],
  ]) {
    p.drawText(label, { x, y: y + 40, size: 11, font });
    form.createTextField(name).addToPage(p, {
      x,
      y,
      width: w,
      height: 29,
      borderWidth: 0.6,
      borderColor: rgb(0.65, 0.7, 0.63),
    });
    form.getTextField(name).setFontSize(12);
  }
  p.drawText("Preferred contact", { x: 50, y: 425, size: 11, font });
  form.createDropdown("contact_method").addOptions(["Email", "Phone"]);
  form.getDropdown("contact_method").select("Email");
  form
    .getDropdown("contact_method")
    .addToPage(p, { x: 50, y: 378, width: 235, height: 28 });
  form.getDropdown("contact_method").setFontSize(12);
  form
    .createCheckBox("sample_check")
    .addToPage(p, { x: 50, y: 332, width: 17, height: 17 });
  p.drawText("I tried filling a PDF in my browser.", {
    x: 78,
    y: 336,
    size: 11,
    font,
  });
  p.drawText("Your signature", { x: 50, y: 276, size: 11, font });
  p.drawLine({
    start: { x: 50, y: 203 },
    end: { x: 360, y: 203 },
    thickness: 0.6,
    color: rgb(0.6, 0.67, 0.58),
  });
  p.drawText("Date", { x: 405, y: 276, size: 11, font });
  p.drawLine({
    start: { x: 405, y: 203 },
    end: { x: 560, y: 203 },
    thickness: 0.6,
    color: rgb(0.6, 0.67, 0.58),
  });
  p.drawText("Try the Signature tool above the line, then download your PDF.", {
    x: 50,
    y: 149,
    size: 10,
    font,
  });
  p.drawText("Page 2 is a flat page for free placement.", {
    x: 50,
    y: 125,
    size: 10,
    font,
  });
  p = pdf.addPage([612, 792]);
  p.drawText("Your space to try things.", { x: 50, y: 705, size: 27, font });
  p.drawText("Add text, a date, or a checkmark anywhere on this page.", {
    x: 50,
    y: 669,
    size: 12,
    font,
  });
  p.drawText("SAMPLE ONLY - No agreement or legal effect.", {
    x: 50,
    y: 630,
    size: 11,
    font,
  });
  p.drawRectangle({
    x: 50,
    y: 200,
    width: 512,
    height: 370,
    borderWidth: 1,
    borderColor: rgb(0.8, 0.83, 0.76),
  });
  const bytes = await pdf.save();
  await openFile(
    new File([bytes], "document-forge-sample.pdf", { type: "application/pdf" }),
  );
};

if (["#questions", "#signature-faq"].includes(location.hash))
  location.replace(
    "faq.html" + (location.hash === "#signature-faq" ? location.hash : ""),
  );

async function openSelectedTemplate() {
  const slug = new URLSearchParams(location.search).get("template");
  if (slug === null) return;
  const filename = templateFiles.get(slug);
  if (!filename) {
    notice("Choose an available form from Templates.", true);
    return;
  }

  lock(true);
  notice("Loading the blank template…");
  try {
    const response = await fetch(
      new URL(`./assets/templates/${slug}.pdf?v=45r2`, import.meta.url),
    );
    if (!response.ok) throw new Error("Template unavailable");
    let pdf = await response.blob();
    if (new URLSearchParams(location.search).get("custom") === "1") {
      const { personalize } = await import("./personalize.mjs?v=45b");
      pdf = (await personalize(slug)) || pdf;
    }
    lock(false);
    await openFile(new File([pdf], filename, { type: "application/pdf" }));
    if (viewer) window.dfShelf?.remember(slug.replace(/-2027$/, ""));
  } catch {
    lock(false);
    notice(
      "We couldn’t load this template. Reopen it from Templates to try again.",
      true,
    );
  }
}

const smartKey = new URLSearchParams(location.search).get("smart");
if (smartKey) {
  (smartKey === "printable-calendar" || smartKey === "sign-in-sheet"
    ? import("./print-tools.mjs?v=45d")
    : import("./smart.mjs?v=45e")
  )
    .then((m) =>
      m.openSmart(smartKey, async (file) => {
        await openFile(file);
        if (viewer) {
          dirty();
          notice(
            ["printable-calendar", "sign-in-sheet"].includes(smartKey)
              ? "Your PDF is ready. Select a box to type in it."
              : "Your PDF is ready to edit. If you change an amount, update its totals before downloading.",
          );
          return true;
        }
        return false;
      }),
    )
    .catch(() => {
      if ($("smart-area")) $("smart-area").remove();
      $("workspace").hidden = false;
      notice("This smart form could not load. Try again from Templates.", true);
    });
} else openSelectedTemplate();

$("open-recovery").onclick = (e) => {
  e.stopPropagation();
  e.currentTarget.hidden = true;
  $("resume").closest("label").hidden = false;
};
document.addEventListener("forge-pdf-opened", () => {
  if (innerWidth <= 680) {
    document.body.classList.add("dfcompact");
    $("collapse").textContent = "Show tools";
  }
});
const panel = $("extras");
panel.addEventListener("close", () => {
  if (
    viewer &&
    !busy &&
    $("zoom").value === "fit" &&
    Math.abs($("page-scroll").clientWidth - viewport.width) > 75
  )
    renderPage();
});
let clips = [],
  lastField = null;
document.addEventListener("forge-pdf-opened", () => {
  lastField = null;
});
$("fields").addEventListener("focusin", (e) => {
  const i = inputs().indexOf(e.target);
  if (i >= 0) lastField = [pageIndex, i];
});
$("stepforward").onclick = () =>
  wizard(lastField?.[0] === pageIndex ? lastField[1] + 1 : 0);
function railState() {
  $("collapse").setAttribute(
    "aria-expanded",
    String(!document.body.classList.contains("dfcompact")),
  );
}
new MutationObserver(railState).observe(document.body, {
  attributes: true,
  attributeFilter: ["class"],
});
railState();
const keyboardHeight = () =>
  document.documentElement.style.setProperty(
    "--editor-height",
    (window.visualViewport?.height || innerHeight) + "px",
  );
let recenter;
window.visualViewport?.addEventListener("resize", () => {
  keyboardHeight();
  clearTimeout(recenter);
  const el = document.activeElement;
  if (
    innerWidth <= 720 &&
    el?.matches("#fields [data-field],.dfstep input,.dfstep textarea")
  )
    recenter = setTimeout(() => {
      if (el === document.activeElement)
        el.scrollIntoView({ block: "center", inline: "center" });
    }, 120);
});
keyboardHeight();
function showTools(title, html) {
  panel.innerHTML =
    '<div class="dialog-top"><h2 id="extras-title">' +
    title +
    '</h2><button class="button quiet" id="done">Close</button></div>' +
    html;
  $("done").onclick = () => panel.close();
  panel.setAttribute("aria-labelledby", "extras-title");
  if (!panel.open) panel.showModal();
  else $("done").focus();
}
$("focusmode").onclick = async () => {
  const active = document.body.classList.toggle("dfwide");
  $("focusmode").textContent = active ? "Exit full screen" : "Full screen";
  try {
    if (active) await document.documentElement.requestFullscreen();
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch {}
  await renderPage();
};
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) {
    document.body.classList.remove("dfwide");
    $("focusmode").textContent = "Full screen";
    renderPage();
  }
});
$("collapse").onclick = () => {
  $("collapse").textContent = document.body.classList.toggle("dfcompact")
    ? "Show tools"
    : "Hide tools";
  renderPage();
};
const inputs = () => [...$("fields").querySelectorAll("[data-field]:enabled")];
async function wizard(idx, step = 1) {
  if (!viewer || busy) return;
  let tries = 0;
  while (!inputs()[idx] && tries++ < viewer.numPages) {
    if (pageIndex + step < 1 || pageIndex + step > viewer.numPages) {
      showTools(
        "End of fields",
        "<p>No more editable fields in this direction. Close to review the page. For a scanned form, show the tools and use Add text.</p>",
      );
      return;
    }
    await goPage(pageIndex + step);
    idx = step > 0 ? 0 : inputs().length - 1;
  }
  const src = inputs()[idx];
  if (!src) return;
  lastField = [pageIndex, idx];
  showTools(
    "Page " + pageIndex + " · Field " + (idx + 1) + " of " + inputs().length,
    '<label class="dfstep"><strong id="fieldlabel"></strong></label><div class="dfrow"><button id="backfield">← Previous</button><button class="dfbtn" id="nextfield">Next field →</button></div>',
  );
  $("fieldlabel").textContent =
    src.getAttribute("aria-label") || src.dataset.field.replaceAll("_", " ");
  const copy = src.cloneNode(true);
  copy.setAttribute(
    "aria-label",
    src.getAttribute("aria-label") || src.dataset.field.replaceAll("_", " "),
  );
  copy.removeAttribute("style");
  copy.removeAttribute("name");
  copy.removeAttribute("data-field");
  if (src.options)
    Array.from(copy.options).forEach(
      (o, i) => (o.selected = src.options[i].selected),
    );
  copy.oninput = () => {
    if (src.options)
      Array.from(src.options).forEach(
        (o, i) => (o.selected = copy.options[i].selected),
      );
    else if (["checkbox", "radio"].includes(src.type))
      src.checked = copy.checked;
    else src.value = copy.value;
    src.dispatchEvent(new Event("input", { bubbles: true }));
  };
  $("fieldlabel").after(copy);
  copy.focus();
  $("backfield").onclick = () => wizard(idx - 1, -1);
  $("nextfield").onclick = () => wizard(idx + 1);
  copy.onkeydown = (e) => {
    if (!e.isComposing && e.key === "Enter" && copy.tagName === "INPUT") {
      e.preventDefault();
      $(e.shiftKey ? "backfield" : "nextfield").click();
    }
  };
  src.scrollIntoView({ block: "center", inline: "center" });
}
$("guidefields").onclick = () => wizard(0);
$("fields").addEventListener("focusin", async (e) => {
  if (
    innerWidth > 680 ||
    $("zoom").value !== "fit" ||
    busy ||
    !e.target.dataset.field
  )
    return;
  const i = inputs().indexOf(e.target);
  if (i < 0 || e.target.type === "checkbox" || e.target.type === "radio")
    return;
  $("zoom").value = "1.5";
  await renderPage(true);
  if (document.activeElement === e.target)
    e.target.scrollIntoView({ block: "center", inline: "center" });
});
function art(canvas, w) {
  w = Math.min(
    w,
    baseViewport.width * 0.9,
    (baseViewport.height * 0.8 * canvas.width) / canvas.height,
  );
  const h = (w * canvas.height) / canvas.width;
  newMark(
    "art",
    { src: canvas.toDataURL(), w, h },
    { x: (baseViewport.width - w) / 2, y: (baseViewport.height - h) / 2 },
  );
  panel.close();
}
$("markup").onclick = () => {
  showTools(
    "Markup",
    '<p>Place a mark, then drag it into position. Use arrows for small adjustments.</p><label>Width in points <input id="artwidth" type="number" min="10" max="500" value="120"></label><div class="dfrow"><button id="hilite">Highlight</button><button id="under">Underline</button><button id="strike">Strike through</button></div><label>Initials, stamp or reusable text <input maxlength="64" id="phrase"></label><div class="dfrow"><button id="stamp">Stamp</button><button id="repeat">Add text</button><select id="clips" aria-label="Recent text"><option value="">Reuse in this tab</option></select></div><canvas id="sketch" width="800" height="220"></canvas><div class="dfrow"><button id="drawit">Add drawing</button><button id="erase">Reset</button><label>Image <input id="photo" type="file" accept="image/png,image/jpeg"></label></div>',
  );
  const width = () => Math.max(10, Math.min(500, +$("artwidth").value || 120));
  const canvas = $("sketch"),
    ctx = canvas.getContext("2d");
  clips.forEach((t) => $("clips").add(new Option(t, t)));
  $("clips").onchange = (e) => ($("phrase").value = e.target.value);
  for (const id of ["hilite", "under", "strike", "stamp", "repeat"])
    $(id).onclick = () => {
      const c = document.createElement("canvas"),
        x = c.getContext("2d");
      c.width = width() * 3;
      c.height = id === "hilite" ? 48 : 6;
      x.fillStyle =
        id === "hilite" ? "#ffdb0066" : id === "strike" ? "#b33429" : "#174447";
      if (["stamp", "repeat"].includes(id)) {
        const t = $("phrase").value.trim();
        if (!t) return;
        if (!clips.includes(t)) clips.push(t);
        c.height = 88;
        x.font = "bold 52px sans-serif";
        x.fillStyle = x.strokeStyle = "#174447";
        x.lineWidth = 5;
        if (id === "stamp") x.strokeRect(3, 3, c.width - 6, c.height - 6);
        x.fillText(t, 14, 62, c.width - 28);
      } else x.fillRect(0, 0, c.width, c.height);
      art(c, width());
    };
  function pt(e) {
    const r = canvas.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * 800) / r.width,
      ((e.clientY - r.top) * 220) / r.height,
    ];
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo(...pt(e));
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineTo(...pt(e));
      ctx.stroke();
    }
  };
  $("drawit").onclick = () => art(canvas, width());
  $("erase").onclick = () => ctx.clearRect(0, 0, 800, 220);
  $("photo").onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!/^image\/(png|jpeg)$/.test(f.type) || f.size > 10000000)
        throw Error();
      const img = await createImageBitmap(f),
        c = document.createElement("canvas"),
        ratio = Math.min(1, 1400 / Math.max(img.width, img.height));
      c.width = img.width * ratio;
      c.height = img.height * ratio;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      art(c, width());
    } catch {
      alert("Choose a JPEG or PNG under 10 MB.");
    }
  };
};
$("backup").onclick = () => {
  if (
    !confirm(
      "This private recovery file includes your original PDF, entries and placed signatures. It is unencrypted. Store it safely and delete it after use.",
    )
  )
    return;
  const draft = new Blob([
    JSON.stringify({ size: original.length, marks, values, pageIndex }) + "\n",
    original,
  ]);
  if (draft.size > 60e6 || marks.length > 2000) {
    alert(
      "This recovery file exceeds 60 MB or 2,000 marks. Keep the tab open and use Review & download to save a finished PDF.",
    );
    return;
  }
  const a = document.createElement("a"),
    url = URL.createObjectURL(draft);
  a.href = url;
  a.download = "private-draft.dfwork";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
$("resume").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 60e6 || original || busy) throw Error();
    const b = new Uint8Array(await f.arrayBuffer());
    if (original || busy) return;
    const pos = b.indexOf(10),
      r = JSON.parse(new TextDecoder().decode(b.slice(0, pos)));
    if (
      pos < 0 ||
      !r.values ||
      typeof r.values !== "object" ||
      b.length - pos - 1 !== r.size ||
      !Array.isArray(r.marks) ||
      r.marks.length > 2000 ||
      r.marks.some(
        (m) =>
          !["art", "text", "signature", "check", "date", "checkmark"].includes(
            m.kind,
          ) ||
          !/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(m.src) ||
          ![m.x, m.y, m.w, m.h, m.page].every(Number.isFinite) ||
          m.w <= 0 ||
          m.h <= 0,
      )
    )
      throw Error();
    await openFile(
      new File([b.slice(pos + 1)], "recovered.pdf", {
        type: "application/pdf",
      }),
    );
    if (!viewer || currentName !== "recovered.pdf") throw Error();
    for (const name of Object.keys(values)) {
      if (Object.hasOwn(r.values, name)) values[name] = r.values[name];
    }
    marks = r.marks
      .filter(
        (m) =>
          Number.isInteger(m.page) && m.page > 0 && m.page <= viewer.numPages,
      )
      .map((m) => ({ ...m, id: crypto.randomUUID() }));
    dirty();
    await goPage(
      Math.max(
        1,
        Math.min(
          viewer.numPages,
          Number.isInteger(r.pageIndex) ? r.pageIndex : 1,
        ),
      ),
    );
    notice(
      "Recovery opened in this tab. Save again after editing. The original recovery file is unchanged.",
    );
  } catch {
    notice(
      "The draft could not be restored. Choose the original .dfwork file (up to 60 MB). A completed PDF opens with Choose your PDF.",
      true,
    );
  } finally {
    e.target.value = "";
  }
};
addEventListener("keydown", (e) => {
  if (
    !viewer ||
    busy ||
    panel.open ||
    document.querySelector("dialog[open]") ||
    e.target.closest("input,select,textarea")
  )
    return;
  if ((e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase())) {
    e.preventDefault();
    $(e.shiftKey || e.key === "y" ? "redo" : "undo").click();
  }
  if (e.key === "PageDown" || e.key === "PageUp") {
    e.preventDefault();
    goPage(pageIndex + (e.key === "PageDown" ? 1 : -1));
  }
});
