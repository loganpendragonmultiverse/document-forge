export function csv(text) {
  const rows = [];
  let row = [],
    v = "",
    quoted = false,
    closed = false;
  function cell() {
    row.push(v);
    v = "";
    closed = false;
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') v += c;
      else if (text[i + 1] === '"') {
        v += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ",") {
      cell();
    } else if (c === "\r" || c === "\n") {
      cell();
      rows.push(row);
      row = [];
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (closed) throw Error("Unexpected text after closing quote.");
    else if (c === '"') {
      if (v) throw Error("Unexpected quote.");
      quoted = true;
    } else v += c;
  }
  if (quoted) throw Error("Unclosed CSV quote.");
  if (row.length || v || closed) {
    cell();
    rows.push(row);
  }
  const columns = rows.shift()?.map((x) => x.trim()) ?? [];
  if (
    !rows.length ||
    columns.some((x) => !x) ||
    new Set(columns).size !== columns.length
  )
    throw Error("Provide distinct column names and at least one record.");
  return { columns, rows };
}
export function format(value, kind) {
  if (!value.trim()) throw Error("Blank value");
  if (kind === "Date") {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      throw Error("Invalid date");
    return value;
  }
  if (kind === "USD") {
    if (!/^-?\d{1,12}(?:\.\d{1,2})?$/.test(value))
      throw Error("Invalid amount");
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(Number(value));
  }
  return value;
}
export function filename(value, index) {
  const stem = value
    .trim()
    .replace(/[^\p{L}\p{N} _-]/gu, "_")
    .slice(0, 60);
  return "packet-" + (index + 1) + "-" + (stem || "record") + ".pdf";
}
export function diff(before, after) {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].flatMap((k) => {
    const a = before.get(k),
      b = after.get(k);
    if (JSON.stringify(a) === JSON.stringify(b)) return [];
    const what = !a
      ? "Added"
      : !b
        ? "Removed"
        : JSON.stringify(a.box) !== JSON.stringify(b.box)
          ? "Position or page changed"
          : "Value changed";
    return [{ name: k, what, a, b }];
  });
}
