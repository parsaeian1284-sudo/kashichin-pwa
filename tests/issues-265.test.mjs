import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../lib/mobo-parse.js');
const RC = require('../lib/real-core.js');
const TR = require('../api/transcribe.js');
const TTS = require('../api/mobo-tts.js');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v2.65 count is asked, default one, explicit voice count respected', () => {
  assert.equal(P.parse('دیوار سرویس چند نمونه بساز', []).samplesAsk, true);
  assert.equal(P.parse('دیوار سرویس یک عکس بساز', []).samples, 1);
  assert.equal(P.parse('دو تا عکس بساز', []).samples, 2);
  assert.equal(P.parse('سه عکس بساز', []).samples, 3);
  const env = read('env.js');
  assert.match(env, /sampleCount: 1/);
  assert.match(env, /data-wz-count/);
  assert.match(env, /slice\(0, wanted\)/);
  assert.doesNotMatch(env, /generateSamples\(3/);
});

test('v2.65 calm environment and manual decor preserved', () => {
  assert.deepEqual(RC.stagePlan('living').map(d => d.type), ['plant']);
  const env = read('env.js'), css = read('env.css');
  assert.match(env, /دکور دستی کاربر حفظ می‌شود/);
  assert.match(env, /density: 'none', lighting: 'day'/);
  assert.match(css, /\.env-ai-cta\{animation:none/);
});

test('v2.65 voice fixes: phone recorder mime, fallback, no offline preload', () => {
  const audio = 'data:audio/webm;codecs=opus;base64,' + 'A'.repeat(500);
  assert.equal(TR._internals.splitAudio(audio).length, 500);
  assert.equal(TR._internals.RL_SHORT.limit, 12);
  assert.ok(TTS._test.MODELS.includes('gemini-2.5-flash-preview-tts'));
  const mobo = read('mobo.js');
  assert.match(mobo, /noiseSuppression: true/);
  assert.match(mobo, /interimResults = true/);
  assert.match(mobo, /whisperStarting/);
  assert.doesNotMatch(mobo, /loadOffline\(\)\.catch/);
  assert.match(read('index.html'), /id="btnBack"[^>]*>برگشت/);
});
