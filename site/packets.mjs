import { csv, format, filename, diff } from "./packet-data.mjs";
import { getDocument, GlobalWorkerOptions } from "./assets/pdf.mjs";
GlobalWorkerOptions.workerSrc = new URL(
  "./assets/pdf.worker.mjs",
  import.meta.url,
).href;
const $ = (id) => document.getElementById(id);
const el = (name, text = "") => {
  const x = document.createElement(name);
  x.textContent = text;
  return x;
};
const digest = async (bytes) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
const hash = (value) => digest(new TextEncoder().encode(JSON.stringify(value)));
const input = (id) => {
  const f = $(id).files[0];
  if (!f) throw Error("Choose " + $(id).parentElement.textContent.trim() + ".");
  return f;
};
const select = (values, initial) => {
  const x = el("select");
  for (const v of values) x.add(new Option(v, v));
  if (values.includes(initial)) x.value = initial;
  return x;
};
const download = (value, name) => {
  const a = el("a");
  a.download = name;
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
let busy = false;
function action(id, fn) {
  $(id).onclick = async () => {
    if (busy) return;
    busy = true;
    const inputs = [...document.querySelectorAll("input,select,button")];
    inputs.forEach((x) => (x.disabled = true));
    const msg = id === "compare" ? $("changes") : $("status");
    msg.textContent = "Working…";
    try {
      await fn();
      if (msg.textContent === "Working…") msg.textContent = "";
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      inputs.forEach((x) => (x.disabled = false));
      busy = false;
    }
  };
}
let form,
  table,
  extras,
  fields,
  records = [],
  proof,
  prior;
function reset() {
  for (const a of $("rows").querySelectorAll("a")) URL.revokeObjectURL(a.href);
  $("rows").replaceChildren();
  records = [];
  $("queue").hidden = true;
}
for (const id of ["form", "data", "extra", "prior"])
  $(id).onchange = () => {
    reset();
    $("setup").hidden = true;
    $("files").textContent = Array.from($("extra").files, (f) => f.name).join(
      " → ",
    );
  };
$("setup").onchange = reset;
action("load", async () => {
  reset();
  $("setup").hidden = true;
  const doc = PDFLib.PDFDocument;
  form = await input("form").arrayBuffer();
  const template = await doc.load(form);
  const controls = template.getForm().getFields();
  if (controls.some((f) => f instanceof PDFLib.PDFSignature))
    throw Error("Choose an unsigned PDF without signature fields.");
  const names = controls
    .filter((f) => f instanceof PDFLib.PDFTextField)
    .map((f) => f.getName());
  if (!names.length) throw Error("No editable text fields found.");
  table = csv(await input("data").text());
  extras = await Promise.all(
    Array.from($("extra").files, async (f) => await f.arrayBuffer()),
  );
  proof = await Promise.all([form, ...extras].map(digest));
  prior = new Set();
  if ($("prior").files.length) {
    const r = JSON.parse(await input("prior").text());
    if (r.format !== "document-forge-packets-1" || !Array.isArray(r.completed))
      throw Error("Choose a Document Forge packet receipt.");
    prior = new Set(r.completed.map((x) => x.id));
  }
  $("mapping").replaceChildren();
  $("name").replaceChildren(...table.columns.map((v) => new Option(v, v)));
  fields = names.map((name) => {
    const row = el("div");
    row.className = "map";
    const col = select(["", ...table.columns], name);
    col.options[0].textContent = "Leave unchanged";
    const type = select(["Text", "Date", "USD"]);
    for (const [title, c] of [
      [name, col],
      ["Format", type],
    ]) {
      const label = el("label", title);
      label.append(c);
      row.append(label);
    }
    $("mapping").append(row);
    return { name, col, type };
  });
  $("setup").hidden = false;
});
const mapping = () =>
  fields
    .filter((f) => f.col.value)
    .map((f) => [f.name, f.col.value, f.type.value]);
action("save", async () =>
  download({ fields: mapping(), name: $("name").value }, "form-mapping.json"),
);
$("reuse").onchange = async () => {
  try {
    const spec = JSON.parse(await input("reuse").text());
    if (
      !table.columns.includes(spec.name) ||
      !Array.isArray(spec.fields) ||
      !spec.fields.every(
        ([n, c, t]) =>
          fields.some((f) => f.name === n) &&
          table.columns.includes(c) &&
          ["Text", "Date", "USD"].includes(t),
      )
    )
      throw Error("Mapping does not match these columns and PDF fields.");
    $("name").value = spec.name;
    for (const f of fields) {
      const row = spec.fields.find((x) => x[0] === f.name);
      f.col.value = row?.[1] ?? "";
      f.type.value = row?.[2] ?? "Text";
    }
    $("status").textContent = "Mapping applied.";
  } catch (e) {
    $("status").textContent = e.message;
  }
};
function render() {
  $("rows").replaceChildren(
    ...records.map((r) => {
      const row = el("div", r.name + " · " + r.status + " ");
      if (r.href) {
        const a = el("a", "Save PDF");
        a.download = r.name;
        a.href = r.href;
        row.append(a);
      }
      if (r.values)
        row.append(
          el("p", r.values.map(([n, v]) => n + " = " + v).join(" · ")),
        );
      return row;
    }),
  );
}
action("review", async () => {
  reset();
  const map = mapping();
  if (!map.length) throw Error("Map at least one field.");
  for (const [i, row] of table.rows.entries()) {
    const at = (c) => row[table.columns.indexOf(c)];
    const r = { name: filename(at($("name").value) ?? "", i) };
    try {
      if (row.length !== table.columns.length)
        throw Error("Column count differs from header");
      r.values = map.map(([n, c, t]) => {
        try {
          return [n, format(at(c), t)];
        } catch (e) {
          throw Error(c + ": " + e.message);
        }
      });
      r.id = await hash([proof, r.name, r.values]);
      r.done = prior.has(r.id);
      r.status = r.done ? "Already generated" : "Ready";
    } catch (e) {
      r.status = e.message;
    }
    records.push(r);
  }
  render();
  $("queue").hidden = false;
});
action("make", async () => {
  const docs = await Promise.all(
    extras.map((bytes) => PDFLib.PDFDocument.load(bytes)),
  );
  for (const r of records) {
    if (!r.id || r.done) continue;
    try {
      const pdf = await PDFLib.PDFDocument.load(form);
      for (const [n, v] of r.values) pdf.getForm().getTextField(n).setText(v);
      pdf.getForm().flatten();
      for (const doc of docs)
        for (const p of await pdf.copyPages(doc, doc.getPageIndices()))
          pdf.addPage(p);
      r.href = URL.createObjectURL(
        new Blob([await pdf.save()], { type: "application/pdf" }),
      );
      r.done = true;
      r.status = "Generated";
    } catch (e) {
      r.status = e.message;
    }
    render();
  }
});
action("receipt", async () =>
  download(
    {
      format: "document-forge-packets-1",
      completed: records
        .filter((r) => r.done)
        .map(({ id, name }) => ({ id, name })),
    },
    "packet-receipt.json",
  ),
);
async function inspect(id) {
  const bytes = await input(id).arrayBuffer();
  const job = getDocument({ data: bytes.slice(0), isEvalSupported: false });
  const pdf = await job.promise;
  const fields = new Map(),
    pages = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n);
      for (const f of await p.getAnnotations()) {
        if (!f.fieldName) continue;
        const key = (f.fieldType === "Sig" ? "Signature · " : "") + f.fieldName;
        const data = fields.get(key) ?? {
          box: [],
          value: f.fieldType === "Sig" ? "signature field" : f.fieldValue,
        };
        data.box.push([n, ...f.rect]);
        fields.set(key, data);
      }
      const raw = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({
        scale: 1200 / Math.max(raw.width, raw.height),
      });
      const c = el("canvas");
      c.width = Math.ceil(viewport.width);
      c.height = Math.ceil(viewport.height);
      const ctx = c.getContext("2d");
      await p.render({ canvasContext: ctx, viewport }).promise;
      pages.push(
        [
          raw.width,
          raw.height,
          await digest(ctx.getImageData(0, 0, c.width, c.height).data),
        ].join("/"),
      );
      p.cleanup();
    }
    return { pages, fields, bytes };
  } finally {
    await job.destroy();
  }
}
action("compare", async () => {
  const a = await inspect("before"),
    b = await inspect("after");
  const changes = $("changes");
  changes.replaceChildren();
  const urls = {
    before: URL.createObjectURL(
      new Blob([a.bytes], { type: "application/pdf" }),
    ),
    after: URL.createObjectURL(
      new Blob([b.bytes], { type: "application/pdf" }),
    ),
  };
  function link(id, n) {
    const x = el("a", id + " p." + n);
    x.href = urls[id] + "#page=" + n;
    x.target = "_blank";
    x.rel = "noopener";
    return x;
  }
  for (const { name, what, a: x, b: y } of diff(a.fields, b.fields)) {
    const div = el(
      "div",
      name +
        " · " +
        what +
        " · " +
        String(x?.value ?? "—") +
        " → " +
        String(y?.value ?? "—") +
        " ",
    );
    if (x) div.append(link("before", x.box[0][0]), " ");
    if (y) div.append(link("after", y.box[0][0]));
    changes.append(div);
  }
  for (let i = 0; i < Math.max(a.pages.length, b.pages.length); i++) {
    if (a.pages[i] === b.pages[i]) continue;
    const row = el(
      "div",
      (!a.pages[i]
        ? "Page added"
        : !b.pages[i]
          ? "Page removed"
          : "Rendered page differs") + " ",
    );
    if (a.pages[i]) row.append(link("before", i + 1), " ");
    if (b.pages[i]) row.append(link("after", i + 1));
    changes.append(row);
  }
  if (!changes.children.length)
    changes.textContent =
      "No differences found in fields or page previews at 1200 pixels.";
});
