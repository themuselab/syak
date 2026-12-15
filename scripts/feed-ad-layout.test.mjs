import { test } from "node:test";
import assert from "node:assert/strict";
import { feedAdLayout } from "../src/contexts/catalog/ui/v2/feedAdLayout.ts";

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
