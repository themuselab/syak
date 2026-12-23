import { test } from "node:test";
import assert from "node:assert/strict";
import { adCardHeight, feedAdLayout, placeFeed } from "../src/contexts/catalog/ui/v2/feedAdLayout.ts";

test("prefer one column and switch native units at 250 and 300 CSS pixels", () => {
  for (const [width, gap, columns, span, creative] of [
    [183, 8, 2, 2, 300],
    [229, 16, 3, 2, 300],
    [249.99, 16, 4, 2, 300],
    [250, 16, 4, 1, 250],
    [299.99, 16, 4, 1, 250],
    [300, 16, 6, 1, 300],
    [140, 8, 2, 2, 250],
  ]) {
    const result = feedAdLayout(width, gap, columns);
    assert.equal(result.span, span);
    assert.equal(result.width, creative);
    assert.equal(result.left * 2 + creative, width * span + gap * (span - 1));
    assert.ok(result.left >= 0);
  }
  assert.notEqual(feedAdLayout(250, 8, 2).unit, feedAdLayout(300, 8, 2).unit);
  assert.equal(feedAdLayout(249, 8, 1), null);
  assert.equal(feedAdLayout(120, 8, 2), null);
});

const gap = 16;
const heights = Array.from({ length: 75 }, (_, i) => 235 + 22 + (i % 3 ? 0 : 20) + (i % 4 ? 22 : 0));

test("cards and ads in a row share a top edge without overlapping or leaving holes", () => {
  for (const [columns, span] of [[1, 0], [1, 1], [2, 2], [3, 2], [3, 1], [4, 2], [4, 1], [5, 1], [5, 2], [6, 1], [6, 2]]) {
    const { cards, ads } = placeFeed(heights, columns, gap, span);
    assert.equal(ads.length, span ? Math.floor(heights.length / 12) : 0);
    assert.deepEqual(ads.map((ad) => ad.slot), ads.map((_, i) => i + 1));
    const boxes = [
      ...cards.map((c, i) => ({ ...c, span: 1, height: heights[i] })),
      ...ads.map((a) => ({ ...a, span, height: adCardHeight })),
    ];
    const rows = [...Map.groupBy(boxes, (b) => b.top).entries()].sort((a, b) => a[0] - b[0]);
    rows.forEach(([top, row], i) => {
      row.sort((a, b) => a.column - b.column);
      let next = 0;
      for (const box of row) { assert.equal(box.column, next); next += box.span; }
      if (i === rows.length - 1) return assert.ok(next <= columns);
      assert.equal(next, columns);
      assert.equal(rows[i + 1][0], top + Math.max(...row.map((b) => b.height)) + gap);
    });
  }
});

test("adding a page never moves cards or ads that are already placed", () => {
  for (let columns = 1; columns <= 6; columns++)
    for (const span of [0, 1, 2].filter((s) => s <= columns)) {
      const all = placeFeed(heights, columns, gap, span);
      for (let n = 1; n < heights.length; n++) {
        const part = placeFeed(heights.slice(0, n), columns, gap, span);
        assert.deepEqual(part.cards, all.cards.slice(0, n));
        assert.deepEqual(part.ads, all.ads.slice(0, part.ads.length));
      }
    }
});
