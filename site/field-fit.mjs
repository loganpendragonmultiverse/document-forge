// Measure once per widget. Keep the original point size whenever it fits.
const cache = new WeakMap();
function nativeText(font, s) {
  if (!cache.has(font)) cache.set(font, new Set(font.getCharacterSet()));
  const points = cache.get(font);
  return [...s].every(
    (c) => c === "\n" || c === "\r" || points.has(c.codePointAt(0)),
  );
}
function localLines(text, size, width, multi) {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = size + "px sans-serif";
  const lines = [];
  for (const line of text.split(/\r\n?|\n/)) {
    if (!multi) {
      lines.push(line);
      continue;
    }
    let row = "";
    const units =
      typeof Intl.Segmenter === "function"
        ? [
            ...new Intl.Segmenter(undefined, {
              granularity: "grapheme",
            }).segment(line),
          ].map((x) => x.segment)
        : [...line];
    for (const unit of units) {
      if (row && ctx.measureText(row + unit).width > width) {
        lines.push(row);
        row = "";
      }
      row += unit;
    }
    lines.push(row);
  }
  return {
    lines,
    width: Math.max(...lines.map((x) => ctx.measureText(x).width)),
    height: lines.length * size * 1.42,
  };
}
export function measureEntry(f, font, value, lib) {
  const text = String(value),
    image = !nativeText(font, text);
  const widgets = f.acroField.getWidgets();
  const boxes = widgets.map((w) => {
    const r = w.getRectangle(),
      pad = 2 + (w.getBorderStyle()?.getWidth() || 0) * 2;
    const da =
      w.getDefaultAppearance() || f.acroField.getDefaultAppearance() || "";
    const base = Number([...da.matchAll(/([\d.]+)\s+Tf/g)].at(-1)?.[1]) || 12;
    return { w, r, base, width: r.width - pad, height: r.height - pad };
  });
  let risk = false,
    smaller = false;
  for (const b of boxes) {
    const { width, height, base } = b;
    let size = base,
      ok = false;
    while (size > 0) {
      if (image) {
        b.layout = localLines(text, size, width, f.isMultiline());
        ok = b.layout.width <= width + 0.1 && b.layout.height <= height;
      } else if (f.isMultiline()) {
        const l = lib.layoutMultilineText(text, {
          font,
          fontSize: size,
          bounds: { x: 0, y: 0, width, height },
        });
        ok =
          l.lines.every((line) => line.width <= width + 0.1) &&
          l.lines.length * l.lineHeight <= height + 0.5;
      } else
        ok =
          font.widthOfTextAtSize(text, size) <= width &&
          font.heightAtSize(size, { descender: false }) <= height;
      if (ok || size <= 8) break;
      size = Math.max(8, size - 0.5);
    }
    risk ||= !ok;
    smaller ||= size < base;
    b.size = size;
  }
  return { boxes, image, smaller, risk };
}
export function adjustEntry(f, info) {
  if (!info.smaller) return;
  for (const { w, size } of info.boxes) {
    const da =
      w.getDefaultAppearance() || f.acroField.getDefaultAppearance() || "";
    w.setDefaultAppearance(
      da.replace(/(\/[^\s]+\s+)[\d.]+(\s+Tf)/g, (_, a, b) => a + size + b),
    );
  }
  if (info.boxes.length === 1) {
    const da = f.acroField.getDefaultAppearance() || "";
    const size = info.boxes[0].size;
    f.acroField.setDefaultAppearance(
      da.replace(/\/[^\s]+\s+[\d.]+\s+Tf/g, "") + " /Helv " + size + " Tf",
    );
  }
}
// Flatten unsupported scripts as local browser glyphs, only after review.
export async function prepareGlyphs(pdf, info, draws) {
  for (const { w, r, layout, size, width, height } of info.boxes) {
    const page = pdf.getPages().find(
      (p) =>
        p.ref === w.P() ||
        p.node
          .Annots()
          ?.asArray()
          .some((ref) => pdf.context.lookup(ref) === w.dict),
    );
    if (!page || w.getAppearanceCharacteristics()?.getRotation())
      throw Error("Use Add text for this rotated field.");
    if (info.risk || width * height > 2400000)
      throw Error(
        "Shorten the entry or use Add text so it can fit on the page.",
      );
    const c = document.createElement("canvas"),
      scale = Math.min(4, 7200 / Math.max(width, height));
    c.width = Math.ceil(width * scale);
    c.height = Math.ceil(height * scale);
    const ctx = c.getContext("2d");
    ctx.scale(scale, scale);
    ctx.font = size + "px sans-serif";
    ctx.textBaseline = "middle";
    const y = layout.lines.length === 1 ? height / 2 : size * 0.71;
    layout.lines.forEach((line, i) => {
      const rtl = /^[^A-Za-z\u0590-\u08ff]*[\u0590-\u08ff]/.test(line);
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = rtl ? "right" : "left";
      ctx.fillText(line, rtl ? width : 0, y + i * size * 1.42, width);
    });
    const png = await pdf.embedPng(c.toDataURL("image/png"));
    draws.push(() =>
      page.drawImage(png, {
        x: r.x + (r.width - width) / 2,
        y: r.y + (r.height - height) / 2,
        width,
        height,
      }),
    );
  }
}
