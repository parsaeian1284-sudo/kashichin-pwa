import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../lib/mobo-parse.js');
const tiles = [
  { id: 'setareh-prado-201', name: 'پرادو ۲۰۱', code: 'ST-201' },
  { id: 'amin-wood', name: 'چوب گردو', code: 'AM-104' },
];
test('mobo: room + dimensions in meters + tile + layout', () => {
  const p = P.parse('حمام سه در چهار کاشی پرادو چیدمان آجری', tiles);
  assert.equal(p.room, 'bath');
  assert.equal(p.widthCm, 300); assert.equal(p.lengthCm, 400);
  assert.equal(p.tileId, 'setareh-prado-201'); assert.equal(p.layout, '50');
});
test('mobo: centimeters and decimal meters', () => {
  assert.deepEqual([P.parse('عرض ۳۵۰ طول ۴۰۰', tiles).widthCm, P.parse('عرض ۳۵۰ طول ۴۰۰', tiles).lengthCm], [350, 400]);
  const p = P.parse('پذیرایی سه و نیم در چهار متر جناغی تمام شد', tiles);
  assert.equal(p.room, 'living'); assert.equal(p.widthCm, 350); assert.equal(p.layout, 'herr'); assert.equal(p.finish, true);
});
test('mobo: grout, waste, stop; empty summary is honest', () => {
  const p = P.parse('بندکشی ۳ پرت ۱۵', tiles);
  assert.equal(p.groutMm, 3); assert.equal(p.wastePct, 15);
  assert.equal(P.parse('توقف', tiles).stop, true);
  assert.match(P.summarize({}), /چیزی نشنیدم/);
  assert.match(P.summarize({ roomName: 'حمام', widthCm: 300, lengthCm: 400, tileName: 'پرادو ۲۰۱' }), /حمام/);
});
test('mobo: no tile match does not invent one', () => {
  assert.equal(P.parse('حمام سه در چهار', tiles).tileId, undefined);
});
