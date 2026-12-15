const square = { unit: "DAN-OWlgSSKG40URiYFg", width: 250 };
const rectangle = { unit: "DAN-K6ZvADhJd7u8Obn1", width: 300 };
export const creativeHeight = 250;
export const adCardHeight = creativeHeight + 24 + 8;

// Use the fewest adjacent columns that fit a native AdFit size. Scaling
// the creative triggers WIDTH_TOO_SMALL / HEIGHT_TOO_SMALL in the SDK.
export function feedAdLayout(width: number, gap: number, columns: number) {
  if (width <= 0) return null;
  const span = width >= square.width ? 1 : 2;
  if (span > columns) return null;
  const available = width * span + gap * (span - 1);
  if (available < square.width) return null;
  const format = available >= rectangle.width ? rectangle : square;
  return { ...format, span, left: (available - format.width) / 2 };
}
