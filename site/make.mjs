import { setup } from "./business.mjs";
const $ = (id) => document.getElementById(id),
  kind = $("maker").dataset.kind,
  time = kind === "timesheet",
  expense = kind === "expenses";
const title = {
  invoice: "Invoice",
  estimate: "Estimate",
  receipt: "Receipt",
  timesheet: "Timesheet",
  expenses: "Expense report",
}[kind];
const headings = time
  ? ["Date or assignment", "Hours", "Rate"]
  : expense
    ? ["Expense and date", "Units", "Cost"]
    : ["Description", "Quantity", "Unit price"];
const form = $("maker");
form.innerHTML =
  '<div class="dfline" style="grid-template-columns:1fr 1fr">' +
  [
    ["issuer", time || expense ? "Employee" : "Your business"],
    [
      "customer",
      time || expense
        ? "Organization"
        : kind === "receipt"
          ? "Received from"
          : "Customer",
    ],
    ["docno", "Reference number"],
    ["issued", "Date"],
    ["currency", "Currency code"],
    [
      "terms",
      kind === "estimate"
        ? "Valid until"
        : kind === "receipt"
          ? "Payment method"
          : kind === "invoice"
            ? "Payment terms"
            : "Reporting period",
    ],
  ]
    .map(
      ([id, t]) =>
        "<label>" +
        t +
        '<input id="' +
        id +
        '" maxlength="38" ' +
        (id === "issued" ? 'type="date"' : "") +
        "></label>",
    )
    .join("") +
  '</div><h2>Entries</h2><div id="rows"></div><button id="more">+ Add entry</button><p><output id="total"></output></p><label>Notes or payment instructions<textarea id="note" rows="3" maxlength="200"></textarea></label><div id="business"></div><div class="dfrow"><button class="dfbtn" id="generate">Download ' +
  title.toLowerCase() +
  ' PDF ↓</button></div><p role="status" id="result"></p>';
$("issued").value = new Date(
  Date.now() - new Date().getTimezoneOffset() * 60000,
)
  .toISOString()
  .slice(0, 10);
$("currency").value = "USD";
$("currency").maxLength = 3;
function row(data = ["", "1", ""]) {
  if ($("rows").children.length >= 10) return;
  const r = document.createElement("div");
  r.className = "dfline";
  headings.forEach((t, i) => {
    const l = document.createElement("label");
    l.textContent = t;
    const x = document.createElement("input");
    if (i) {
      x.type = "number";
      x.min = 0;
      x.step = 0.01;
      x.max = 9999999;
    } else x.maxLength = 42;
    x.value = data[i];
    l.append(x);
    r.append(l);
  });
  const b = document.createElement("button");
  b.textContent = "×";
  b.setAttribute("aria-label", "Remove entry");
  b.onclick = () => {
    r.remove();
    sum();
  };
  r.append(b);
  $("rows").append(r);
  sum();
}
const fields = () =>
  [...$("rows").children].map((r) =>
    [...r.querySelectorAll("input")].map((e) => e.value.trim()),
  );
const cents = (s) => Math.round(Number(s) * 100);
const amount = ([, a, b]) => {
  const x = cents(a),
    y = cents(b);
  return Number.isSafeInteger(x) && Number.isSafeInteger(y)
    ? Number((BigInt(x) * BigInt(y) + 50n) / 100n)
    : NaN;
};
const money = (n) => (n / 100).toFixed(2);
function sum() {
  const lines = fields(),
    v = lines.reduce((a, b) => a + amount(b), 0);
  $("total").textContent =
    (time
      ? money(lines.reduce((a, b) => a + cents(b[1]), 0)) + " hours · "
      : "") +
    (kind === "receipt" ? "Paid " : "Total ") +
    $("currency").value.toUpperCase() +
    " " +
    money(v);
  $("more").disabled = lines.length >= 10;
  return v;
}
row();
$("more").onclick = () => row();
form.oninput = sum;
let logo = "",
  color = "#17443f",
  dirty = false;
