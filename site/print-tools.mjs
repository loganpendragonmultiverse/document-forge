import * as pdfjs from "./assets/pdf.mjs";
const months =
  "January February March April May June July August September October November December".split(
    " ",
  );
const days = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(
  " ",
);
export function grid(year, month, start) {
  const offset =
    (new Date(Date.UTC(year, month, 1)).getUTCDay() + 7 - start) % 7;
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { offset, count, weeks: Math.ceil((offset + count) / 7) };
}
export async function printable(cfg, only = null) {
  const { PDFDocument, StandardFonts, rgb, PDFName, PDFHexString } =
    window.PDFLib;
  const doc = await PDFDocument.create(),
    form = doc.getForm();
  const normal = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    serif = await doc.embedFont(StandardFonts.TimesRoman);
  const ink = rgb(0.08, 0.21, 0.19),
    muted = rgb(0.28, 0.38, 0.36),
    edge = rgb(0.56, 0.65, 0.62),
    light = rgb(0.934, 0.954, 0.946),
    cream = rgb(0.975, 0.974, 0.956);
  const cal = cfg.calendar;
  const [short, long] = cfg.paper === "a4" ? [595.28, 841.89] : [612, 792];
  const [W, H] = cal ? [long, short] : [short, long],
    w = W - 64;
  const per = cfg.spacing || 18;
  const pages = cal ? cfg.months : Math.ceil(cfg.rows / per);
  doc.setTitle(cal ? "Monthly calendar" : "Sign-in sheet");
  for (let i = 0; i < pages; i++) {
    if (only !== null && i !== only) continue;
    const p = doc.addPage([W, H]);
    function txt(
      s,
      x,
      y,
      size = 10,
      font = normal,
      color = ink,
      max = w,
      center = false,
    ) {
      let fs = Math.min(
        size,
        max / Math.max(0.01, font.widthOfTextAtSize(s, 1)),
      );
      if (fs < 8)
        throw Error("Shorten the event or location so it fits on the sheet.");
      p.drawText(s, {
        x: center ? x + (max - font.widthOfTextAtSize(s, fs)) / 2 : x,
        y: H - y - fs,
        size: fs,
        font,
        color,
      });
    }
    const box = (x, y, width, height, color) =>
      p.drawRectangle({ x, y: H - y - height, width, height, color });
    const rule = (x, y, x2, y2, color = edge) =>
      p.drawLine({
        start: { x, y: H - y },
        end: { x: x2, y: H - y2 },
        color,
        thickness: 0.65,
      });
    function blank(id, name, x, y, width, height, multi = false) {
      const field = form.createTextField(id);
      if (multi) field.enableMultiline();
      field.addToPage(p, {
        x,
        y: H - y - height,
        width,
        height,
        borderWidth: 0,
        backgroundColor: undefined,
        borderColor: undefined,
        font: normal,
        textColor: ink,
      });
      field.setFontSize(multi ? 9 : 10);
      for (const a of [field.acroField, ...field.acroField.getWidgets()])
        a.dict.set(PDFName.of("TU"), PDFHexString.fromText(name));
    }
    box(32, 26, w, 2.5, ink);
    if (cal) {
      const m = (cfg.month + i) % 12,
        yr = cfg.year + Math.floor((cfg.month + i) / 12);
      const { offset, count, weeks } = grid(yr, m, cfg.start);
      txt(months[m], 32, 37, 32, serif);
      txt(String(yr), W - 95, 40, 23, bold, ink, 63, true);
      const cw = w / 7,
        y = 105,
        rh = (H - y - 73) / weeks;
      box(32, 81, w, 24, light);
      for (let j = 0; j < 7; j++) {
        const d = (j + cfg.start) % 7;
        txt(days[d], 32 + cw * j, 87, 10, bold, ink, cw, true);
        if (cfg.shade && (d === 0 || d === 6))
          box(32 + cw * j, y, cw, rh * weeks, cream);
      }
      for (let row = 0; row <= weeks; row++)
        rule(32, y + rh * row, W - 32, y + rh * row);
      for (let j = 0; j <= 7; j++)
        rule(32 + cw * j, y, 32 + cw * j, y + rh * weeks);
      for (let d = 1; d <= count; d++) {
        const cell = offset + d - 1,
          x = 32 + cw * (cell % 7),
          top = y + rh * Math.floor(cell / 7);
        txt(String(d), x + 6, top + 4, 12, bold);
        blank(
          "day_" + yr + "_" + (m + 1) + "_" + d,
          months[m] + " " + d + ", " + yr,
          x + 4,
          top + 20,
          cw - 8,
          rh - 24,
          true,
        );
      }
      txt("NOTES", 32, H - 58, 9, bold, muted);
      blank(
        "notes_" + i,
        "Notes for " + months[m] + " " + yr,
        82,
        H - 62,
        w - 50,
        33,
        true,
      );
      rule(32, H - 27, W - 32, H - 27);
    } else {
      txt("Sign-in sheet", 32, 36, 29, serif);
      txt(
        "Page " + (i + 1) + " of " + pages,
        W - 117,
        48,
        10,
        bold,
        muted,
        85,
        true,
      );
      const meta = (name, value, x, width) => {
        txt(name, x, 84, 9, bold, muted);
        if (value) txt(value, x, 99, 13, normal, ink, width);
        else blank("meta_" + i + "_" + name, name, x, 96, width, 20);
        rule(x, 118, x + width, 118);
      };
      meta("EVENT", cfg.event, 32, w * 0.42);
      meta("DATE", cfg.date, 32 + w * 0.45, w * 0.21);
      meta("LOCATION", cfg.room, 32 + w * 0.69, w * 0.31);
      const cols = [["#", 0.29], ["Name", 2.1], ...cfg.columns];
      const sum = cols.reduce((s, c) => s + c[1], 0),
        rh = (H - 204) / per,
        n = Math.min(per, cfg.rows - i * per);
      box(32, 140, w, 26, light);
      for (let j = 0; j <= n; j++) rule(32, 166 + j * rh, W - 32, 166 + j * rh);
      let x = 32;
      for (const [k, [title, ratio]] of cols.entries()) {
        const cw = (w * ratio) / sum;
        txt(title, x, 147, 10, bold, ink, cw, true);
        rule(x, 166, x, 166 + rh * n);
        for (let j = 0; j < n; j++) {
          const top = 166 + j * rh,
            num = i * per + j + 1;
          if (k === 0)
            txt(String(num), x, top + (rh - 9) / 2, 9, normal, muted, cw, true);
          else
            blank(
              "row_" + num + "_" + k,
              title + " " + num,
              x + 2,
              top + 2,
              cw - 4,
              rh - 4,
            );
        }
        x += cw;
      }
      rule(W - 32, 166, W - 32, 166 + rh * n);
    }
  }
  form.updateFieldAppearances(normal);
  return { data: await doc.save(), pages };
}
export async function openSmart(key, open) {
  const calendar = key === "printable-calendar",
    ws = document.getElementById("workspace");
  const area = document.createElement("div");
  area.id = "smart-area";
  area.className = "wrap smart-area paper-tool";
  const $ = (id) => area.querySelector("#" + id);
  const now = new Date();
  const settings = calendar
    ? '<div class="smart-head"><label>First month<select id="month"></select></label><label>Year<input id="year" type="number" min="1900" max="9998" required></label><label>Months<select id="span"></select></label><label>Week starts on<select id="start"><option value="0">Sunday</option><option value="1">Monday</option></select></label></div><label class="pick"><input type="checkbox" id="shade" checked>Shade weekends</label>'
    : '<label>Event (optional)<input id="event" maxlength="46" placeholder="Community meeting"></label><div class="smart-head"><label>Date (optional)<input type="date" id="date"></label><label>Location (optional)<input id="room" maxlength="32"></label><label>People<input id="people" min="1" max="100" value="18" type="number" required></label><label>Rows per page<select id="spacing"><option value="12">12 · Wide</option><option value="18" selected>18 · Standard</option><option value="24">24 · Compact</option></select></label></div><fieldset id="columns"><legend>Columns beside each name</legend></fieldset>';
  area.innerHTML =
    '<a href="generators.html">← Create a document</a><h1>' +
    (calendar ? "Printable calendar" : "Sign-in sheet") +
    '</h1><div class="paper-grid"><form id="paper-form" autocomplete="off">' +
    settings +
    '<label>Paper size<select id="paper"><option value="letter">US Letter</option><option value="a4">A4</option></select></label><p id="paper-warning" role="alert"></p><div class="dfrow"><button type="submit" class="dfbtn">Download PDF</button><button type="button" id="edit-paper">Open in editor</button></div><p>' +
    (calendar
      ? "Each month gets its own landscape page. Type inside the dates in the editor or print a blank copy."
      : "Leave the event details blank to write them in later. Only ask people for information you need.") +
    '</p></form><section aria-label="PDF preview"><div class="paper-nav"><button id="back">← Back</button><span role="status" id="paper-count"></span><button id="forward">Next →</button></div><canvas id="proof" role="img"></canvas></section></div>';
  ws.before(area);
  ws.hidden = true;
  const choices = [
    ["Time in", 0.8],
    ["Time out", 0.8],
    ["Initials", 0.72],
    ["Signature", 1.75],
    ["Email", 2.2],
    ["Phone", 1.5],
  ];
  if (calendar) {
    months.forEach((m, i) => $("month").add(new Option(m, String(i))));
    $("year").value = now.getFullYear();
    $("month").value = now.getMonth();
    for (let i = 1; i <= 12; i++)
      $("span").add(new Option(i === 1 ? "1 month" : i + " months", i));
  } else
    for (const [i, [label]] of choices.entries()) {
      const l = document.createElement("label"),
        input = document.createElement("input");
      input.type = "checkbox";
      input.value = i;
      input.checked = i === 0 || i === 3;
      l.className = "pick";
      l.append(input, label);
      $("columns").append(l);
    }
  const form = $("paper-form"),
    canvas = $("proof"),
    warn = $("paper-warning");
  let index = 0,
    version = 0,
    timer;
  function config() {
    const val = (k) => $(k).value.trim(),
      num = (k) => Number(val(k));
    const opts = { calendar, paper: val("paper") };
    if (!form.checkValidity())
      throw Error(
        calendar
          ? "Enter a year from 1900 through 9998."
          : "Choose between 1 and 100 people.",
      );
    if (calendar)
      return {
        ...opts,
        year: num("year"),
        month: num("month"),
        months: num("span"),
        start: num("start"),
        shade: $("shade").checked,
      };
    const columns = [...form.querySelectorAll("input:checked")].map(
      (x) => choices[x.value],
    );
    if (columns.length > 3)
      throw Error(
        "Choose up to three extra columns to leave enough writing space.",
      );
    return {
      ...opts,
      event: val("event"),
      date: val("date"),
      room: val("room"),
      rows: num("people"),
      spacing: num("spacing"),
      columns,
    };
  }
  const message = (e) =>
    /WinAnsi/.test(e.message)
      ? "Leave that heading blank and add the text in the editor."
      : e.message;
  function refresh(page = 0) {
    const ticket = ++version;
    clearTimeout(timer);
    index = page;
    warn.textContent = "";
    $("back").disabled = $("forward").disabled = true;
    $("paper-count").textContent = "Preparing preview…";
    timer = setTimeout(async () => {
      let task;
      try {
        const cfg = config(),
          { data, pages } = await printable(cfg, page);
        if (ticket !== version) return;
        task = pdfjs.getDocument({
          data,
          isEvalSupported: false,
          enableXfa: false,
          standardFontDataUrl: new URL(
            "./assets/standard_fonts/",
            import.meta.url,
          ).href,
        });
        const doc = await task.promise,
          p = await doc.getPage(1),
          view = p.getViewport({ scale: 1.6 });
        const temp = document.createElement("canvas");
        temp.width = view.width;
        temp.height = view.height;
        await p.render({ canvasContext: temp.getContext("2d"), viewport: view })
          .promise;
        if (ticket !== version) return;
        canvas.width = temp.width;
        canvas.height = temp.height;
        canvas.getContext("2d").drawImage(temp, 0, 0);
        canvas.hidden = false;
        const desc = calendar
          ? months[(cfg.month + page) % 12] +
            " " +
            (cfg.year + Math.floor((cfg.month + page) / 12))
          : "Sign-in sheet";
        canvas.setAttribute("aria-label", desc + " preview");
        $("paper-count").textContent =
          desc + " · " + (page + 1) + " / " + pages;
        $("back").disabled = !page;
        $("forward").disabled = page + 1 >= pages;
      } catch (e) {
        if (ticket === version) {
          warn.textContent = message(e);
          canvas.hidden = true;
          $("paper-count").textContent = "Check settings";
        }
      } finally {
        if (task) await task.destroy();
      }
    }, 130);
  }
  async function build(edit) {
    if (!form.reportValidity()) return;
    const buttons = [...form.querySelectorAll("button")];
    buttons.forEach((b) => (b.disabled = true));
    try {
      warn.textContent = "";
      const cfg = config(),
        { data } = await printable(cfg);
      const name = calendar
        ? "calendar-" +
          cfg.year +
          "-" +
          String(cfg.month + 1).padStart(2, "0") +
          ".pdf"
        : "sign-in-sheet.pdf";
      const file = new File([data], name, { type: "application/pdf" });
      if (edit) {
        area.hidden = true;
        ws.hidden = false;
        if (!(await open(file)))
          throw Error(
            "The editor couldn’t open this copy. Try downloading the PDF.",
          );
        version++;
        clearTimeout(timer);
        area.remove();
        document.dispatchEvent(new Event("df-smart-ready"));
      } else {
        const a = document.createElement("a");
        a.download = name;
        a.href = URL.createObjectURL(file);
        area.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        document.dispatchEvent(new Event("forge-pdf-prepared"));
      }
    } catch (e) {
      ws.hidden = true;
      area.hidden = false;
      warn.textContent = message(e);
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  form.oninput = () => refresh();
  $("back").onclick = () => refresh(index - 1);
  $("forward").onclick = () => refresh(index + 1);
  form.onsubmit = (e) => {
    e.preventDefault();
    build(false);
  };
  $("edit-paper").onclick = () => build(true);
  refresh();
  window.scrollTo(0, 0);
}
