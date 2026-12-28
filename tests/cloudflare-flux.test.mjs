/* تست v2.36: Flux رایگان Cloudflare Workers AI */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../lib/providers.js');
const R = require('../api/render.js');

const CF = { CLOUDFLARE_ACCOUNT_ID: 'acc123', CLOUDFLARE_API_TOKEN: 'tok' };

test('chain: Gemini room then free Cloudflare Flux decor; BFL only fallback', () => {
  assert.deepEqual(P.chainFor({ GEMINI_API_KEY: 'g', ...CF, BFL_API_KEY: 'b' }, 'auto', true),
    [{ provider: 'gemini', role: 'room' }, { provider: 'cloudflare', role: 'decor' }]);
  assert.deepEqual(P.chainFor({ GEMINI_API_KEY: 'g', BFL_API_KEY: 'b' }, 'auto', true),
    [{ provider: 'gemini', role: 'room' }, { provider: 'flux', role: 'decor' }]);
  assert.deepEqual(P.chainFor(CF, 'flux', true), [{ provider: 'cloudflare', role: 'decor' }]);
  assert.deepEqual(P.chainFor(CF, 'auto', false), [{ provider: 'cloudflare', role: 'room' }]);
  /* نصف تنظیم = خاموش */
  assert.deepEqual(P.chainFor({ CLOUDFLARE_ACCOUNT_ID: 'a' }, 'auto', true), []);
  assert.equal(P.fallbackFor({ ...CF, BFL_API_KEY: 'b' }, ['gemini']), 'cloudflare');
  assert.deepEqual(P.missingEnvNames({ GEMINI_API_KEY: 'g', CLOUDFLARE_ACCOUNT_ID: 'a' }),
    ['CLOUDFLARE_API_TOKEN']);
  assert.deepEqual(P.missingEnvNames({ GEMINI_API_KEY: 'g', ...CF }), []);
  assert.equal(P.label('cloudflare'), 'Flux رایگان (Cloudflare)');
  assert.equal(P.defaultModel('cloudflare', {}), '@cf/black-forest-labs/flux-2-klein-4b');
});

test('cloudflare: REST multipart spec and response parsing', () => {
  const s = P.buildCloudflare({ key: 'tok', accountId: 'acc123', prompt: 'place sofa' });
  assert.equal(s.url,
    'https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/black-forest-labs/flux-2-klein-4b');
  assert.equal(s.headers.Authorization, 'Bearer tok');
  assert.equal(s.multipart.kind, 'cloudflare');
  assert.equal(s.multipart.width, 1024);
  const b64 = 'A'.repeat(200);
  assert.deepEqual(P.parseCloudflare({ success: true, result: { image: b64 } }),
    { b64, mime: 'image/png' });
  assert.equal(P.parseCloudflare({ success: false, errors: [{}] }), null);
  assert.equal(P.parseCloudflare({ success: true, result: {} }), null);
});

test('cloudflare resize: server-side shrinks input under 512x512', async () => {
  const sharp = require('sharp');
  const big = await sharp({ create: { width: 1200, height: 900, channels: 3,
    background: { r: 200, g: 180, b: 150 } } }).jpeg().toBuffer();
  assert.deepEqual(R._internals.imageSize(big), { w: 1200, h: 900 });
  const small = await R._internals.resizeForCloudflare(
    { mime: 'image/jpeg', b64: big.toString('base64') });
  const size = R._internals.imageSize(Buffer.from(small.b64, 'base64'));
  assert.ok(size.w <= 511 && size.h <= 511, JSON.stringify(size));
  assert.ok(Math.abs(size.w / size.h - 1200 / 900) < 0.02);
  /* عکس کوچک دست نمی‌خورد */
  const tiny = await sharp({ create: { width: 300, height: 200, channels: 3,
    background: { r: 10, g: 20, b: 30 } } }).png().toBuffer();
  const same = await R._internals.resizeForCloudflare(
    { mime: 'image/png', b64: tiny.toString('base64') });
  assert.equal(same.b64, tiny.toString('base64'));
});