function clearPrepared() {
  const a = $("saveagain");
  if (a) {
    URL.revokeObjectURL(a.href);
    a.remove();
    $("result").textContent = "";
  }
}
form.addEventListener("input", () => {
  dirty = true;
  clearPrepared();
});
form.addEventListener("click", (e) => {
  if (e.target.closest("#more,#rows button,#loadprofile,#forget")) {
    dirty = true;
    clearPrepared();
  }
});
addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
setup($, "df4-layout-" + kind, fields, row, sum, (value) => (logo = value));
if (kind === "invoice") {
  const panel = document.createElement("details");
  panel.className = "dfpanel";
  panel.innerHTML =
    '<summary>Use this invoice again</summary><p>Start the next invoice with the same customer and charges. Check the new number, date and amounts before sending. Any active batch list will be cleared.</p><div class="dfrow"><button type="button" id="another">Copy as next invoice</button><button type="button" id="save-source">Save reusable invoice</button></div><p>For another day, save a private .dfinvoice file. It includes names, notes and line items in plain text. Keep it somewhere safe. Branding and saved layouts stay separate.</p><label>Start from a saved .dfinvoice file<input type="file" id="use-source" accept=".dfinvoice"></label><p role="status" id="invoice-status"></p>';
  form.append(panel);
  const keys = ["issuer", "customer", "docno", "terms", "currency", "note"];
  const read = () => ({
    format: "invoice-v1",
    values: keys.map((k) => $(k).value),
    rows: fields(),
  });
  const status = (s) => ($("invoice-status").textContent = s);
  function copy(d, importing) {
    const ok = (x, len) => typeof x === "string" && x.length <= len;
    if (
      d?.format !== "invoice-v1" ||
      !Array.isArray(d.values) ||
      d.values.length !== 6 ||
      !d.values.every((v, i) => ok(v, $(keys[i]).maxLength)) ||
      !Array.isArray(d.rows) ||
      !d.rows.length ||
      d.rows.length > 10 ||
      !d.rows.every(
        (r) =>
          Array.isArray(r) &&
          r.length === 3 &&
          ok(r[0], 42) &&
          r
            .slice(1)
            .every(
              (x) =>
                ok(x, 16) && /^(?:\d{1,7}(?:\.\d{0,2})?|\.\d{1,2})?$/.test(x),
            ),
      )
    )
      throw Error();
    if (
      !confirm(
        "Replace the current entries with a new invoice? Download or save anything you need first.",
      )
    )
      return;
    const n = d.values[2],
      seq = $("sequence")?.checked;
    const next = n.replace(/\d+$/, (s) =>
      String(BigInt(s) + 1n).padStart(s.length, "0"),
    );
    const number =
      seq && !importing ? n : next !== n && next.length <= 38 ? next : "";
    keys.forEach((k, i) => ($(k).value = d.values[i]));
    $("docno").value = number;
    $("issued").value = new Date(
      Date.now() - new Date().getTimezoneOffset() * 60000,
    )
      .toISOString()
      .slice(0, 10);
    if ($("batch")) $("batch").value = "";
    $("rows").replaceChildren();
    d.rows.forEach(row);
    sum();
    form.dispatchEvent(new Event("input"));
    $("docno").focus();
    status(
      number
        ? "Check the reference number before sending."
        : "Enter a fresh invoice number before sending.",
    );
    document.dispatchEvent(new Event("df-invoice-copy"));
  }
  $("another").onclick = () => {
    try {
      copy(read(), false);
    } catch {
      status("Check your line items first.");
    }
  };
  $("save-source").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(read())], { type: "application/json" }),
    );
    a.download = "invoice.dfinvoice";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  $("use-source").onchange = async (e) => {
    try {
      const f = e.target.files[0];
      if (!f || f.size > 32000) throw Error();
      copy(JSON.parse(await f.text()), true);
    } catch {
      status("Choose a reusable .dfinvoice file saved by Document Forge.");
    }
    e.target.value = "";
  };
}

