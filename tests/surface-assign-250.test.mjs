/* v2.63 هر سطح کاشی خودش + صفحهٔ اول تمیز (الگوی Roomvo/Floor&Decor/Marazzi/Floori) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SA = require('../lib/surface-assign.js');
const P = require('../lib/mobo-parse.js');
const R = require('../api/render.js');

test('assign per surface, panels distinct for AI', () => {
  let a = SA.empty();
  a = SA.assign(a, 'facing', { catalogId: 'artiam-005', name: 'آرتیام ۰۰۵', size: '60×120', w: 60, h: 120 });
  a = SA.assign(a, 'floor', { catalogId: 'lancy-005', name: 'لانسی ۰۰۵', size: '40×40', w: 40, h: 40 });
  a = SA.assign(a, 'left', { name: 'ساتراپ ۰۰۲', size: '60×60', w: 60, h: 60 });
  assert.equal(SA.assignedCount(a), 3);
  const panels = SA.panels(a, 'ceramic tile');
  assert.match(panels.back, /آرتیام/); assert.match(panels.floor, /لانسی/);
  assert.match(panels.left, /ساتراپ/); assert.equal(panels.right, 'ceramic tile');
  assert.match(SA.summaryFa(a), /دیوار روبه‌رو: آرتیام/);
  const prompt = R._internals.buildPrompt({ panels, room: {}, design: {}, decorItems: [] });
  assert.match(prompt, /LEFT WALL:/); assert.match(prompt, /RIGHT WALL:/);
  assert.match(prompt, /FAR WALL:/); assert.match(prompt, /NO rug/);
});

test('quads derived from floor; bath wall split; hit test', () => {
  const living = { floor: [[0, .6], [1, .58], [1, 1], [0, 1]], wall: null };
  const q = SA.quadsForScene(living);
  for (const s of ['facing','left','right','floor']) assert.equal(q[s].length, 1, s); assert.deepEqual(q.back, []);
  assert.equal(SA.hitSurface(living, .5, .3), 'facing');
  assert.equal(SA.hitSurface(living, .08, .35), 'left');
  assert.equal(SA.hitSurface(living, .92, .35), 'right');
  assert.equal(SA.hitSurface(living, .5, .85), 'floor');
  const bath = { floor: [[[0, .8], [.78, .78], [.79, 1], [0, 1]]],
    wall: [[[0, 0], [.765, 0], [.79, .775], [0, .795]], [[.765, 0], [1, 0], [1, .865], [.79, .775]]] };
  const bq = SA.quadsForScene(bath);
  assert.ok(bq.left.length && bq.right.length && bq.facing.length && bq.floor.length);
});

test('voice: multi-surface in one sentence', () => {
  const tiles = [
    { id: 'cat:artiam-005', name: 'ارتیام 005' },
    { id: 'cat:lancy-005', name: 'لانسی 005' },
    { id: 'cat:satrap-002', name: 'ساتراپ 002' },
  ];
  const p = P.parse('دیوار روبه‌رو آرتیام، کف لانسی، دیوار چپ ساتراپ و دیوار راست هم لانسی', tiles);
  assert.deepEqual(p.surfaceTiles.map(x => x.surface + ':' + x.tileId),
    ['facing:cat:artiam-005', 'floor:cat:lancy-005', 'left:cat:satrap-002', 'right:cat:lancy-005']);
  const p2 = P.parse('آرتیام رو دیوار روبه رو بزن', tiles);
  assert.equal(p2.surfaceTiles[0].surface, 'facing');
  const p3 = P.parse('همه سطح ها آرتیام', tiles);
  assert.equal(p3.surfaceTiles.length, 4);
});

test('clean first screen, tap surface instant, research documented', () => {
  const html = read('index.html'), env = read('env.js'), mobo = read('mobo.js');
  assert.ok(!html.includes('envHeroImg') && !html.includes('hero-data'));
  assert.doesNotMatch(html, /kc-picker/); assert.match(html, /photo-first/);
  assert.match(env, /setActiveSurface\(b\.dataset\.surfacePick, true\)/);
  assert.match(env, /SA\.hitSurface\(scene\(\)/);
  assert.match(env, /SA\.panels\(state\.assignments/);
  assert.match(mobo, /p\.surfaceTiles/);
  const doc = read('docs/SURFACE-VISUALIZER-RESEARCH-fa.md');
  for (const name of ['Roomvo', 'Floor & Decor', 'Marazzi', 'Coohom', 'Floori'])
    assert.ok(doc.includes(name), name);
  assert.equal(JSON.parse(read('package.json')).version, '2.78.0');
});
