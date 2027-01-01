/* v2.74 تشخیص کف/دیوار: دانلود اختیاری، ماسک، fallback دستی، بدون موجودی */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const RD = require('../lib/room-detect.js');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('model identity, licence and honest total size', () => {
  assert.equal(RD.MODEL_ID, 'ColorKeyLab/depth-anything-v2-small-room-structure');
  assert.equal(RD.LICENSE, 'Apache-2.0');
  assert.deepEqual(RD.CLASSES, ['other', 'wall', 'floor', 'ceiling', 'window', 'door']);
  assert.equal(RD.FILES.find(f => f.key === 'model').size, 31237376);
  assert.ok(RD.TOTAL_BYTES > 42e6 && RD.TOTAL_BYTES < 44e6, String(RD.TOTAL_BYTES));
  assert.ok(RD.FILES.every(f => f.url.startsWith('https://')));
});

test('optional download only: not precached, cache survives update, UI gated', () => {
  const sw = read('sw.js'), html = read('index.html'), env = read('env.js');
  assert.match(sw, /empars-v2\.74/);
  assert.match(sw, /k !== 'empars-room-detect-v1'/);
  assert.ok(!sw.includes('huggingface.co'), 'model must not precache at install');
  assert.ok(!sw.includes('onnxruntime-web'), 'runtime must not precache at install');
  assert.match(html, /id="roomDetectDownload"/);
  assert.match(html, /حدود ۴۳ مگابایت/);
  assert.match(env, /RD\.download\(/);
  assert.match(env, /roomDetectAbort\.abort\(\)/);
  assert.match(env, /RD\.removeDownload\(\)/);
  assert.match(env, /انتخاب دستی سطح و گوشه‌ها سر جایش است/);
  assert.equal(JSON.parse(read('package.json')).version, '2.74.0');
});

test('input dims are multiples of 14 with 518 long edge', () => {
  assert.deepEqual(RD.inputDims(1000, 500), { w: 518, h: 266 });
  assert.deepEqual(RD.inputDims(300, 900), { w: 168, h: 518 });
});

test('logits to mask, summary, floor quad and tap surface', () => {
  const gw = 4, gh = 4, logits = new Float32Array(6 * gw * gh).fill(-5);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const c = y < 2 ? 1 : 2; // wall top, floor bottom
    logits[c * gw * gh + y * gw + x] = 5;
  }
  logits[4 * gw * gh + 0] = 9; // window corner
  const { mask, conf } = RD.logitsToMask(logits, gw, gh, 40, 40);
  const sum = RD.summarize(mask, 40, 40);
  assert.ok(sum.floor.pct > 40 && sum.wall.pct > 40);
  assert.ok(conf[30 * 40 + 20] > .9);
  const q = RD.floorQuad(mask, 40, 40);
  assert.ok(q && q[0][1] > .4 && q[0][1] < .6 && q[2][1] === 1);
  assert.equal(RD.surfaceAt(mask, 40, 40, .5, .8), 'floor');
  assert.equal(RD.surfaceAt(mask, 40, 40, .1, .25), 'left');
  assert.equal(RD.surfaceAt(mask, 40, 40, .5, .25), 'facing');
  assert.equal(RD.surfaceAt(mask, 40, 40, .9, .25), 'right');
  assert.equal(RD.surfaceAt(mask, 40, 40, .01, .01), null); // window: never tiled
  assert.match(RD.promptInfo(sum, 'floor'), /never tile over doors, windows or ceiling/);
});

test('generation receives structure, overlay never captured, no stock returns', () => {
  const env = read('env.js'), api = read('api/render.js'), html = read('index.html');
  assert.match(env, /roomStructure:.*RD\.promptInfo/);
  assert.match(env, /roomOverlayOn = false/);
  assert.match(api, /body\.roomStructure/);
  assert.ok(!html.includes('موجودی انبار'));
});
