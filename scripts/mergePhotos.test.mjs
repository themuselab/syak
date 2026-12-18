import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePhotos } from '../src/contexts/catalog/ui/hooks/mergePhotos.ts';

test('preserves order and existing references across overlapping pages and reposts', () => {
  const photo = (shopId, post) => ({ shopId, id: [shopId, post, 'a'.repeat(64)].join(':') });
  const first = photo('1', 'first');
  const previous = [first];
  const repost = photo('1', 'again');
  const other = photo('2', 'other');
  assert.equal(mergePhotos(previous, [first, repost]), previous);
  const result = mergePhotos(previous, [repost, other, other]);
  assert.deepEqual(result, [first, other]);
  assert.equal(result[0], first);
});
