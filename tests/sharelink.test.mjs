import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../lib/sharelink.js');

/* btoa/atob در Node ۱۶+ هست، ولی برای اطمینان از globalThis می‌خوانیم */
const hasBtoa = typeof btoa === 'function';
if (!hasBtoa) {
  globalThis.btoa = s => Buffer.from(s, 'binary').toString('base64');
  globalThis.atob = s => Buffer.from(s, 'base64').toString('binary');
}

const STATE = {
  roomId: 'ls-living-beige', floorId: 'am-960905-60120',
  wallId: 'hf-112', grout: 2, offset: '50', real: true, split: 0.5, tab: 'spaces',
};

/* ---------------- رفت و برگشت ---------------- */

test('encode → decode round-trips every field', () => {
  const token = S.encode(STATE);
  assert.ok(token.length > 0);
  const back = S.decode(token);
  assert.deepEqual(back.roomId, STATE.roomId);
  assert.deepEqual(back.floorId, STATE.floorId);
  assert.deepEqual(back.wallId, STATE.wallId);
  assert.equal(back.grout, 2);
  assert.equal(back.offset, '50');
  assert.equal(back.real, true);
  assert.equal(back.split, 0.5, 'split must survive the /100 round-trip');
  assert.equal(back.tab, 'spaces');
});

test('the token is URL-safe — no +, /, or =', () => {
  // اگر + یا / بماند، در خیلی از اپ‌های پیام‌رسان لینک می‌شکند
  for (let i = 0; i < 40; i++) {
    const tok = S.encode({ roomId: 'ls-' + i, floorId: 'x'.repeat(i * 3), grout: i % 7 });
    assert.match(tok, /^[A-Za-z0-9_-]+$/, `unsafe token: ${tok}`);
  }
});

test('a broken token returns null, never throws — negative control', () => {
  for (const bad of [null, undefined, '', '!!!', 'a b c', 'xxxxx', 123, {}, []]) {
    assert.doesNotThrow(() => S.decode(bad), `threw on ${String(bad)}`);
    assert.equal(S.decode(bad), null, `accepted junk: ${String(bad)}`);
  }
});

test('a token from a future version is rejected, not guessed', () => {
  // بسازیم یک توکن با نسخهٔ ۹۹
  const fake = globalThis.btoa(JSON.stringify({ v: 99, r: 'x' }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(S.decode(fake), null, 'unknown version must be refused');
  // کنترل منفی: همان محتوا با نسخهٔ درست باید قبول شود
  const good = globalThis.btoa(JSON.stringify({ v: S.VERSION, r: 'x' }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(S.decode(good).roomId, 'x');
});

/* ---------------- ساخت و خواندن نشانی ---------------- */

test('buildUrl puts the state in the hash, not the query', () => {
  const url = S.buildUrl('https://example.com/app/', STATE);
  assert.ok(url.includes('#d='), 'state must live in the hash');
  assert.ok(!url.includes('?d='), 'must not leak into the query string');
  // hash به سرور نمی‌رود → در لاگ Vercel نمی‌افتد
  const hash = url.split('#')[1];
  assert.match(hash, /^d=[A-Za-z0-9_-]+$/);
});

test('buildUrl drops any previous hash or query', () => {
  const url = S.buildUrl('https://example.com/app/?x=1#old', STATE);
  assert.ok(!url.includes('?x=1'), 'old query must be dropped');
  assert.ok(!url.includes('#old'), 'old hash must be dropped');
  assert.equal(url.split('#').length, 2, 'exactly one hash');
});

test('parseHash accepts both #d=TOKEN and a bare token', () => {
  const token = S.encode(STATE);
  assert.equal(S.parseHash('#d=' + token).roomId, STATE.roomId);
  assert.equal(S.parseHash('d=' + token).roomId, STATE.roomId);
  // کنترل منفی: hash نامربوط نباید طرح جعلی بسازد
  assert.equal(S.parseHash('#tab=spaces'), null);
  assert.equal(S.parseHash(''), null);
  assert.equal(S.parseHash(null), null);
});

test('a full round-trip through a URL keeps the design intact', () => {
  const url = S.buildUrl('https://saman.ir/', STATE);
  const hash = '#' + url.split('#')[1];
  const back = S.parseHash(hash);
  assert.deepEqual(
    [back.roomId, back.floorId, back.grout, back.offset],
    [STATE.roomId, STATE.floorId, STATE.grout, STATE.offset]
  );
});

/* ---------------- اندازه ---------------- */

test('a realistic design link stays short enough for messaging apps', () => {
  const url = S.buildUrl('https://kashichin.vercel.app/', STATE);
  assert.ok(S.isSafeLength(url), `link too long: ${url.length} chars`);
  assert.ok(url.length < 260, `expected a short link, got ${url.length}`);
});

test('isSafeLength enforces the 1900-char ceiling — negative control', () => {
  assert.equal(S.isSafeLength('x'.repeat(1900)), true);
  assert.equal(S.isSafeLength('x'.repeat(1901)), false);
  assert.equal(S.isSafeLength(null), true, 'empty must not be flagged unsafe');
});

test('an absurdly long id is truncated instead of blowing the URL', () => {
  const huge = { roomId: 'r'.repeat(5000), floorId: 'f'.repeat(5000) };
  const url = S.buildUrl('https://x.ir/', huge);
  assert.ok(S.isSafeLength(url), `truncation failed: ${url.length} chars`);
});

/* ---------------- آرگومان‌های ناقص ---------------- */

test('an empty state still produces a valid, minimal token', () => {
  const tok = S.encode({});
  assert.ok(tok.length > 0, 'empty state must still encode');
  const back = S.decode(tok);
  assert.deepEqual(back, {}, 'no fields, no invented values');
});

test('junk state does not throw', () => {
  for (const j of [null, undefined, {}, 5, 'str']) {
    assert.doesNotThrow(() => S.encode(j), `threw on ${String(j)}`);
  }
});

test('grout and split are clamped to sane ranges', () => {
  const back = S.decode(S.encode({ grout: 999, split: 5 }));
  assert.ok(back.grout <= 20, `grout not clamped: ${back.grout}`);
  // split بیرون از بازه بنیان نباید تولید شود
  assert.ok(back.split === undefined || (back.split > 0 && back.split < 1),
    `split not clamped: ${back.split}`);
});
