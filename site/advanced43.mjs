import * as pdfjs from "./assets/pdf.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = "./assets/pdf.worker.mjs";
const { PDFDocument, rgb, degrees } = PDFLib;
const $ = (id) => document.getElementById(id),
  box = $("bench"),
  task = box.dataset.task;
const compare = task === "compare",
  form = task === "form",
  protect = task === "protect",
  ocr = task === "ocr";
const labels = {
  ocr: "Make searchable PDF",
  form: "Save fillable PDF",
  compare: "Compare pages",
  watermark: "Add watermark",
  protect: "Protect PDF",
};
box.innerHTML =
  "<label>" +
  (compare ? "Original PDF" : "Choose a PDF") +
  ' <input id="file43" type="file" accept="application/pdf"></label>' +
  (compare
    ? '<label>Revised PDF <input id="second43" type="file" accept="application/pdf"></label>'
    : "") +
  "<p>Choose an unsigned, unlocked PDF. Your files stay on this device. " +
  (ocr
    ? "Up to 15 pages, 25 MB. Clear, upright English print works best. The first run loads the English reader from this site. Check the recognized text before relying on it."
    : compare
      ? "Up to 40 pages per file, 25 MB combined. This checks the visible pages in order. It cannot compare hidden information."
      : "Up to 100 pages, 25 MB.") +
  "</p>" +
  (protect
    ? '<div class="dfrow"><label>Password (12–100 characters)<input autocomplete="new-password" type="password" id="pass43" maxlength="100"></label><label>Repeat password<input autocomplete="new-password" type="password" id="again43" maxlength="100"></label></div><p>Keep the password somewhere safe. You’ll need it to open the new copy. Keep your original for editing.</p>'
    : "") +
  (task === "watermark"
    ? '<div class="dfrow"><label>Watermark text <input id="mark43" maxlength="52" value="DRAFT"></label><label>Opacity <select id="opacity43"><option value=".18">Light</option><option value=".35">Medium</option><option value=".55">Dark</option></select></label></div><p>A watermark is a visible label. Anyone editing the file may be able to remove it.</p>'
    : "") +
  (form
    ? '<div id="builder" hidden><p>Choose a field type, give it a name, then click its top left corner on the page. You can also use the position boxes below.</p><div class="dfrow"><button id="prev43">Previous</button><span id="page43"></span><button id="next43">Next</button></div><div class="dfrow"><label>Type<select id="kind43"><option value="text">Text</option><option value="multi">Paragraph</option><option value="check">Checkbox</option></select></label><label>Field name<input id="name43" maxlength="60" value="Name"></label><label>Width (%)<input type="number" min="5" max="90" value="35" id="width43"></label></div><div class="dfrow"><label>Left (%)<input id="left43" type="number" value="10"></label><label>Top (%)<input id="top43" type="number" value="10"></label><button id="add43">Add field</button><button id="undo43">Undo last</button></div><canvas id="canvas43" aria-label="Form preview"></canvas><ol id="fields43"></ol></div>'
    : "") +
  '<button class="dfbtn" id="start43">' +
  labels[task] +
  '</button><p role="status" id="msg"></p><div id="results"></div>';
let busy = false,
  view,
  active = 1,
  fields = [],
  urls = [],
  pending = false;
const say = (s) => ($("msg").textContent = s);
function clear() {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  $("results").replaceChildren();
  say("");
}
function save(data, name, type = "application/pdf") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  urls.push(a.href);
  a.download = name;
  a.textContent = "Save " + name;
  a.className = "dfbtn";
  a.onclick = () => {
    pending = false;
  };
  $("results").append(a);
  pending = true;
}
addEventListener("beforeunload", (e) => {
  if (pending) {
    e.preventDefault();
    e.returnValue = "";
  }
});
box.addEventListener("input", () => {
  if (!busy) clear();
});
function lock(on) {
  busy = on;
  box
    .querySelectorAll("button,input,select")
    .forEach((el) => (el.disabled = on));
}
async function load(file, limit) {
  if (!file || file.size > 25 * 1024 * 1024)
    throw Error("Choose a PDF up to 25 MB.");
  const data = new Uint8Array(await file.arrayBuffer());
  let doc;
  try {
    doc = await PDFDocument.load(data, { updateMetadata: false });
  } catch {
    throw Error("Choose an unlocked PDF that opens in a PDF reader.");
  }
  if (!doc.getPageCount() || doc.getPageCount() > limit)
    throw Error("Choose a file with 1 to " + limit + " pages.");
  if (
    doc
      .getForm()
      .getFields()
      .some((f) => f instanceof PDFLib.PDFSignature)
  )
    throw Error("Use a copy without signature fields.");
  return { doc, data };
}
const open = (data) =>
  pdfjs.getDocument({
    data: data.slice(),
    isEvalSupported: false,
    cMapUrl: "./assets/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "./assets/standard_fonts/",
  }).promise;
