import test from 'node:test';
import assert from 'node:assert/strict';
import { dates, summary } from './adfit-summary.mjs';
const range = dates(Date.parse('2026-12-31T15:01:00Z'));
const row = {reportDate:'2026-12-31', adunitId:'DAN-ItAcI2WWnOdo0iOt', profit:200, viewableImpressionCount:22, clickCount:1};
const message = (...rows) => summary({rows,totalMatchedRows:rows.length},range).embeds[0].description;
test('KST date rollover and SYAK-only totals', () => {
  assert.deepEqual(range,{fromDate:'2026-12-25',toDate:'2026-12-31'});
  const text=message(row,{...row,adunitId:'DAN-9WbUJwt1A9W2rDKt'},{...row,adunitId:'unrelated'});
  assert.match(text,/400원/);
  assert.match(text,/44회/);
});
test('app home feed units share one line', () => {
  assert.match(message({...row,adunitId:'DAN-FfKxZdCrBAqrDYGQ'},{...row,adunitId:'DAN-aGxeFTE0mpxsTtLP'}), /앱 홈 피드  400원/);
});
test('missing data is not zero and duplicates are rejected', () => {
  assert.match(message(),/집계 대기/);
  assert.match(message({...row,profit:0}),/0원/);
  assert.throws(()=>message(row,row));
  assert.throws(()=>summary({rows:[],totalMatchedRows:1},range));
});
