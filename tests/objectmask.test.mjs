import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../lib/objectmask.js');

/* ---------------- ماسک خالی ---------------- */

test('emptyMask has zero coverage — the negative control', () => {
  const m = M.emptyMask(40, 30);
  assert.equal(m.w, 40);
  assert.equal(m.h, 30);
  assert.equal(m.d.length, 40 * 30 * 4);
  assert.equal(M.maskCoverage(m), 0, 'empty mask must cover nothing');
  assert.equal(M.coverageAt(m, 0.5, 0.5), 0);
});

test('emptyMask guards against zero and junk sizes', () => {
  for (const [w, h] of [[0, 0], [-5, 10], [NaN, 10], [null, null]]) {
    const m = M.emptyMask(w, h);
    assert.ok(m.w >= 1 && m.h >= 1, `bad size for ${w}x${h}`);
    assert.ok(m.d.length > 0);
  }
});

/* ---------------- رستر قلم ---------------- */

test('stampStroke marks the painted area white', () => {
  const m = M.emptyMask(100, 100);
  M.stampStroke(m, { pts: [[0.5, 0.5]], radius: 0.1 });
  assert.ok(M.coverageAt(m, 0.5, 0.5) > 0.9, 'centre must be fully covered');
  assert.equal(M.coverageAt(m, 0.05, 0.05), 0, 'far corner must stay clear');
});

test('stampStroke connects points so the brush is continuous', () => {
  const m = M.emptyMask(100, 100);
  M.stampStroke(m, { pts: [[0.2, 0.5], [0.8, 0.5]], radius: 0.06 });
  // وسطِ خط باید پوشیده باشد، وگرنه قلم «تکه‌تکه» است
  for (const u of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    assert.ok(M.coverageAt(m, u, 0.5) > 0.9, `gap at u=${u}`);
  }
});

test('stampStroke does not paint outside the stroke radius', () => {
  const m = M.emptyMask(100, 100);
  M.stampStroke(m, { pts: [[0.5, 0.5]], radius: 0.05 });
  // یک شعاع دورتر باید تمیز بماند
  assert.equal(M.coverageAt(m, 0.5, 0.65), 0, 'painted too far vertically');
  assert.equal(M.coverageAt(m, 0.65, 0.5), 0, 'painted too far horizontally');
});

test('stampStroke survives junk strokes without throwing', () => {
  const m = M.emptyMask(20, 20);
  for (const bad of [null, undefined, {}, { pts: null }, { pts: [[NaN, 1]] }, { pts: [], radius: 0.1 }]) {
    assert.doesNotThrow(() => M.stampStroke(m, bad), `threw on ${JSON.stringify(bad)}`);
  }
  assert.equal(M.maskCoverage(m), 0, 'junk must not paint anything');
});

/* ---------------- گشادکردن ---------------- */

test('dilate grows the covered area — negative control on radius', () => {
  const m = M.emptyMask(60, 60);
  M.stampStroke(m, { pts: [[0.5, 0.5]], radius: 0.04 });
  const before = M.maskCoverage(m);
  const grown = M.dilate(m, 4);
  const after = M.maskCoverage(grown);
  assert.ok(after > before, `dilate did not grow: ${before} → ${after}`);
  // و با شعاع صفر هیچ تغییری نباید بدهد
  const same = M.maskCoverage(M.dilate(m, 0));
  assert.equal(same, before, 'radius 0 must be identity');
});

test('dilate keeps the mask format intact', () => {
  const m = M.dilate(M.emptyMask(10, 12), 2);
  assert.equal(m.w, 10);
  assert.equal(m.h, 12);
  assert.equal(m.d.length, 10 * 12 * 4);
});

/* ---------------- نرم‌کردن ---------------- */

test('blur softens hard edges into partial coverage', () => {
  const m = M.emptyMask(60, 60);
  M.stampStroke(m, { pts: [[0.5, 0.5]], radius: 0.08 });
  const soft = M.blur(m, 6);
  // پیکسل‌های مرزی باید مقدار میانی بگیرند (نه صفر، نه ۲۵۵)
  let mid = 0;
  for (let i = 0; i < soft.d.length; i += 4) {
    const v = soft.d[i];
    if (v > 20 && v < 235) mid++;
  }
  assert.ok(mid > 20, `blur produced no soft edge: ${mid} partial pixels`);
  // کنترل منفی: خروجی بلورِ نشده نباید مقدار میانی داشته باشد
  let hardMid = 0;
  for (let i = 0; i < m.d.length; i += 4) {
    const v = m.d[i];
    if (v > 20 && v < 235) hardMid++;
  }
  assert.equal(hardMid, 0, 'sharp mask must be binary');
});

test('blur preserves full coverage at the centre', () => {
  const m = M.emptyMask(80, 80);
  M.stampStroke(m, { pts: [[0.5, 0.5]], radius: 0.2 });
  const soft = M.blur(m, 3);
  assert.ok(M.coverageAt(soft, 0.5, 0.5) > 0.95, 'centre eroded by blur');
});

/* ---------------- ترکیب ---------------- */

test('buildMask combines strokes, grows and softens', () => {
  const m = M.buildMask(80, 80, [
    { pts: [[0.2, 0.2]], radius: 0.05 },
    { pts: [[0.8, 0.8]], radius: 0.05 },
  ], { grow: 2, soft: 2 });
  assert.ok(M.coverageAt(m, 0.2, 0.2) > 0.5, 'first stroke missing');
  assert.ok(M.coverageAt(m, 0.8, 0.8) > 0.5, 'second stroke missing');
  assert.equal(M.coverageAt(m, 0.5, 0.5), 0, 'middle must stay unpainted');
});

test('buildMask with no strokes yields an empty mask — negative control', () => {
  const m = M.buildMask(40, 40, [], { grow: 3, soft: 3 });
  assert.equal(M.maskCoverage(m), 0, 'no strokes must mean no coverage');
  assert.doesNotThrow(() => M.buildMask(40, 40, null));
});

test('maskCoverage reports a sane fraction for a full-canvas stroke', () => {
  const m = M.buildMask(50, 50, [{ pts: [[0.5, 0.5]], radius: 2 }], { grow: 0, soft: 0 });
  assert.ok(M.maskCoverage(m) > 0.99, 'huge brush should cover everything');
  assert.ok(M.maskCoverage(m) <= 1);
});

/* ---------------- معکوس ---------------- */

test('invertMask flips coverage — negative control', () => {
  const m = M.buildMask(40, 40, [{ pts: [[0.5, 0.5]], radius: 0.1 }], { grow: 0, soft: 0 });
  const inv = M.invertMask(m);
  assert.ok(M.coverageAt(m, 0.5, 0.5) > 0.9);
  assert.ok(M.coverageAt(inv, 0.5, 0.5) < 0.1, 'invert did nothing at centre');
  assert.ok(M.coverageAt(inv, 0.05, 0.05) > 0.9, 'invert did not fill the corner');
});

/* ---------------- هم‌خوانی با lsWarp ---------------- */

test('output matches the shape lsWarp expects', () => {
  const m = M.buildMask(32, 20, [{ pts: [[0.5, 0.5]], radius: 0.2 }]);
  // lsWarp این سه فیلد را می‌خواند؛ اگر یکی غایب باشد ماسک بی‌اثر می‌شود
  assert.equal(typeof m.w, 'number');
  assert.equal(typeof m.h, 'number');
  assert.ok(m.d && typeof m.d.length === 'number');
  assert.equal(m.d.length, m.w * m.h * 4);
});
