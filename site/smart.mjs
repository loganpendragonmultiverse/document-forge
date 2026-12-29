import { catalog } from "./smart-catalog.mjs?v=45c";
const get = (id) => document.getElementById(id);
const cols = {
  i: "tnn",
  h: "tnn",
  b: "tnn",
  c: "thhn",
  d: "tnn",
  s: "tdd",
  a: "ttt",
  x: "ttt",
  m: "tn",
  v: "tnn",
  l: "tn",
  q: "tnn",
  t: "thh",
  r: "nn",
};
const cash = "ihbmvr";
const calculated = {
  i: "Amount",
  h: "Balance",
  b: "Change",
  c: "Hours",
  d: "Miles",
  s: "Days",
  v: "Total",
  q: "Short",
  t: "Duration",
  x: "Done",
};
function amount(x) {
  if (!Number.isSafeInteger(x) || Math.abs(x) > 99999999999)
    throw Error("Please use smaller amounts.");
  return (x / 100).toFixed(2);
}
function fixed(v) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(v))
    throw Error("Enter nonnegative numbers with up to two decimal places.");
  return Math.round(Number(v) * 100);
}
function multiply(a, b) {
  return Number((BigInt(a) * BigInt(b) + 50n) / 100n);
}
function clock(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function duration(m) {
  return Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
}
export function totals(mode, lines, rate = "0") {
  let sum = 0,
    left = 0,
    right = 0,
    count = 0;
  const results = lines.map((r) => {
    if (mode === "a") return "";
    if (mode === "x") {
      if (r[3]) count++;
      return "";
    }
    if (mode === "c" || mode === "t") {
      const from = clock(r[1]),
        end = clock(r[2]),
        pause = Number(r[3] || 0);
      const time = end - from + (end < from ? 1440 : 0) - pause;
      if (
        !Number.isInteger(time) ||
        !Number.isInteger(pause) ||
        time < 0 ||
        pause < 0
      )
        throw Error(
          "Check start, end and break minutes. A break cannot be longer than the shift.",
        );
      sum += time;
      return duration(time);
    }
    if (mode === "s") {
      const days = 1 + (Date.parse(r[2]) - Date.parse(r[1])) / 86400000;
      if (!Number.isInteger(days) || days < 1)
        throw Error("Choose an end date on or after the first day.");
      sum += days;
      return String(days);
    }
    if (mode === "r") {
      left = fixed(r[0]);
      right = fixed(r[1]);
      sum = left - right;
      return "";
    }
    const a = fixed(r[1]),
      b = r[2] ? fixed(r[2]) : 0;
    if (mode === "d" && (!rate || !/^\d{1,6}(\.\d{1,3})?$/.test(rate)))
      throw Error("Enter a rate with up to three decimal places.");
    if (mode === "d" && b < a)
      throw Error("End mileage must be at least the starting mileage.");
    let n =
      mode === "i"
        ? multiply(a, b)
        : mode === "h"
          ? a - b
          : mode === "b" || mode === "d"
            ? b - a
            : mode === "q"
              ? Math.max(0, b - a)
              : mode === "v"
                ? a + b
                : a;
    left += a;
    right += b;
    sum += n;
    return calculated[mode] ? amount(n) : "";
  });
  let summary = "";
  switch (mode) {
    case "c":
    case "t":
      summary = "Total time   " + duration(sum);
      break;
    case "s":
      summary = sum + " calendar days across entries";
      break;
    case "x":
      summary = count + " of " + lines.length + " checked";
      break;
    case "a":
      summary = lines.length + " assignments";
      break;
    case "l":
      summary = amount(sum) + " hours";
      break;
    case "v":
      summary =
        "Lowest combined cost   " +
        amount(Math.min(...results.map((x) => Math.round(+x * 100))));
      break;
    case "d":
      summary =
        amount(sum) +
        " miles   /   " +
        rate +
        " per mile   /   Total " +
        amount(
          Number(
            (BigInt(sum) * BigInt(Math.round(Number(rate) * 1000)) + 500n) /
              1000n,
          ),
        );
      break;
    case "h":
    case "b":
      summary =
        amount(left) +
        "   /   " +
        amount(right) +
        "   /   " +
        calculated[mode] +
        " " +
        amount(sum);
      break;
    case "r":
      summary = (sum < 0 ? "Credit   " : "Balance   ") + amount(Math.abs(sum));
      break;
    case "q":
      summary = results.filter((v) => +v > 0).length + " items below target";
      break;
    case "i":
    case "m":
      summary = "Total   " + amount(sum);
      break;
  }
  return { summary, results };
}
const day = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export async function makePdf(t, answers) {
  const {
    PDFDocument,
    StandardFonts,
    rgb,
    PDFName,
    PDFHexString,
    layoutMultilineText,
  } = window.PDFLib;
  const doc = await PDFDocument.create(),
    form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    serif = await doc.embedFont(StandardFonts.TimesRomanBold);
  const green = rgb(0.07, 0.29, 0.25),
    black = rgb(0.1, 0.18, 0.19),
    white = rgb(1, 1, 1),
    gray = rgb(0.54, 0.66, 0.61),
    light = rgb(0.92, 0.96, 0.94);
  let p,
    num = 0;
  const { mode, title, head, cols: labels } = t;
  doc.setTitle(title);
  doc.setAuthor("Document Forge");
  const { lines, headers, text, summary, results } = answers;
  const symbol = answers.currency || "";
  const box = (x, y, w, h, color) =>
    p.drawRectangle({ x, y: 792 - y - h, width: w, height: h, color });
  function label(s, x, y, w, size = 10, f = bold, color = green) {
    size = Math.min(size, w / Math.max(0.01, f.widthOfTextAtSize(s, 1)));
    if (size < 6.7)
      throw Error("Shorten the heading “" + s + "” so it fits the form.");
    p.drawText(s, { x, y: 792 - y - size, font: f, size, color });
  }
  function field(name, v, x, y, w, h, multi = false, check = false) {
    const id = "smart_" + ++num,
      el = check ? form.createCheckBox(id) : form.createTextField(id);
    if (multi) el.enableMultiline();
    if (!check) {
      const size = 10;
      if (multi) {
        const l = layoutMultilineText(v, {
          font,
          fontSize: size,
          bounds: { x: 0, y: 0, width: w - 6, height: h - 6 },
        });
        if (
          l.lineHeight * l.lines.length > h - 4 ||
          l.lines.some((o) => o.width > w - 6)
        )
          throw Error(
            "Shorten the entry for " + name + " so the last line fits.",
          );
      } else if (font.widthOfTextAtSize(v, size) > w - 6)
        throw Error("Shorten the entry for " + name + " so it fits.");
      el.setText(v);
    } else if (v) el.check();
    el.addToPage(p, {
      x: x + 0.5,
      y: 792 - y - h + 0.5,
      width: w - 1,
      height: h - 1,
      borderColor: gray,
      borderWidth: 0.65,
      backgroundColor: white,
      textColor: black,
      font,
    });
    if (!check) el.setFontSize(10);
    for (const a of [el.acroField, ...el.acroField.getWidgets()])
      a.dict.set(PDFName.of("TU"), PDFHexString.fromText(name));
  }
  function start(page, total) {
    p = doc.addPage([612, 792]);
    box(38, 32, 536, 3, green);
    label("DOCUMENT FORGE     /     " + t.group.toUpperCase(), 38, 47, 390, 9);
    field("Document date", answers.date, 468, 39, 105, 22);
    label(title, 38, 66, 530, 25, serif, black);
    head.forEach((n, j) => {
      const x = 38 + 274 * (j % 2),
        y = 110 + 52 * Math.floor(j / 2);
      label(n, x, y, 262, 9);
      field(n, headers[j], x, y + 13, 262, 27);
    });
    label("Document Forge", 38, 755, 196, 9);
    label(page + " of " + total, 520, 755, 55, 9);
  }
  function note(y = 644, h = 70) {
    label(t.end, 38, y, 532, 10);
    field(t.end, answers.note, 38, y + 16, 536, h, true);
  }
  if (mode === "p" || mode === "n") {
    start(1, 1);
    const step = mode === "n" ? 95 : 106;
    labels.forEach((n, j) => {
      const y = 220 + j * step;
      label(n, 38, y, 532);
      field(n, text[j], 38, y + 16, 536, step - 27, true);
    });
    note(220 + 4 * step, mode === "n" ? 48 : 65);
    if (mode === "n") {
      box(38, 712, 360, 1, gray);
      label("Signature", 38, 718, 150, 9);
      box(421, 712, 153, 1, gray);
      label("Date", 421, 718, 100, 9);
    }
  } else if (mode === "r") {
    start(1, 1);
    labels.forEach((n, j) => {
      const y = 243 + 72 * j;
      label(n, 38, y, 257, 12);
      field(n, lines[0][j], 298, y - 9, 276, 37);
    });
    box(38, 386, 536, 52, light);
    field("Balance", symbol + "   " + summary, 50, 394, 508, 35);
    note(470, 115);
    box(38, 668, 335, 1, gray);
    label("Received by / signature", 38, 678, 340, 10);
    box(400, 668, 174, 1, gray);
    label("Date", 400, 678, 157);
  } else {
    const names = calculated[mode] ? [...labels, calculated[mode]] : labels;
    const ratios =
      mode === "c"
        ? [1.3, 1, 1, 1, 1]
        : mode === "x"
          ? [1.55, 1.25, 1, 0.45]
          : mode === "a"
            ? [2, 1.2, 1]
            : names.length === 4
              ? [1.8, 1, 1, 1]
              : [2, 1];
    const widths = ratios.map(
      (w) => (536 * w) / ratios.reduce((a, b) => a + b),
    );
    const pages = Math.ceil(lines.length / 8);
    for (let page = 0; page < pages; page++) {
      start(page + 1, pages);
      box(38, 224, 536, 25, green);
      let x = 38;
      names.forEach((n, j) => {
        label(n, x + 5, 231, widths[j] - 9, 9, bold, white);
        x += widths[j];
      });
      lines.slice(page * 8, page * 8 + 8).forEach((r, j) => {
        x = 38;
        const idx = page * 8 + j,
          y = 252 + j * 39;
        names.forEach((n, k) => {
          const w = widths[k] - 2;
          if (k === labels.length && mode !== "x") {
            field(n + " " + (idx + 1), results[idx], x, y, w, 36);
          } else if (mode === "x" && k === 3)
            field(
              "Done " + (idx + 1),
              r[k],
              x + (w - 15) / 2,
              y + 10,
              15,
              15,
              false,
              true,
            );
          else
            field(
              n + " " + (idx + 1),
              r[k],
              x,
              y,
              w,
              36,
              k === 0 || mode === "a" || mode === "x",
            );
          x += widths[k];
        });
      });
      if (page === pages - 1) {
        box(38, 573, 536, 46, light);
        field(
          "Summary",
          (symbol ? symbol + "   " : "") + summary,
          49,
          580,
          512,
          32,
        );
        note();
      } else
        label(
          "Continued on the next page. Totals appear on the last page.",
          38,
          606,
          536,
          10,
        );
    }
  }
  form.updateFieldAppearances(font);
  return new File([await doc.save()], t.key + ".pdf", {
    type: "application/pdf",
  });
}
function input(name, type = "text", value = "") {
  const l = document.createElement("label"),
    el = document.createElement(type === "textarea" ? "textarea" : "input");
  l.append(name, el);
  if (type !== "textarea") el.type = type;
  if (type === "number") {
    el.min = 0;
    el.max = 99999999;
    el.step = ".01";
  }
  if (type === "text" || type === "textarea") el.dir = "auto";
  el.autocomplete = "off";
  el.value = value;
  el.maxLength = type === "textarea" ? 430 : 90;
  return l;
}
export async function openSmart(key, open) {
  const built = key === "builder",
    t = catalog.find((t) => t.key === key);
  if (!built && !t) return;
  const area = document.createElement("div");
  area.className = "wrap smart-area";
  area.id = "smart-area";
  const ws = get("workspace");
  ws.before(area);
  ws.hidden = true;
  function show(template) {
    const { title, head, cols: labels, mode } = template;
    const story = mode === "n" || mode === "p",
      fixedRow = mode === "r";
    area.innerHTML =
      '<a href="smart-templates.html">← Smart Templates</a><h1></h1><p id="smart-hint"></p><form id="smart-form"><div class="smart-head"></div><h2>Details</h2><div id="smart-rows"></div><div class="dfrow"><button id="add-row" type="button">+ Add row</button><output id="sum"></output></div><div id="ending"></div><p id="smart-warning" role="alert"></p><button id="make-smart" class="dfbtn">Open in PDF editor →</button><p>Your answers stay in this tab. Check the figures here. If you change amounts after opening the PDF, edit the totals too.</p></form>';
    area.querySelector("h1").textContent = title;
    get("smart-hint").textContent =
      template.tip ||
      "Check the labels and fill in the details for your document.";
    const form = get("smart-form"),
      top = form.querySelector(".smart-head");
    const dates = input("Document date", "date", day());
    top.append(dates);
    const headers = head.map((n) => input(n));
    top.append(...headers);
    const currency = input("Currency code", "text", "USD"),
      rate = input("Rate per mile", "number");
    if (cash.includes(mode) || mode === "d") {
      top.append(currency);
      currency.lastChild.maxLength = 3;
      currency.lastChild.pattern = "[A-Za-z]{3}";
      currency.lastChild.required = true;
    }
    if (mode === "d") {
      top.append(rate);
      rate.lastChild.required = true;
      rate.lastChild.step = ".001";
    }
    const notes = input(template.end, "textarea");
    get("ending").append(notes);
    const rows = get("smart-rows"),
      add = get("add-row");
    const val = (l) => l.lastChild.value.trim();
    function row(start = "") {
      const r = document.createElement("div");
      r.className = "smart-line";
      if (story) r.classList.add("questions");
      const types = { n: "number", t: "text", h: "time", d: "date" };
      labels.forEach((name, j) => {
        const l = input(
          name,
          story ? "textarea" : types[cols[mode][j]],
          j === 0 ? start : "",
        );
        if (mode === "c" && j === 3) {
          l.lastChild.step = 1;
          l.lastChild.max = 1439;
        }
        r.append(l);
      });
      if (mode === "x") r.append(input("Done", "checkbox"));
      if (!fixedRow && !story) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = "Remove";
        b.setAttribute(
          "aria-label",
          "Remove row " + (rows.children.length + 1),
        );
        b.onclick = () => {
          if (rows.children.length > 1) r.remove();
          else
            r.querySelectorAll("input").forEach((i) => {
              i.value = "";
              i.checked = false;
            });
          update();
        };
        r.append(b);
      }
      rows.append(r);
    }
    function answers() {
      const o = {
        date: val(dates),
        headers: headers.map(val),
        note: val(notes),
        currency: currency.isConnected ? val(currency).toUpperCase() : "",
      };
      if (story) {
        o.text = [...rows.querySelectorAll("textarea")].map((x) =>
          x.value.trim(),
        );
        return o;
      }
      const lines = [];
      for (const r of rows.children) {
        const a = [...r.querySelectorAll("input")].map((i) =>
          i.type === "checkbox" ? i.checked : i.value.trim(),
        );
        if (!a.some(Boolean) || (mode === "c" && a.slice(1).every((x) => !x)))
          continue;
        if (mode === "x" && !a[0])
          throw Error("Enter the item or remove its row.");
        if (mode === "c" && !a[3]) a[3] = "0";
        if (a.some((v) => v === "") && !["a", "x"].includes(mode))
          throw Error("Finish each row you started or remove it.");
        lines.push(a);
      }
      if (!lines.length)
        throw Error("Enter at least one row to prepare this document.");
      return { ...o, lines, ...totals(mode, lines, val(rate)) };
    }
    function update() {
      get("smart-warning").textContent = "";
      rows
        .querySelectorAll("button")
        .forEach((b, i) =>
          b.setAttribute("aria-label", "Remove row " + (i + 1)),
        );
      add.disabled = rows.children.length >= 24;
      try {
        get("sum").textContent = answers().summary || "";
      } catch {
        get("sum").textContent = "";
      }
    }
    if (
      template.key === "weekly-timesheet-template" ||
      template.key === "biweekly-timesheet"
    ) {
      const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      for (let n = 0; n < (template.key === "biweekly-timesheet" ? 2 : 1); n++)
        for (const d of days) row(n ? d + " 2" : d);
    } else row();
    const packs = {
      "travel-packing-list": [
        [
          "Weekend away",
          [
            "ID and tickets",
            "Wallet",
            "House keys",
            "Phone charger",
            "Change of clothes",
            "Toiletries",
          ],
        ],
        [
          "Work trip",
          [
            "Laptop and charger",
            "Travel adapter",
            "Meeting notes",
            "Work badge",
            "Headphones",
          ],
        ],
        [
          "Family trip",
          [
            "Spare outfit",
            "Snacks",
            "Water bottles",
            "Comfort item",
            "Travel games",
          ],
        ],
      ],
      "home-inspection-checklist": [
        [
          "Room walkthrough",
          [
            "Entry and locks",
            "Windows",
            "Floors and walls",
            "Ceilings",
            "Lights and outlets",
            "Doors",
          ],
        ],
        [
          "Kitchen and bath",
          [
            "Faucets",
            "Drainage",
            "Under sinks",
            "Countertops",
            "Cabinet doors",
            "Vent fans",
          ],
        ],
        [
          "Outside",
          [
            "Walkways",
            "Gutters",
            "Exterior walls",
            "Window trim",
            "Fence and gates",
          ],
        ],
      ],
    };
    if (packs[template.key]) {
      const opts = document.createElement("div"),
        note = document.createElement("p");
      opts.id = "starter-options";
      note.id = "starter-note";
      note.setAttribute("role", "status");
      note.textContent =
        "Start with your own list or add a group below. You can change or remove any row.";
      rows.before(note, opts);
      for (const [label, items] of packs[template.key]) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = "+ " + label;
        b.onclick = () => {
          const existing = [...rows.children].map((r) =>
            r.querySelector("input").value.trim().toLowerCase(),
          );
          const todo = items.filter((s) => !existing.includes(s.toLowerCase()));
          const empty = [...rows.children].filter((r) =>
            [...r.querySelectorAll("input")].every((i) =>
              i.type === "checkbox" ? !i.checked : !i.value,
            ),
          );
          if (rows.children.length + todo.length - empty.length > 24) {
            note.textContent =
              "This page holds 24 entries. Remove a row or start a second list.";
            return;
          }
          for (const item of todo) {
            const blank = empty.shift();
            if (blank) blank.querySelector("input").value = item;
            else row(item);
          }
          update();
          note.textContent = todo.length
            ? todo.length + " items added. Check the list before you print."
            : "These items are already on your list.";
        };
        opts.append(b);
      }
    }
    if (mode === "x") {
      rows.addEventListener("change", (e) => {
        if (
          e.target.type === "checkbox" &&
          e.target.checked &&
          !e.target.closest(".smart-line").querySelector("input").value.trim()
        )
          get("smart-warning").textContent =
            "Name the item before checking it off.";
      });
    }
    add.hidden = story || fixedRow;
    add.onclick = () => {
      row();
      update();
      rows.lastChild.querySelector("input").focus();
    };
    form.oninput = update;
    form.onsubmit = async (e) => {
      e.preventDefault();
      get("make-smart").disabled = true;
      try {
        const a = answers();
        if (![...a.headers, ...(a.text || [])].some(Boolean))
          throw Error("Enter a name or reference for this document.");
        const file = await makePdf(template, a);
        area.hidden = true;
        ws.hidden = false;
        const ok = await open(file);
        if (!ok) {
          area.hidden = false;
          ws.hidden = true;
          throw Error(
            "The editor could not open this copy. Check your entries and try again.",
          );
        }
        document.dispatchEvent(new Event("df-smart-ready"));
        area.remove();
      } catch (err) {
        get("smart-warning").textContent = /WinAnsi/.test(err.message)
          ? "Use Latin characters here. You can add other text in the editor."
          : err.message;
        get("make-smart").disabled = false;
      }
    };
    window.scrollTo(0, 0);
  }
  if (built) {
    try {
      const mod = await import("./builder.mjs");
      mod.designer(area, show);
    } catch {
      area.textContent =
        "The template builder could not start. Reload this page and try again.";
    }
    window.scrollTo(0, 0);
  } else show(t);
}
