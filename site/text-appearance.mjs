// Match the editor's 12 pt fallback for fields whose PDF font size is automatic.
// pdf-lib's automatic multiline sizing can enlarge and clip otherwise short text.
export function updateTextFieldAppearance(field, font) {
  for (const target of [field.acroField, ...field.acroField.getWidgets()]) {
    const appearance = target.getDefaultAppearance();
    if (!appearance && target !== field.acroField) continue;
    let found = false;
    const fixed = (appearance || "").replace(
      /(\/[^\s]+\s+)(-?\d*\.?\d+)(\s+Tf)/g,
      (match, prefix, size, suffix) => {
        found = true;
        return Number(size) > 0 ? match : `${prefix}12${suffix}`;
      },
    );
    target.setDefaultAppearance(
      found ? fixed : `${fixed}\n/${font.name} 12 Tf`,
    );
  }
  field.updateAppearances(font);
}