async function render(v, n, size) {
  const p = await v.getPage(n),
    a = p.getViewport({ scale: 1 }),
    s = size / Math.max(a.width, a.height);
  const viewport = p.getViewport({ scale: Math.min(s, 4) }),
    c = document.createElement("canvas");
  c.width = Math.ceil(viewport.width);
  c.height = Math.ceil(viewport.height);
  await p.render({ canvasContext: c.getContext("2d"), viewport }).promise;
  p.cleanup();
  return c;
}
async function draw() {
  const c = $("canvas43"),
    base = await render(view, active, 1250);
  c.width = base.width;
  c.height = base.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(base, 0, 0);
  $("page43").textContent = "Page " + active + " of " + view.numPages;
  $("fields43").replaceChildren();
  for (const f of fields) {
    const li = document.createElement("li");
    li.textContent = "Page " + f.n + " · " + f.label + " (" + f.kind + ")";
    $("fields43").append(li);
    if (f.n !== active) continue;
    const x = f.x * c.width,
      y = f.y * c.height,
      w = f.w * c.width,
      h = f.h * c.height;
    ctx.fillStyle = "#bdeae8cc";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#14574d";
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#10382c";
    ctx.font = "16px sans-serif";
    ctx.fillText(f.kind === "check" ? "✓" : f.label, x + 2, y + 17, w - 4);
  }
}
async function place(x, y) {
  if (busy || !view) return;
  const label = $("name43").value.trim(),
    kind = $("kind43").value;
  if (
    !label ||
    /[.\x00-\x1f]/.test(label) ||
    fields.some((f) => f.label === label)
  )
    return say("Give the field a unique name without periods.");
  const page = view.doc43.getPage(active - 1),
    b = page.getCropBox();
  if (page.getRotation().angle % 360)
    return say(
      "This page has a rotation setting. Try a straight, image-based copy.",
    );
  const w =
      kind === "check"
        ? 16 / b.width
        : Math.min(0.9, Math.max(0.05, +$("width43").value / 100)),
    h = (kind === "multi" ? 66 : kind === "check" ? 16 : 22) / b.height;
  if (w > 1 || h > 1 || fields.length >= 150)
    return say("Use a larger page or fewer than 150 fields.");
  x = Math.max(0, Math.min(1 - w, x));
  y = Math.max(0, Math.min(1 - h, y));
  if (
    fields.some(
      (f) =>
        f.n === active &&
        x < f.x + f.w &&
        x + w > f.x &&
        y < f.y + f.h &&
        y + h > f.y,
    )
  )
    return say("Choose an empty spot. The fields would overlap.");
  fields.push({ label, kind, n: active, x, y, w, h });
  pending = true;
  clear();
  $("name43").value = "Field " + (fields.length + 1);
  lock(true);
  try {
    await draw();
    say("Added " + label + ".");
  } finally {
    lock(false);
  }
}
if (form) {
  $("file43").onchange = async () => {
    lock(true);
    clear();
    $("builder").hidden = true;
    fields = [];
    active = 1;
    pending = false;
    try {
      await view?.loadingTask.destroy();
      view = null;
      const { data, doc } = await load($("file43").files[0], 100);
      if (doc.getForm().getFields().length)
        throw Error(
          "Choose a blank page without interactive fields. For an existing form, save a flat copy in the editor first.",
        );
      view = await open(data);
      view.doc43 = doc;
      await draw();
      $("builder").hidden = false;
    } catch (e) {
      say(e.message);
    } finally {
      lock(false);
    }
  };
  $("canvas43").onclick = (e) => {
    const r = e.target.getBoundingClientRect();
    place((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  $("add43").onclick = () =>
    place(+$("left43").value / 100, +$("top43").value / 100);
  for (const [id, delta] of [
    ["prev43", -1],
    ["next43", 1],
    ["undo43", 0],
  ])
    $(id).onclick = async () => {
      if (!delta) {
        clear();
        fields.pop();
        pending = !!fields.length;
      }
      active = Math.min(view.numPages, Math.max(1, active + delta));
      lock(true);
      try {
        await draw();
      } finally {
        lock(false);
      }
    };
}
async function protectCopy(data) {
  const password = $("pass43").value;
  if (
    password.length < 12 ||
    password !== $("again43").value ||
    new TextEncoder().encode(password).length > 127 ||
    /^--|[\0\r\n]/.test(password)
  )
    throw Error(
      "Use matching passwords of at least 12 characters. Avoid a leading double dash and long strings of symbols.",
    );
  const worker = new Worker("./protect43.js?v=43");
  try {
    const bytes = await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = () =>
        reject(Error("The local protection tool did not load."));
      worker.postMessage({ input: data.buffer, password }, [data.buffer]);
    });
    if (
      !bytes ||
      (await PDFDocument.load(bytes, { ignoreEncryption: true }))
        .isEncrypted !== true
    )
      throw Error("No protected copy was made. Try a different PDF.");
    save(bytes, "protected.pdf");
  } finally {
    worker.terminate();
    $("pass43").value = $("again43").value = "";
  }
}
async function readScan(v) {
  if (!window.Tesseract)
    throw Error("The local text reader did not load. Reload this page.");
  const path = new URL("./assets/local43/", location.href).href;
  const w = await Tesseract.createWorker("eng", 1, {
    workerPath: path + "worker.min.js",
    corePath: path,
    langPath: path.slice(0, -1),
    gzip: false,
    cacheMethod: "none",
    workerBlobURL: false,
    logger: (m) =>
      say(
        "Reading scans · " +
          m.status +
          " " +
          Math.round(m.progress * 100) +
          "%",
      ),
  });
  try {
    const result = await PDFDocument.create(),
      texts = [];
    for (let n = 1; n <= v.numPages; n++) {
      say("Reading page " + n + " of " + v.numPages);
      const c = await render(v, n, 2200);
      const { data } = await w.recognize(
        c,
        { pdfTitle: "Searchable scan" },
        { pdf: true, text: true },
      );
      texts.push(data.text);
      const src = await PDFDocument.load(data.pdf),
        [p] = await result.copyPages(src, [0]);
      const vp = (await v.getPage(n)).getViewport({ scale: 1 }),
        sx = vp.width / p.getWidth(),
        sy = vp.height / p.getHeight();
      p.scaleContent(sx, sy);
      p.setSize(vp.width, vp.height);
      result.addPage(p);
      c.width = 0;
    }
    if (!texts.join("").trim())
      throw Error("No text found. Try a clearer scan of printed English.");
    save(await result.save(), "searchable.pdf");
    save(texts.join("\n\n"), "recognized.txt", "text/plain");
  } finally {
    await w.terminate();
  }
}
async function compareFiles(a, b) {
  let changed = 0;
  for (let n = 1; n <= Math.max(a.numPages, b.numPages); n++) {
    say("Checking page " + n);
    const row = document.createElement("details"),
      head = document.createElement("summary");
    row.append(head);
    $("results").append(row);
    if (n > a.numPages || n > b.numPages) {
      head.textContent = "Page " + n + (n > a.numPages ? " added" : " removed");
      changed++;
      continue;
    }
    const [one, two] = await Promise.all([
      render(a, n, 1050),
      render(b, n, 1050),
    ]);
    const ctx = two.getContext("2d"),
      x = one.getContext("2d").getImageData(0, 0, two.width, two.height).data,
      y = ctx.getImageData(0, 0, two.width, two.height);
    let diff = one.width !== two.width || one.height !== two.height;
    for (let i = 0; i < x.length; i += 4) {
      if (
        Math.abs(x[i] - y.data[i]) +
          Math.abs(x[i + 1] - y.data[i + 1]) +
          Math.abs(x[i + 2] - y.data[i + 2]) >
        65
      ) {
        diff = true;
        y.data[i] = 220;
        y.data[i + 1] = 26;
        y.data[i + 2] = 80;
      }
    }
    head.textContent =
      "Page " +
      n +
      (diff ? " · visible differences" : " · no differences detected");
    if (diff) {
      changed++;
      const panel = document.createElement("div");
      panel.className = "dfgrid";
      const add = (c, title) => {
        const el = document.createElement("div"),
          img = new Image();
        img.loading = "lazy";
        img.src = c.toDataURL();
        img.alt = title + " page " + n;
        el.append(title, img);
        panel.append(el);
      };
      add(one, "Original");
      add(two, "Revised");
      ctx.putImageData(y, 0, 0);
      add(two, "Changes in pink");
      row.append(panel);
      row.open = changed === 1;
    }
    one.width = two.width = 0;
  }
  say(
    "Pages with differences: " +
      changed +
      ". Small changes can be missed. Compare the originals before signing.",
  );
}
$("start43").onclick = async () => {
  if (busy) return;
  clear();
  lock(true);
  say("Reading your file…");
  let a, b;
  try {
    const file = $("file43").files[0],
      other = $("second43")?.files[0];
    if (compare && (!other || !file || file.size + other.size > 25 * 1024 ** 2))
      throw Error("Choose both PDFs, up to 25 MB combined.");
    const { doc, data } = await load(file, ocr ? 15 : compare ? 40 : 100);
    if (protect) await protectCopy(data);
    else if (ocr || compare) {
      a = await open(data);
      if (ocr) await readScan(a);
      else {
        b = await open((await load(other, 40)).data);
        await compareFiles(a, b);
        return;
      }
    } else if (form) {
      if (!fields.length) throw Error("Add a field before you save.");
      const f = doc.getForm();
      for (const item of fields) {
        const page = doc.getPage(item.n - 1),
          r = page.getCropBox();
        const field =
          item.kind === "check"
            ? f.createCheckBox(item.label)
            : f.createTextField(item.label);
        if (item.kind === "multi") field.enableMultiline();
        field.acroField.dict.set(
          PDFLib.PDFName.of("TU"),
          PDFLib.PDFHexString.fromText(item.label),
        );
        field.addToPage(page, {
          x: r.x + item.x * r.width,
          y: r.y + (1 - item.y - item.h) * r.height,
          width: item.w * r.width,
          height: item.h * r.height,
          borderWidth: 0.7,
          borderColor: rgb(0.14, 0.36, 0.29),
        });
        if (item.kind !== "check") field.setFontSize(11);
      }
      save(await doc.save(), "fillable.pdf");
    } else {
      const t = $("mark43").value.trim();
      if (!t) throw Error("Type a watermark first.");
      const font = await doc.embedFont("Helvetica-Bold");
      for (const p of doc.getPages()) {
        const { x, y, width, height } = p.getCropBox(),
          angle = 30 + p.getRotation().angle,
          rad = (angle * Math.PI) / 180;
        const size = Math.min(
          82,
          (0.72 * Math.min(width, height)) / font.widthOfTextAtSize(t, 1),
        );
        const half = font.widthOfTextAtSize(t, size) / 2;
        p.drawText(t, {
          x: x + width / 2 - half * Math.cos(rad),
          y: y + height / 2 - half * Math.sin(rad),
          font,
          size,
          rotate: degrees(angle),
          opacity: Number($("opacity43").value),
          color: rgb(0.1, 0.25, 0.23),
        });
      }
      save(await doc.save(), "watermarked.pdf");
    }
    document.dispatchEvent(new Event("forge-pdf-prepared"));
    say("Your copy is ready. Save it and check the result.");
  } catch (e) {
    clear();
    say(
      e.message?.includes("WinAnsi")
        ? "Use Latin letters for this watermark."
        : e.message?.includes("password") && protect
          ? "Check both passwords. Use at least 12 characters."
          : e.message?.slice(0, 155) ||
            "Could not prepare this copy. Try a smaller PDF.",
    );
  } finally {
    await a?.loadingTask.destroy();
    await b?.loadingTask.destroy();
    lock(false);
  }
};
