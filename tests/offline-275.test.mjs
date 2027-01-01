import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v2.75 offline: one failed precache file cannot kill SW install', () => {
  const sw = read('sw.js');
  assert.match(sw, /empars-v2\.75/);
  assert.match(sw, /Promise\.allSettled\(ASSETS\.map/);
  assert.doesNotMatch(sw, /addAll\(ASSETS\)/);
  assert.match(sw, /caches\.match\('\.\/index\.html'\)/);
  assert.match(sw, /empars-photos/);
  assert.match(sw, /empars-room-detect-v1/);
});

test('v2.75 offline: cached login opens locally, server session stays separate', () => {
  const auth = read('auth.js');
  assert.doesNotMatch(auth, /OFFLINE_GRACE_MS|offlineUntil|۳۰ روز/);
  assert.match(auth, /if \(c && c\.role\) return c;/);
  assert.match(auth, /if \(unlockFromCache\(\)\) \{ state\.offlineOnly = true; return; \}/);
  assert.match(auth, /function logout\(\) \{\s*\n\s*setManualLock\(true\);\s*\n\s*lock\(/);
  assert.match(auth, /unlockFromCache\(\);\s*\n\s*check\(\);/);
  assert.match(auth, /AbortController/);
  assert.match(auth, /state\.offlineOnly/);
  assert.doesNotMatch(auth, /localStorage.*password/i);
});

test('v2.75 offline: SW registers early from index', () => {
  const html = read('index.html');
  assert.ok(html.indexOf("serviceWorker.register('sw.js')") < html.indexOf('</head>'));
  assert.match(html, /id="appVer">v2\.75/);
});
