import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const R = require('../lib/relief.js');

/* ---------------- رنگ ---------------- */

test('hexToRgb accepts #rgb and #rrggbb, rejects junk', () => {
  assert.deepEqual(R.hexToRgb('#fff'), { r: 255, g: 255, b: 255 });
  assert.deepEqual(R.hexToRgb('#1a2b3c'), { r: 26, g: 43, b: 60 });
  assert.deepEqual(R.hexToRgb('1a2b3c'), { r: 26, g: 43, b: 60 }, 'hash optional');
  // کنترل منفی: ورودی خراب نباید crash کند و نباید رنگ جعلی بسازد
  for (const junk of [null, undefined, '', '#12', 'zzzzzz', {}, '#12345']) {
    const c = R.hexToRgb(junk);
    assert.deepEqual(c, { r: 128, g: 128, b: 128 }, `junk ${String(junk)} → grey`);
  }
});

test('shade never leaves the 0..255 range — negative control on overshoot', () => {
  assert.equal(R.shade('#ffffff', 2), '#ffffff', 'clamped at white');
  assert.equal(R.shade('#000000', 1.9), '#000000', 'black stays black');
  assert.equal(R.shade('#808080', 0), '#000000');
  assert.equal(R.shade('#808080', 1), '#808080', 'factor 1 is identity');
  // کنترل منفی: ضریب خراب نباید رنگ را نابود کند
  assert.equal(R.shade('#123456', NaN), '#123456');
  assert.equal(R.shade('#123456', undefined), '#123456');
});

