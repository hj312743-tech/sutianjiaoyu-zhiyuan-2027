function pickerPosition(anchor, kind, viewport) {
  const { width, height, top = 0, left: viewportLeft = 0 } = viewport;
  if (width <= 800) {
    return { left: viewportLeft + 12, top: top + 12, width: Math.max(240, width - 24), maxHeight: Math.max(120, height - 24) };
  }
  const panelWidth = Math.min(Math.max(anchor.width, kind === 'college' ? 390 : 430), width - 32);
  const left = Math.min(Math.max(viewportLeft + 16, anchor.left), viewportLeft + width - panelWidth - 16);
  const below = top + height - anchor.bottom - 16, above = anchor.top - top - 16;
  const upward = below < 320 && above > below;
  const maxHeight = Math.max(120, Math.min(430, upward ? above : below));
  return { left, width: panelWidth, top: upward ? Math.max(top + 16, anchor.top - maxHeight - 6) : anchor.bottom + 6, maxHeight };
}
module.exports = { pickerPosition };
