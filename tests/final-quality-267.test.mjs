/* v2.67: کیفیت نهایی klein-9b در قدم آخر ویزارد، با سقف سخت روزانه */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Q = require('../lib/cf-quota.js');
const CF = require('../lib/cf-ai.js');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v2.67 wizard quality choice: standard default, final explicit, count capped at 2', () => {
  const env = read('env.js'), css = read('env.css');
  assert.match(env, /wzQuality = 'standard'/);
  assert.match(env, /کیفیت عکس؟/);
  assert.match(env, /data-wz-quality="standard"[^>]*><b>معمولی<\/b>/);
  assert.match(env, /data-wz-quality="final"[^>]*><b>کیفیت نهایی<\/b><small>حداکثر ۲ عکس در روز<\/small>/);
  assert.match(env, /wzQuality === 'final' && n === 3 \? ' disabled/);
  assert.match(env, /generateSamples\(wzSampleCount, \{ wizard: true, quality: wzQuality, viewMode: wzViewMode \}\)/);
  assert.match(env, /quality === 'final' \? 2 : 3/);
  assert.match(env, /aiEnhance\(quality,/);
  assert.doesNotMatch(env, /aiEnhance\('standard', \{\s*layout: v\.layout/);
  assert.match(css, /\.wz-quality-grid\{grid-template-columns:repeat\(2,1fr\)/);
  assert.match(css, /\.wz-chip:disabled/);
});

test('v2.67 final failure is explicit: no silent offline or extra-quota fallback', () => {
  const env = read('env.js'), api = read('api/render.js');
  assert.match(env, /showAiError\(failure/);
  assert.match(api, /سقف کیفیت نهایی امروز پر شد \(۲ بار در روز\) تا سهمیهٔ طراحی بماند؛ ساخت معمولی هنوز کار می‌کند/);
  assert.match(env, /if \(!sampleList\.length\) \{/);
  assert.match(env, /برای حفظ سهمیه، ساخت دیگری خودکار انجام نشد/);
  assert.doesNotMatch(env, /offlineSamples\(\)[\s\S]{0,200}openFinalPreview/);
});

test('v2.67 server guard: FLUX.2 dev, 4400-neuron estimate, max 2/day inside 10000 budget', () => {
  assert.equal(CF.modelFor('final', {}), '@cf/black-forest-labs/flux-2-dev');
  assert.equal(Q.estimate.final(), 4400);
  assert.equal(Q.COUNT_CAPS.final, 2);
  assert.equal(Q.CAPS.final, 8800);
  const st = Q.createState();
  assert.ok(Q.reserve(st, 'final', Q.estimate.final()).ok);
  assert.ok(Q.reserve(st, 'final', Q.estimate.final()).ok);
  assert.equal(Q.reserve(st, 'final', Q.estimate.final()).ok, false);
  const snap = Q.snapshot(st);
  assert.equal(snap.usedToday, 8800);
  assert.ok(snap.remainingToday >= 1200);
  const api = read('api/render.js');
  assert.match(api, /body\.quality === 'final'/);
  assert.match(api, /Q\.reserve\(quotaState, 'final', Math\.max\(1, est\)\)/);
  assert.match(api, /سقف کیفیت نهایی امروز پر شد \(۲ بار در روز\)/);
});

test('v2.78 version bumped locally', () => {
  assert.equal(JSON.parse(read('package.json')).version, '2.78.0');
  assert.match(read('index.html'), /id="appVer">v2\.78</);
  assert.match(read('sw.js'), /empars-v2\.78/);
});