$("generate").onclick = async () => {
  const btn = $("generate");
  btn.disabled = true;
  form.inert = true;
  try {
    const people = ($("batch")?.value.trim() || $("customer").value.trim())
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const lines = fields(),
      total = sum(),
      code = $("currency").value.toUpperCase(),
      num = $("docno").value,
      seq = $("sequence")?.checked;
    if (
      !people.length ||
      people.length > 25 ||
      people.some((p) => p.length > 38) ||
      !$("issuer").value.trim() ||
      !$("issued").value ||
      !lines.length ||
      lines.some((a) => a.some((x) => !x) || Number(a[1]) <= 0) ||
      !/^[A-Z]{3}$/.test(code) ||
      !Number.isSafeInteger(total) ||
      form.querySelector(":invalid") ||
      (seq && !/^\d{1,10}$/.test(num))
    )
      throw Error(
        "Check names, date, three-letter currency and each entry. Use up to two decimal places, a positive quantity and a numeric reference for automatic numbering.",
      );
    const { PDFDocument, rgb, StandardFonts } = PDFLib,
      doc = await PDFDocument.create(),
      bold = await doc.embedFont(StandardFonts.HelveticaBold),
      plain = await doc.embedFont(StandardFonts.Helvetica);
    const ink = rgb(0.11, 0.18, 0.18),
      tint = rgb(
        ...$("color")
          .value.slice(1)
          .match(/../g)
          .map((c) => parseInt(c, 16) / 255),
      );
    const image = logo ? await doc.embedPng(logo) : null;
    for (const [n, person] of people.entries()) {
      const p = doc.addPage([612, 792]);
      function text(s, x, y, max = 510, size = 11, font = plain, col = ink) {
        s = String(s);
        const scale = Math.min(
          size,
          max / Math.max(1, font.widthOfTextAtSize(s, 1)),
        );
        if (scale < 7) throw Error("Shorten a long entry so it fits the page.");
        p.drawText(s, { x, y, font, size: scale, color: col });
      }
      p.drawRectangle({ x: 0, y: 775, width: 612, height: 17, color: tint });
      text($("custom")?.value.trim() || title, 46, 710, 365, 32, bold, tint);
      if (image)
        p.drawImage(image, { x: 448, y: 691, ...image.scaleToFit(112, 63) });
      text("From", 46, 655, 200, 11, bold);
      text($("issuer").value, 46, 634, 240);
      text(
        time || expense
          ? "Organization"
          : kind === "receipt"
            ? "Received from"
            : "For",
        310,
        655,
        240,
        11,
        bold,
      );
      text(person, 310, 634, 245);
      text(
        $("issued").value +
          "     /     " +
          (seq ? String(Number(num) + n).padStart(num.length, "0") : num),
        46,
        596,
        242,
      );
      text($("terms").value, 310, 596, 245);
      const xs = [46, 298, 375, 466],
        ws = [239, 70, 84, 99];
      function cells(a, y, f) {
        a.forEach((v, i) => text(v, xs[i], y, ws[i], 10, f));
      }
      cells([...headings, code], 549, bold);
      lines.forEach((a, i) => {
        const y = 518 - 29 * i;
        p.drawLine({
          start: { x: 46, y: y + 18 },
          end: { x: 565, y: y + 18 },
          thickness: 0.6,
          color: rgb(0.8, 0.85, 0.82),
        });
        cells([...a, money(amount(a))], y, plain);
      });
      text($("total").textContent, 46, 214, 515, 18, bold, tint);
      const note =
        $("note")
          .value.replace(/\s+/g, " ")
          .match(/.{1,74}(?:\s|$)|.{1,74}/g) || [];
      note.forEach((v, i) => text(v, 46, 164 - i * 17));
    }
    const url = URL.createObjectURL(
        new Blob([await doc.save()], { type: "application/pdf" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = kind + ".pdf";
    a.textContent = "Save PDF again";
    a.className = "dfpreview";
    a.id = "saveagain";
    clearPrepared();
    btn.after(a);
    document.dispatchEvent(new Event("forge-pdf-prepared"));
    a.click();
    if (seq) {
      $("docno").value = String(Number(num) + people.length).padStart(
        num.length,
        "0",
      );
      $("docno").dispatchEvent(new Event("advanced"));
    }
    dirty = false;
    $("result").textContent =
      people.length === 1
        ? "Check your downloaded PDF before sending it."
        : "Check all " + people.length + " pages before sharing.";
  } catch (e) {
    $("result").textContent = e.message.includes("WinAnsi")
      ? "Use Latin characters in this generator."
      : e.message;
  } finally {
    btn.disabled = false;
    form.inert = false;
  }
};
