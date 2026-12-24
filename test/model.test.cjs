const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../public/model.js');
const day = '2026-12-18';
const time = (hour, minute = 0) => T.atTime(day,hour,minute);

test('switching, idle time, and repeated codes produce cumulative time', () => {
  const state = T.create();
  T.start(state,'p1',time(9));
  T.start(state,'p2',time(10));
  T.stop(state,time(10,15));
  T.start(state,'p1',time(10,30));
  T.start(state,'p3',time(11));
  T.stop(state,time(11,12));
  const blocks = T.blocks(state,day,time(12));
  assert.equal(blocks.length,4);
  const rows = T.summaries(blocks);
  assert.deepEqual(rows.map(row => [row.code,row.hours]),[['PRJ-1001',1.5],['PRJ-2002',0.3],['PRJ-3003',0.2]]);
  assert.equal(rows[0].milliseconds,90*T.MINUTE);
});
test('rounding happens after aggregating each work order', () => {
  const state = T.create();
  T.start(state,'p1',time(9));
  T.stop(state,time(9,2));
  T.start(state,'p1',time(9,6));
  T.stop(state,time(9,8));
  assert.equal(T.summaries(T.blocks(state,day,time(10)))[0].hours,0.1);
});
test('running sessions persist, appear in exports and split across dates', () => {
  const state = T.create();
  T.start(state,'p2',time(23,54));
  const next = T.atTime('2026-12-19',0,12);
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(T.summaries(T.blocks(restored,day,next))[0].hours,0.1);
  assert.equal(T.summaries(T.blocks(restored,'2026-12-19',next))[0].hours,0.2);
  T.start(restored,'p2',next);
  assert.equal(restored.active,null);
  assert.equal(restored.sessions.length,1);
});
test('CSV gives work rows and safely escapes spreadsheet input', () => {
  const state = T.create();
  state.programs[0].code = '="quoted"';
  T.start(state,'p1',time(9));
  T.stop(state,time(10));
  const csv = T.csv(T.summaries(T.blocks(state,day,time(12))),day);
  assert.match(csv,/"Work","1.0","1.0","'=""quoted"""/);
  assert.match(csv,/"Total Hours","1.0","1.0"/);
});
