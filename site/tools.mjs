import * as pdfjs from "./assets/pdf.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = "./assets/pdf.worker.mjs";
const $ = (id) => document.getElementById(id),
  box = $("bench"),
  task = box.dataset.task,
  { PDFDocument, degrees, rgb } = PDFLib;
const photos = task === "images",
  raster = ["jpeg", "compress", "redact"].includes(task);
box.innerHTML =
  "<label>Choose " +
  (photos ? "JPEG or PNG images" : "PDF files") +
  ' <input id="files" type="file" multiple accept="' +
  (photos ? "image/png,image/jpeg" : "application/pdf") +
  '"></label><p>Up to ' +
  (task === "redact" ? 20 : 100) +
  ' pages and 25 MB in total. If your PDF has fields, save a completed copy in the editor first. <a target="_blank" rel="noopener" href="./#workspace">Flatten a form in the editor</a> by downloading a completed copy. Save all results before leaving.</p><div id="work" hidden><div class="dfrow"><label>Page order <input id="range" placeholder="1-3, 5, 4"></label><button id="apply">Apply order</button><button id="reset">Reset</button></div><p id="hint"></p><div id="tiles"></div><button class="dfbtn" id="run">Prepare files ↓</button></div><p role="status" id="msg"></p><div class="dfrow" id="results"></div>';
let all = [],
  order = [],
  urls = [],
  locked = false,
  editing = false;
