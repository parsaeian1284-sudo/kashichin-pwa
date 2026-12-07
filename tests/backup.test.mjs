import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const store = require(path.join(ROOT, 'lib/backup.js'));

/* ---------- estimateBytes ---------- */
test('estimateBytes counts UTF-16 bytes of keys and values', () => {
  assert.equal(store.estimateBytes([]), 0);
  assert.equal(store.estimateBytes([['ab', 'cd']]), 8); // (2+2)*2
  assert.equal(store.estimateBytes({ x: 'yyy' }), 8);   // (1+3)*2
  // کنترل منفی: ورودی نامعتبر نباید خطا بدهد یا عدد منفی بدهد
  assert.equal(store.estimateBytes([null, ['k']]), 0);
  assert.ok(store.estimateBytes({ a: 'x'.repeat(1000) }) > 2000);
});

/* ---------- storageLevel ---------- */
test('storageLevel thresholds: ok <75% ≤ warn <92% ≤ crit', () => {
  const q = 5 * 1024 * 1024;
  assert.equal(store.storageLevel(0, q), 'ok');
  assert.equal(store.storageLevel(q * 0.74, q), 'ok');
  assert.equal(store.storageLevel(q * 0.75, q), 'warn');
  assert.equal(store.storageLevel(q * 0.91, q), 'warn');
  assert.equal(store.storageLevel(q * 0.92, q), 'crit');
  // کنترل منفی: پر نبودن واقعی نباید crit/warn اعلام شود
  assert.equal(store.storageLevel(q * 0.5, q), 'ok');
  // ورودی نامعتبر → صفر مصرف → ok
  assert.equal(store.storageLevel(NaN, q), 'ok');
  assert.equal(store.storageLevel(-100, 0), 'ok');
});

/* ---------- buildBackup / parseBackup roundtrip ---------- */
test('backup roundtrip preserves string entries and drops non-strings', () => {
  const map = { kc29saved_v1: '[{"id":"a"}]', kc29custom_v1: '[]', bad: 42, worse: { x: 1 } };
  const payload = store.buildBackup(map, 1700000000000);
  assert.equal(payload.kind, 'kashichin-backup');
  assert.equal(payload.app, 'kashichin');
  assert.equal(payload.v, 1);
  assert.equal(payload.exportedAt, 1700000000000);
  assert.deepEqual(Object.keys(payload.data).sort(), ['kc29custom_v1', 'kc29saved_v1']);

  const back = store.parseBackup(JSON.stringify(payload));
  assert.equal(back.ok, true);
  assert.equal(back.data.kc29saved_v1, '[{"id":"a"}]');
  assert.equal(back.data.kc29custom_v1, '[]');
  assert.equal('bad' in back.data, false);
});

test('parseBackup rejects corrupt input without ever returning data (negative controls)', () => {
  // کنترل مثبتِ راه‌بر: ورودی سالم باید قبول شود
  const good = JSON.stringify(store.buildBackup({ k: 'v' }, 1));
  assert.equal(store.parseBackup(good).ok, true);

  // کنترل‌های منفی: هیچ‌کدام نباید ok:true یا data برگردانند
  const cases = [
    '', '   ', 'not json', '{', '[1,2,3]', 'null',
    JSON.stringify({ hello: 'world' }),                                  // بدون kind
    JSON.stringify({ kind: 'kashichin-backup', v: 1 }),                  // بدون data
    JSON.stringify({ kind: 'kashichin-backup', v: 1, data: [1] }),       // data آرایه
    JSON.stringify({ kind: 'other-app', v: 1, data: {} }),               // مارکر جعلی
    JSON.stringify({ kind: 'kashichin-backup', v: 'x', data: {} }),      // نسخهٔ نامعتبر
    JSON.stringify({ kind: 'kashichin-backup', v: 999, data: {} }),      // نسخهٔ آینده
  ];
  for (const c of cases) {
    const r = store.parseBackup(c);
    assert.equal(r.ok, false, `must reject: ${c.slice(0, 40)}`);
    assert.equal('data' in r, false, `must not expose data on reject: ${c.slice(0, 40)}`);
  }
  assert.equal(store.parseBackup(undefined).ok, false);
  assert.equal(store.parseBackup(null).ok, false);
});

/* ---------- clampImage ---------- */
test('clampImage shrinks to max edge but never upscales (negative control)', () => {
  // ۱۴۰۰×۹۰۰ با سقف ۷۲۰ → ضریب 720/1400
  const r = store.clampImage(1400, 900, 720);
  assert.equal(r.w, 720);
  assert.equal(r.h, Math.round(900 * (720 / 1400)));
  assert.ok(r.scale < 1);

  // کنترل منفی: عکس کوچک نباید بزرگ شود
  const small = store.clampImage(400, 300, 720);
  assert.equal(small.w, 400);
  assert.equal(small.h, 300);
  assert.equal(small.scale, 1);

  // مربع
  const sq = store.clampImage(1000, 1000, 720);
  assert.equal(sq.w, 720);
  assert.equal(sq.h, 720);

  // ورودی نامعتبر نباید NaN بدهد
  const junk = store.clampImage(undefined, 'x', 0);
  assert.ok(Number.isFinite(junk.w) && Number.isFinite(junk.h));
});

/* ---------- فایل کتابخانه همیشه قابل require است (کنترل ساختار) ---------- */
test('lib/backup.js exposes the API used by the app', () => {
  for (const fn of ['estimateBytes', 'storageLevel', 'buildBackup', 'parseBackup', 'clampImage']) {
    assert.equal(typeof store[fn], 'function', `missing api: ${fn}`);
  }
  assert.ok(store.QUOTA > 0);
});
