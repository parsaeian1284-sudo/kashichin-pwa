import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const rate = require(path.join(ROOT, 'lib/ratelimit.js'));

test('allows requests under the limit and blocks the overflow (with both directions checked)', () => {
  const state = new Map();
  const now = 1_000_000;
  const opts = { limit: 3, windowMs: 60_000 };
  // کنترل مثبت: تا سقف باید باز باشد — اگر لیمیتر همه‌چیز را ببندد، تست بعدی بی‌معنی می‌شود
  assert.equal(rate.check(state, 'ip1', now, opts).allowed, true);
  assert.equal(rate.check(state, 'ip1', now + 10, opts).allowed, true);
  const third = rate.check(state, 'ip1', now + 20, opts);
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);
  // حالا سقف پر است → باید بسته شود
  const over = rate.check(state, 'ip1', now + 30, opts);
  assert.equal(over.allowed, false);
  assert.ok(over.retryAfterSec >= 1, 'blocked response must carry a retry hint');
});

test('window slide re-allows after expiry — limiter must not block forever (negative control)', () => {
  const state = new Map();
  const now = 2_000_000;
  const opts = { limit: 1, windowMs: 10_000 };
  assert.equal(rate.check(state, 'k', now, opts).allowed, true);
  assert.equal(rate.check(state, 'k', now + 5_000, opts).allowed, false);
  // بعد از پایان پنجره باید دوباره آزاد شود
  assert.equal(rate.check(state, 'k', now + 10_001, opts).allowed, true);
});

test('keys are independent — a burst on one IP must not block another (negative control)', () => {
  const state = new Map();
  const now = 3_000_000;
  const opts = { limit: 2, windowMs: 60_000 };
  rate.check(state, 'attacker', now, opts);
  rate.check(state, 'attacker', now + 1, opts);
  assert.equal(rate.check(state, 'attacker', now + 2, opts).allowed, false);
  // کنترل منفیِ فرضیهٔ «قفل سراسری»: IP دیگر نباید آسیب ببیند
  assert.equal(rate.check(state, 'victim', now + 3, opts).allowed, true);
});

test('retryAfterSec points at the oldest request in the window', () => {
  const state = new Map();
  const opts = { limit: 2, windowMs: 10_000 };
  rate.check(state, 'k', 4_000_000, opts);
  rate.check(state, 'k', 4_000_500, opts);
  const blocked = rate.check(state, 'k', 4_002_000, opts);
  assert.equal(blocked.allowed, false);
  // قدیمی‌ترین در 4_000_000 → تا 4_010_000 یعنی ۸ ثانیهٔ دیگر
  assert.ok(blocked.retryAfterSec >= 7 && blocked.retryAfterSec <= 9, `retryAfterSec=${blocked.retryAfterSec}`);
});

test('prune removes only fully-expired keys and never drops active traffic (negative control)', () => {
  const state = new Map();
  const now = 5_000_000;
  const w = 60_000;
  state.set('old', [now - w - 1]);   // کاملاً منقضی
  state.set('fresh', [now - 1000]);  // هنوز فعال
  const removed = rate.prune(state, now, w);
  assert.equal(removed, 1);
  // کنترل منفی: رکورد فعال نباید حذف شده باشد
  assert.equal(state.has('fresh'), true);
  assert.equal(state.has('old'), false);
  // ورودی نامعتبر نباید خطا بدهد
  assert.equal(rate.prune(null, now, w), 0);
});

test('check fails open without a state map but still enforces when state exists', () => {
  // بدون state نمی‌توان شمرد → آگاهانه fail-open (نباید خطا بدهد)
  const r = rate.check(null, 'k', Date.now(), { limit: 1, windowMs: 1000 });
  assert.equal(r.allowed, true);
  // اما با state باید واقعاً اجرا شود (کنترل منفی: fail-open نباید به مسیر اصلی سرایت کند)
  const state = new Map();
  assert.equal(rate.check(state, 'k', Date.now(), { limit: 1, windowMs: 1000 }).allowed, true);
  assert.equal(rate.check(state, 'k', Date.now(), { limit: 1, windowMs: 1000 }).allowed, false);
});
