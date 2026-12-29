// Completed PDFs must show selected values, not a clipped list of all options.
export function updateOptionListAppearance(field, font, lib) {
  const selected = field.getSelected();
  if (selected.length <= 1) {
    field.updateAppearances(font, lib.defaultDropdownAppearanceProvider);
    return;
  }
  field.updateAppearances(font, (list, widget, appearanceFont) => {
    const selectedOnly = Object.create(list);
    selectedOnly.getOptions = () => [...selected];
    return lib.defaultOptionListAppearanceProvider(
      selectedOnly,
      widget,
      appearanceFont,
    );
  });
}
