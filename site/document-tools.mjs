// Session-only document tools. No storage or network access.
export function duplicateAnnotation(mark, bounds, id) {
  const copy = structuredClone(mark);
  copy.id = id;
  const scale = Math.min(1, bounds.width / copy.w, bounds.height / copy.h);
  copy.w *= scale;
  copy.h *= scale;
  const offset = (position, size, limit) =>
    Math.max(
      0,
      Math.min(
        position + size + 12 <= limit ? position + 12 : position - 12,
        limit - size,
      ),
    );
  copy.x = offset(copy.x, copy.w, bounds.width);
  copy.y = offset(copy.y, copy.h, bounds.height);
  return copy;
}
export function reviewSummary(
  pageCount,
  marks,
  values,
  initialValues,
  fieldPages,
) {
  const pages = new Map();
  const page = (number) => {
    if (!pages.has(number))
      pages.set(number, { page: number, marks: 0, fields: 0 });
    return pages.get(number);
  };
  for (const mark of marks) page(mark.page).marks++;
  let changedFields = 0,
    unmappedFields = 0;
  for (const name of Object.keys(values)) {
    if (JSON.stringify(values[name]) === JSON.stringify(initialValues[name]))
      continue;
    changedFields++;
    const locations = [...new Set(fieldPages[name] || [])].filter(
      (n) => Number.isInteger(n) && n >= 1 && n <= pageCount,
    );
    if (!locations.length) unmappedFields++;
    for (const number of locations) page(number).fields++;
  }
  return {
    pageCount,
    marks: marks.length,
    signatures: marks.filter((m) => m.kind === "signature").length,
    changedFields,
    unmappedFields,
    pages: [...pages.values()].sort((a, b) => a.page - b.page),
  };
}