addEventListener("beforeunload", (e) => {
  if (editing) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function reset() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
  $("results").replaceChildren();
  $("msg").textContent = "";
}
function lock(v) {
  locked = v;
  box.querySelectorAll("button,input").forEach((el) => (el.disabled = v));
}
function add(data, name, type = "application/pdf") {
  const link = document.createElement("a");
  link.onclick = () => {
    link.dataset.saved = "1";
    editing = !!$("results").querySelector("a:not([data-saved])");
  };
  link.href = URL.createObjectURL(new Blob([data], { type }));
  urls.push(link.href);
  link.download = name;
  link.textContent =
    "Save " + name + " · " + Math.ceil(data.length / 1024) + " KB";
  link.className = "dfbtn";
  $("results").append(link);
}
async function render(item, limit) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d");
  if (item.image) {
    const img = await createImageBitmap(item.image),
      s = Math.min(1, limit / Math.max(img.width, img.height));
    c.width = Math.max(1, img.width * s);
    c.height = Math.max(1, img.height * s);
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    img.close();
  } else {
    const p = await item.view.getPage(item.i + 1),
      v = p.getViewport({ scale: 1 }),
      vp = p.getViewport({
        scale: Math.min(3, limit / Math.max(v.width, v.height)),
      });
    if (vp.width < 1 || vp.height < 1) throw Error("Unsupported page size.");
    c.width = Math.ceil(vp.width);
    c.height = Math.ceil(vp.height);
    await p.render({ canvasContext: x, viewport: vp }).promise;
  }
  x.fillStyle = "#000";
  for (const [a, b, d, e] of item.rects)
    x.fillRect(
      Math.floor(a * c.width) - 1,
      Math.floor(b * c.height) - 1,
      Math.ceil(d * c.width) + 3,
      Math.ceil(e * c.height) + 3,
    );
  return c;
}
async function draw() {
  reset();
  lock(true);
  editing = true;
  try {
    $("tiles").replaceChildren();
    $("range").value = order.map((x) => x.id).join(", ");
    $("hint").textContent =
      task === "redact"
        ? "Drag over each area to remove. Leave extra space around every edge. Undo box removes the last rectangle on that page."
        : "Use the original page numbers above or the controls on each preview.";
    for (const [i, item] of order.entries()) {
      const card = document.createElement("div"),
        c = await render(item, task === "redact" ? 1100 : 240);
      card.className = "dfcard";
      const label = document.createElement("strong");
      label.textContent = item.id + " · " + item.name.slice(0, 26);
      c.setAttribute("aria-label", "Preview of page " + item.id);
      card.append(label, c);
      function button(t, fn) {
        const b = document.createElement("button");
        b.textContent = t;
        b.setAttribute(
          "aria-label",
          (t === "←" ? "Move earlier" : t === "→" ? "Move later" : t) +
            " · page " +
            item.id,
        );
        b.onclick = () => {
          fn();
          draw();
        };
        card.append(b);
      }
      if (i) button("←", () => order.splice(i - 1, 0, order.splice(i, 1)[0]));
      if (i < order.length - 1)
        button("→", () => order.splice(i + 1, 0, order.splice(i, 1)[0]));
      if (!raster && !photos) {
        button("Rotate", () => (item.turn = (item.turn + 90) % 360));
        c.style.transform =
          "rotate(" +
          item.turn +
          "deg) scale(" +
          (item.turn % 180 ? 0.65 : 1) +
          ")";
      }
      if (order.length > 1) button("Remove", () => order.splice(i, 1));
      if (task === "redact") {
        let start, copy;
        c.style.touchAction = "none";
        const point = (e) => {
          const r = c.getBoundingClientRect();
          return [
            (e.clientX - r.left) / r.width,
            (e.clientY - r.top) / r.height,
          ].map((x) => Math.max(0, Math.min(1, x)));
        };
        const ctx = c.getContext("2d");
        c.onpointerdown = (e) => {
          if (locked) return;
          start = point(e);
          c.setPointerCapture(e.pointerId);
          copy = ctx.getImageData(0, 0, c.width, c.height);
        };
        function rect(e) {
          const [a, b] = start,
            [x, y] = point(e);
          return [
            Math.min(a, x),
            Math.min(b, y),
            Math.abs(x - a),
            Math.abs(y - b),
          ];
        }
        c.onpointermove = (e) => {
          if (start) {
            const [x, y, w, h] = rect(e);
            ctx.putImageData(copy, 0, 0);
            ctx.fillRect(x * c.width, y * c.height, w * c.width, h * c.height);
          }
        };
        c.onpointerup = (e) => {
          if (!start) return;
          const r = rect(e);
          start = null;
          if (r[2] && r[3]) item.rects.push(r);
          draw();
        };
        c.onpointercancel = () => {
          start = null;
          draw();
        };
        button("Undo box", () => item.rects.pop());
      }
      $("tiles").append(card);
    }
  } finally {
    lock(false);
  }
}
$("files").onchange = async (e) => {
  const files = [...e.target.files];
  if (!files.length) return;
  if (
    editing &&
    order.length &&
    !confirm(
      "Replace this work? Save your prepared files before choosing new ones.",
    )
  ) {
    e.target.value = "";
    return;
  }
  lock(true);
  reset();
  $("work").hidden = true;
  $("tiles").replaceChildren();
  for (const v of new Set(all.map((a) => a.view)))
    await v?.loadingTask.destroy();
  all = [];
  order = [];
  try {
    if (files.reduce((t, f) => t + f.size, 0) > 25 * 1024 ** 2)
      throw Error("Choose up to 25 MB.");
    for (const f of files) {
      const item = { name: f.name, turn: 0 };
      if (photos) {
        if (!["image/png", "image/jpeg"].includes(f.type))
          throw Error("Choose JPEG or PNG files.");
        item.image = f;
      } else {
        const data = new Uint8Array(await f.arrayBuffer());
        item.doc = await PDFDocument.load(data);
        item.view = await pdfjs.getDocument({
          data: data.slice(),
          isEvalSupported: false,
        }).promise;
        if (item.doc.getForm().getFields().length)
          throw Error(
            "Open this form in the editor and download a flattened copy first.",
          );
      }
      if (
        all.length + (item.view?.numPages || 1) > 100 ||
        (task === "redact" && all.length + (item.view?.numPages || 1) > 20)
      )
        throw Error("Limit redactions to 20 pages and other tasks to 100.");
      for (let i = 0; i < (item.view?.numPages || 1); i++)
        all.push({ ...item, id: all.length + 1, i, rects: [] });
    }
    order = all.slice();
    await draw();
    $("work").hidden = false;
  } catch (err) {
    $("msg").textContent =
      err.message.slice(0, 150) || "Choose a supported file.";
  } finally {
    lock(false);
  }
};
$("reset").onclick = () => {
  order = all.slice();
  for (const a of all) {
    a.turn = 0;
    a.rects = [];
  }
  draw();
};
$("apply").onclick = () => {
  const items = [];
  for (const part of $("range").value.split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);
    if (
      items.length >= all.length ||
      !m ||
      +m[1] < 1 ||
      +(m[2] || m[1]) > all.length ||
      +(m[2] || m[1]) < +m[1]
    )
      return alert("Enter original page numbers, for example 1-3, 5.");
    for (let n = +m[1]; n <= +(m[2] || m[1]); n++) items.push(all[n - 1]);
  }
  if (new Set(items).size !== items.length) return alert("Use each page once.");
  order = items;
  draw();
};
$("run").onclick = async () => {
  reset();
  lock(true);
  editing = true;
  try {
    if (task === "merge" && new Set(order.map((a) => a.doc)).size < 2)
      throw Error("Select at least two PDFs together to merge them.");
    if (task === "redact" && !order.some((it) => it.rects.length))
      throw Error("Draw at least one box before exporting.");
    let doc = await PDFDocument.create();
    for (const [i, item] of order.entries()) {
      $("msg").textContent = "Processing " + (i + 1) + " of " + order.length;
      if (photos || raster) {
        const c = await render(item, task === "compress" ? 1300 : 2400);
        const bytes = new Uint8Array(
          await (
            await new Promise((r) =>
              c.toBlob(
                r,
                task === "redact" ? "image/png" : "image/jpeg",
                task === "compress" ? 0.68 : 0.93,
              ),
            )
          ).arrayBuffer(),
        );
        if (task === "jpeg") {
          add(bytes, "page-" + item.id + ".jpg", "image/jpeg");
          continue;
        }
        const image =
          task === "redact"
            ? await doc.embedPng(bytes)
            : await doc.embedJpg(bytes);
        const v = item.view
          ? (await item.view.getPage(item.i + 1)).getViewport({ scale: 1 })
          : { width: 612, height: 792 };
        const p = doc.addPage([v.width, v.height]),
          d = image.scaleToFit(v.width, v.height);
        p.drawImage(image, {
          ...d,
          x: (v.width - d.width) / 2,
          y: (v.height - d.height) / 2,
        });
      } else {
        const [p] = await doc.copyPages(item.doc, [item.i]);
        doc.addPage(p);
        p.setRotation(degrees((p.getRotation().angle + item.turn) % 360));
        if (task === "number") {
          const { x, y, width: w, height: h } = p.getCropBox(),
            angle = ((p.getRotation().angle % 360) + 360) % 360;
          const [a, b] = {
            0: [22, 14],
            90: [w - 14, 22],
            180: [w - 22, h - 14],
            270: [14, h - 22],
          }[angle];
          p.drawText(i + 1 + " / " + order.length, {
            x: x + a,
            y: y + b,
            rotate: degrees(angle),
            size: 10,
            color: rgb(0.1, 0.2, 0.2),
          });
        }
        if (task === "split") {
          add(await doc.save(), "page-" + item.id + ".pdf");
          doc = await PDFDocument.create();
        }
      }
    }
    if (!["split", "jpeg"].includes(task)) add(await doc.save(), task + ".pdf");
    if (task !== "jpeg")
      document.dispatchEvent(new Event("forge-pdf-prepared"));
    $("msg").textContent =
      "Ready. Save each result and inspect it before sharing.";
  } catch (e) {
    reset();
    $("msg").textContent = e.message || "Unable to prepare this file.";
  } finally {
    lock(false);
  }
};