test('mix interpolates and clamps out-of-range t', () => {
  assert.equal(R.mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(R.mix('#000000', '#ffffff', 0), '#000000');
  assert.equal(R.mix('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(R.mix('#000000', '#ffffff', 5), '#ffffff', 't>1 clamps');
  assert.equal(R.mix('#000000', '#ffffff', -3), '#000000', 't<0 clamps');
});

test('luminance is perceptual, not a plain average — negative control', () => {
  assert.ok(Math.abs(R.luminance('#ffffff') - 1) < 1e-9);
  assert.equal(R.luminance('#000000'), 0);
  // سبزِ خالص برای چشم روشن‌تر از آبیِ خالص است؛ میانگین ساده این را نمی‌فهمد
  assert.ok(R.luminance('#00ff00') > R.luminance('#0000ff'));
  assert.ok(Math.abs(R.luminance('#808080') - 0.502) < 0.01);
});

/* ---------------- تصادفی پایدار ---------------- */

test('rng is deterministic for a seed and differs across seeds', () => {
  const a = R.rng(42), b = R.rng(42), c = R.rng(43);
  const seqA = [a(), a(), a(), a()];
  const seqB = [b(), b(), b(), b()];
  assert.deepEqual(seqA, seqB, 'same seed → same sequence');
  // کنترل منفی: اگر بذر نادیده گرفته شود، دنباله‌ها یکسان می‌شوند
  assert.notDeepEqual(seqA, [c(), c(), c(), c()], 'different seed → different sequence');
});

test('rng stays inside [0,1) for many draws', () => {
  const r = R.rng(7);
  for (let i = 0; i < 5000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1, `out of range: ${v}`);
  }
});

test('hashStr is stable and distinguishes near-identical input', () => {
  assert.equal(R.hashStr('tile-1'), R.hashStr('tile-1'));
  assert.notEqual(R.hashStr('tile-1'), R.hashStr('tile-2'));
  assert.notEqual(R.hashStr('a'), R.hashStr('A'), 'case matters');
  assert.equal(typeof R.hashStr(null), 'number', 'junk must not throw');
});

/* ---------------- نوسان رنگ ---------------- */

test('toneFactor is bounded and centred on 1', () => {
  // میانگین باید نزدیک ۱ باشد وگرنه کل کاشی روشن/تیره می‌شود
  const r = R.rng(11);
  let sum = 0;
  const N = 10000;
  const seen = new Set();
  for (let i = 0; i < N; i++) {
    const f = R.toneFactor(r, 0.05);
    assert.ok(f >= 0.95 - 1e-9 && f <= 1.05 + 1e-9, `out of band: ${f}`);
    sum += f;
    seen.add(f.toFixed(5));
  }
  const variety = seen.size;
  const mean = sum / N;
  assert.ok(Math.abs(mean - 1) < 0.01, `mean drifted: ${mean}`);
  /* کنترل منفیِ حیاتی: اگر تابع همیشه ۱ برگرداند، بازه و میانگین هر دو سبز
   * می‌مانند ولی هیچ کاشی رنگی عوض نمی‌کند. پس باید تنوع را هم بسنجیم. */
  assert.ok(variety > N * 0.3, `tone variety collapsed: ${variety} of ${N}`);
});

test('toneFactor(_,0) is exactly 1 — the negative control', () => {
  const r = R.rng(3);
  for (let i = 0; i < 50; i++) assert.equal(R.toneFactor(r, 0), 1);
  // و amount بزرگ نباید از سقف ۱۲٪ رد شود (وگرنه «لکه‌لکه» می‌شود)
  const big = R.toneFactor(() => 1, 5);
  assert.ok(big <= 1.12 + 1e-9, `cap ignored: ${big}`);
});

test('shouldVaryTone exempts flat mono tiles', () => {
  assert.equal(R.shouldVaryTone('marble'), true);
  assert.equal(R.shouldVaryTone(''), true);
  // کنترل منفی: تک‌رنگِ صاف نباید نوسان بگیرد
  assert.equal(R.shouldVaryTone('mono'), false);
  assert.equal(R.shouldVaryTone('SOLID'), false);
});

/* ---------------- بندکشی ---------------- */

test('recessBands returns nothing at zero width — negative control', () => {
  assert.deepEqual(R.recessBands(0), [], 'no grout → no shadows');
  assert.deepEqual(R.recessBands(0, 'br'), []);
});

test('recessBands places shadow opposite the light', () => {
  const tl = R.recessBands(2, 'tl');
  const br = R.recessBands(2, 'br');
  assert.equal(tl.length, 4);
  const tlShadow = tl.filter(b => !b.light).map(b => b.side).sort();
  const brShadow = br.filter(b => !b.light).map(b => b.side).sort();
  assert.deepEqual(tlShadow, ['left', 'top'], 'light from top-left → shadow top+left');
  // کنترل منفی: اگر جهت نور نادیده گرفته شود، این دو یکسان می‌شوند
  assert.notDeepEqual(tlShadow, brShadow, 'flipping the light must flip the shadows');
  assert.deepEqual(brShadow, ['bottom', 'right']);
});

test('recessBands thickness is clamped so 1px and 99px look sane', () => {
  const thin = R.recessBands(0.01);
  const thick = R.recessBands(999);
  assert.ok(thin.length === 4 && thin[0].size >= 0.5, 'very thin grout still visible');
  assert.ok(thick[0].size <= 4, `runaway thickness: ${thick[0].size}`);
  assert.ok(R.recessBands(2).every(b => b.alpha > 0 && b.alpha < 1));
});

test('bevelColors keeps inner lighter and outer darker than the face', () => {
  const c = R.bevelColors('#9a8f7d');
  assert.equal(c.face, '#9a8f7d');
  assert.ok(R.luminance(c.inner) > R.luminance(c.face), 'inner edge must be lighter');
  assert.ok(R.luminance(c.outer) < R.luminance(c.face), 'outer edge must be darker');
  // کنترل منفی: اگر پخ بی‌اثر باشد هر سه یکی می‌شوند و کاشی تخت می‌ماند
  assert.notEqual(c.inner, c.outer);
});

/* ---------------- نقشهٔ ارتفاع ---------------- */

test('flat surface yields the exact straight-up normal — the negative control', () => {
  // این مهم‌ترین تست است: اگر سطح تخت نرمالِ کج بدهد، کل تصویر خاکستری/کج می‌شود
  for (const k of [0, 0.5, 1, 4, 8]) {
    const n = R.normalFromHeights(0.5, 0.5, 0.5, 0.5, k);
    assert.deepEqual(n, { x: 0, y: 0, z: 1 }, `flat at strength ${k}`);
  }
  const z = R.normalFromHeights(1, 1, 1, 1);
  assert.equal(z.x, 0); assert.equal(z.y, 0); assert.equal(z.z, 1);
});

test('normal tilts away from a raised neighbour', () => {
  // همسایهٔ راست بلندتر است → سطح به چپ می‌خوابد → x منفی
  const right = R.normalFromHeights(0, 1, 0.5, 0.5, 1);
  assert.ok(right.x < 0, `expected negative x, got ${right.x}`);
  // کنترل منفی: اگر علامت اشتباه باشد، جهت نور هم برعکس می‌شود
  const left = R.normalFromHeights(1, 0, 0.5, 0.5, 1);
  assert.ok(left.x > 0);
});

test('normal is always unit length', () => {
  const r = R.rng(5);
  for (let i = 0; i < 2000; i++) {
    const n = R.normalFromHeights(r(), r(), r(), r(), 0.3 + r() * 6);
    const len = Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z);
    assert.ok(Math.abs(len - 1) < 1e-9, `not unit: ${len}`);
    assert.ok(n.z > 0, 'normal must face the viewer');
  }
});

test('isGrout threshold behaves, including at the boundary', () => {
  assert.equal(R.isGrout(0, 0.35), true);
  assert.equal(R.isGrout(0.9, 0.35), false);
  assert.equal(R.isGrout(0.35, 0.35), false, 'exactly at threshold is not grout');
  assert.equal(R.isGrout(0.34, 0.35), true);
  assert.equal(R.isGrout(0, undefined), true, 'default threshold applies');
});

test('lightFromNormal leaves flat surfaces untouched — negative control', () => {
  // سطح تخت نباید سایه بگیرد، وگرنه کاشیِ صاف لکه‌دار می‌شود
  const flat = R.lightFromNormal({ x: 0, y: 0, z: 1 }, 0.5);
  assert.ok(Math.abs(flat - 1) < 1e-9, `flat shaded: ${flat}`);
  // گودیِ رو به تاریکی باید تیره‌تر شود
  const dark = R.lightFromNormal({ x: 0.6, y: 0.5, z: 0.6 }, 0.8);
  assert.ok(dark < 1, `shallow facing light should brighten, got ${dark}`);
  // و در هیچ حالتی خارج از بازهٔ امن نرود
  const extreme = R.lightFromNormal({ x: -1, y: -1, z: 0 }, 99);
  assert.ok(extreme >= 0.35 && extreme <= 1.45, `unclamped: ${extreme}`);
  assert.equal(R.lightFromNormal(null), 1, 'junk input is neutral');
});

/* ---------------- ترکیب واقع‌گرایی ---------------- */

test('a full tile pass stays within safe limits and varies — end to end', () => {
  const r = R.rng(R.hashStr('goharfam/marble-03'));
  const tones = [], lights = [];
  for (let i = 0; i < 200; i++) {
    tones.push(R.toneFactor(r, R.DEFAULT_RELIEF.toneAmount));
    /* یک لبهٔ واقعی را شبیه‌سازی می‌کنیم: رویهٔ کاشی (ارتفاع ۱) کنار گودال
     * بندکشی (ارتفاع ۰.۰۵). اگر هر دو طرف هم‌ارتفاع باشند گرادیانی نیست و
     * همان سطح تخت است — آن حالت در تست «flat» جدا آزموده شده. */
    const face = 1, groove = 0.05;
    const n = i % 2 ? R.normalFromHeights(face, groove, face, groove, 1)
                    : R.normalFromHeights(groove, face, groove, face, 1);
    lights.push(R.lightFromNormal(n, 0.5));
  }
  const uniq = new Set(tones.map(t => t.toFixed(4)));
  assert.ok(uniq.size > 100, `tone variety too low: ${uniq.size}`);
  assert.ok(tones.every(t => t >= 0.95 - 1e-9 && t <= 1.05 + 1e-9));
  assert.ok(lights.every(l => l >= 0.35 && l <= 1.45));
  // لبهٔ بندکشی باید هم روشن هم تیره بسازد، نه یکدست
  assert.ok(Math.max(...lights) - Math.min(...lights) > 0.01, 'no shading contrast at the grout edge');
});
