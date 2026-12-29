import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
const SA = require('../lib/surface-assign.js');
const P = require('../lib/mobo-parse.js');
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v2.63 each face adjustable: own photo, company and rotation kept', () => {
  let a = SA.empty();
  a = SA.assign(a, 'floor', { name: 'پرادو ۲۰۱', size: '60×60', w: 60, h: 60,
    companyId: 'setareh', companyName: 'ستاره', rot: 90, tileData: 'data:image/jpeg;base64,xx' });
  a = SA.assign(a, 'facing', { name: 'موزاییک', size: '30×30', w: 30, h: 30,
    companyId: 'goharfam', companyName: 'گهرفام', rot: 270 });
  const n = SA.normalize(a);
  assert.equal(n.floor.rot, 90); assert.equal(n.floor.companyName, 'ستاره');
  assert.equal(n.facing.rot, 270); assert.equal(n.facing.companyId, 'goharfam');
  assert.equal(SA.normalize({ floor: { name: 'x', rot: 45 } }).floor.rot, 0);
  const panels = SA.panels(a, 'plain');
  assert.match(panels.floor, /rotated 90 degrees/);
  assert.match(panels.floor, /by ستاره company/);
  assert.match(panels.back, /rotated 270 degrees/);
  assert.match(SA.summaryFa(a), /چرخش ۹۰ درجه/);
});

test('v2.63 MOBO hears rotate floor / wall by voice', () => {
  assert.equal(P.parse('موبو کف رو بچرخون', []).rotateSurface, 'floor');
  assert.equal(P.parse('چرخش کف رو عوض کن', []).rotateSurface, 'floor');
  assert.equal(P.parse('دیوار چپ رو بچرخون', []).rotateSurface, 'left');
  assert.equal(P.parse('دیوار روبه‌رو رو بچرخان', []).rotateSurface, 'facing');
});

test('v2.63 wiring: wizard rotation per face incl. floor, offline draw rotates', () => {
  const env = read('env.js'), mobo = read('mobo.js');
  assert.match(env, /data-wz-rot/);
  assert.match(env, /چرخش کف/);
  assert.match(env, /function rotateSurface\(surface\)/);
  assert.match(env, /rotateTex\(t, rot \|\| 0\)/);
  assert.match(env, /texForLayoutOf\(surfTexture\(a\), a\.rot\)/);
  assert.match(mobo, /p\.rotateSurface && env\.rotateSurface/);
  assert.equal(JSON.parse(read('package.json')).version, '2.63.0');
  assert.match(read('sw.js'), /empars-v2\.63-r1/);
});
