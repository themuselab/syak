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

type Placed = { column: number; top: number };

// Fill rows left to right so photos in a row share one top edge. Only the tail
// grows: appending cards never changes a position that was already handed out.
export function placeFeed(
  cards: number[],
  columns: number,
  gap: number,
  adSpan = 0,
  adEvery = 12,
) {
  const placed: Placed[] = [];
  const ads: (Placed & { slot: number })[] = [];
  let column = 0;
  let top = 0;
  let rowHeight = 0;
  let pendingAd = 0;
  const place = (span: number, height: number): Placed => {
    if (column + span > columns) {
      top += rowHeight + gap;
      column = 0;
      rowHeight = 0;
    }
    const at = { column, top };
    column += span;
    rowHeight = Math.max(rowHeight, height);
    return at;
  };
  cards.forEach((height, index) => {
    placed.push(place(1, height));
    if (!adSpan) return;
    if ((index + 1) % adEvery === 0) pendingAd = (index + 1) / adEvery;
    // Let the next cards finish a row that is too narrow for the ad.
    const left = columns - column;
    if (pendingAd && (left === 0 || left >= adSpan)) {
      ads.push({ slot: pendingAd, ...place(adSpan, adCardHeight) });
      pendingAd = 0;
    }
  });
  return { cards: placed, ads };
}
