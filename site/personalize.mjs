// The editor only accepts keys in its template allowlist. User labels stay in memory.
export async function personalize(slug) {
  const request = await fetch("./assets/proofs/" + slug + ".json?v=46a");
  if (!request.ok) throw Error("Missing layout");
  const spec = await request.json();
  const dialog = document.createElement("dialog");
  dialog.id = "personalize";
  dialog.setAttribute("aria-labelledby", "custom-title");
  dialog.innerHTML =
    '<form><h2 id="custom-title">Make this form your own</h2><p>Change the title and any headings. Repeated headings change together. Leave a box alone to keep its original wording.</p><div id="renames"></div><p role="alert"></p><div class="dfrow"><button class="dfbtn" type="submit">Use my changes</button><button type="button">Keep original</button></div></form>';
  document.body.append(dialog);
  const inputs = new Map();
  for (const [type, , , label, , , , , editable] of spec.drawing) {
    if (type !== "t" || !editable || inputs.has(label)) continue;
    const l = document.createElement("label"),
      input = document.createElement("input");
    input.value = label;
    input.maxLength = 85;
    input.required = true;
    input.autocomplete = "off";
    l.append(label, input);
    dialog.querySelector("#renames").append(l);
    inputs.set(label, input);
  }
  const get = (s) => inputs.get(s)?.value.trim() || s;
  async function build() {
    const { PDFDocument, StandardFonts, rgb, PDFName, PDFHexString } =
      window.PDFLib;
    const doc = await PDFDocument.create(),
      p = doc.addPage([612, 792]),
      form = doc.getForm();
    const fonts = {};
    for (const id of ["Helvetica", "Helvetica-Bold", "Times-Bold"])
      fonts[id] = await doc.embedFont(id);
    const color = (hex) =>
      rgb(
        ...hex
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16) / 255),
      );
    const fail = (s, msg) => {
      inputs.get(s)?.focus();
      throw Error(msg);
    };
    for (const row of spec.drawing) {
      if (row[0] === "r") {
        const [, x, y, width, height, bg] = row;
        p.drawRectangle({
          x,
          y: 792 - y - height,
          width,
          height,
          color: color(bg),
        });
      } else {
        const [, x, y, label, w, z, fontid, col, editable] = row;
        const text = editable
            ? get(label)
            : label.startsWith("Document Forge    /    ")
              ? "Document Forge"
              : label,
          font = fonts[fontid];
        let size;
        try {
          size = Math.min(z, w / font.widthOfTextAtSize(text, 1));
        } catch {
          fail(label, "Use Latin characters in the headings.");
        }
        if (size < 6.45)
          fail(label, "Shorten the heading for “" + label + "” so it fits.");
        p.drawText(text, {
          x,
          y: 792 - y - size,
          font,
          size,
          color: color(col),
        });
      }
    }
    spec.fields.forEach(([name, x, y, w, h, check, multi], j) => {
      const key = "entry_" + (j + 1);
      const f = check ? form.createCheckBox(key) : form.createTextField(key);
      const alt = name.split(" / ").map(get).join(" / ");
      f.acroField.dict.set(PDFName.of("TU"), PDFHexString.fromText(alt));
      if (multi) f.enableMultiline();
      f.addToPage(p, {
        x: x + 0.3,
        y: 792 - y - h + 0.3,
        width: w - 0.6,
        height: h - 0.6,
        borderColor: color("#88a29b"),
        borderWidth: 0.6,
        backgroundColor: rgb(1, 1, 1),
        font: fonts.Helvetica,
      });
      for (const widget of f.acroField.getWidgets())
        widget.dict.set(PDFName.of("TU"), PDFHexString.fromText(alt));
      if (!check) f.setFontSize(10);
    });
    doc.setTitle(get(spec.title));
    doc.setAuthor("Document Forge");
    return new Blob([await doc.save()], { type: "application/pdf" });
  }
  return new Promise((resolve) => {
    let finished = false;
    const finish = (blob) => {
      if (finished) return;
      finished = true;
      dialog.close();
      dialog.remove();
      resolve(blob);
    };
    dialog.oncancel = (e) => {
      e.preventDefault();
      finish(null);
    };
    dialog.querySelector("[type=button]").onclick = () => finish(null);
    dialog.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = dialog.querySelector("[type=submit]");
      btn.disabled = true;
      try {
        finish(await build());
        document.dispatchEvent(new Event("df-customized"));
      } catch (err) {
        dialog.querySelector("[role=alert]").textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    };
    dialog.showModal();
  });
}
