/* تست اتصال رابط رندر سه‌بعدی (v2.23)
 * اینجا فقط سیم‌کشی و قاعده‌ها سنجیده می‌شود؛ رندر خودش در
 * tests/render3d.test.mjs با عدد تست شده است.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../room3d.js', import.meta.url), 'utf8');
const api = readFileSync(new URL('../api/render.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('room3d: the panel exposes a separate tile for floor, left, right and far wall', () => {
  for (const id of ['r3dFloor', 'r3dLeft', 'r3dRight', 'r3dBack']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing from panel');
    assert.ok(js.includes("'" + id + "'"), id + ' not wired in room3d.js');
  }
});

test('room3d: room size, grout, gloss and camera are adjustable', () => {
  for (const id of ['r3dW', 'r3dL', 'r3dH', 'r3dGrout', 'r3dGloss', 'r3dYaw', 'r3dPitch', 'r3dQ']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing');
  }
});

test('room3d: script order keeps the engine before its UI', () => {
  const iEngine = html.indexOf('lib/render3d.js');
  const iUi = html.indexOf('room3d.js');
  assert.ok(iEngine > 0 && iUi > iEngine, 'render3d.js must load before room3d.js');
});

test('room3d: the AI button is hidden until the server says it is configured', () => {
  assert.ok(html.includes('id="r3dAi"'), 'AI button missing');
  assert.ok(/id="r3dAi"[^>]*hidden/.test(html), 'AI button must start hidden');
  assert.ok(js.includes('configured'), 'client must probe /api/render for configuration');
});

test('room3d: the browser never carries an API key', () => {
  for (const [name, src] of [['room3d.js', js], ['index.html', html]]) {
    assert.ok(!/sk-[A-Za-z0-9]{10,}/.test(src), name + ' must not contain an API key');
    assert.ok(!/AI_API_KEY\s*=/.test(src), name + ' must not assign AI_API_KEY');
  }
});

test('room3d: AI request sends a downscaled JPEG, not the full canvas', () => {
  assert.ok(js.includes("toDataURL('image/jpeg'"), 'must send a compressed JPEG');
  assert.ok(js.includes('512'), 'must downscale before upload');
  assert.ok(js.includes('70000'), 'must abort a stuck request');
});

test('room3d: engine and UI are precached for offline use', () => {
  assert.ok(sw.includes('./lib/render3d.js'), 'render3d.js missing from precache');
  assert.ok(sw.includes('./room3d.js'), 'room3d.js missing from precache');
});

test('render api: never returns an external image URL to the client', () => {
  // اگر مدل URL داد، سرور خودش دانلود و به dataURL تبدیل می‌کند
  assert.ok(api.includes('arrayBuffer()'), 'server must fetch the remote image itself');
  // نتیجه همیشه به‌صورت dataURL درون‌خطی برمی‌گردد؛ mime از پاسخ سرویس خوانده می‌شود
  assert.ok(/data:\$\{mime\};base64,/.test(api), 'result must be inlined as dataURL');
  assert.ok(!/image:\s*url\b/.test(api), 'must not hand the raw upstream URL to the browser');
});

test('pool: the panel has a tile picker for every pool part', () => {
  const ids = ['r3dPoolWall', 'r3dPoolFloor', 'r3dCoping', 'r3dDeck'];
  for (const id of ids) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing from panel');
    assert.ok(js.includes("'" + id + "'"), id + ' not wired in room3d.js');
  }
  assert.ok(html.includes('id="r3dPool"'), 'pool toggle missing');
});

test('pool: water colour and transparency are adjustable', () => {
  assert.ok(html.includes('id="r3dWaterColor"'), 'water colour missing');
  assert.ok(html.includes('id="r3dWaterA"'), 'water transparency missing');
});

test('pool: the room grows automatically so the pool always fits', () => {
  assert.ok(js.includes('pw + 1.4'), 'room width must adapt to pool width');
  assert.ok(js.includes('pl + 1.8'), 'room length must adapt to pool length');
});

test('props: the panel can pick a room type and turn objects on/off', () => {
  for (const id of ['r3dKind', 'r3dProps']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing');
    assert.ok(js.includes("'" + id + "'"), id + ' not wired');
  }
  // هر شش نوع فضا در سلکت باشد
  for (const k of ['living', 'kitchen', 'bath', 'yard', 'parking', 'facade']) {
    assert.ok(html.includes('value="' + k + '"'), 'room type ' + k + ' missing from the picker');
  }
});

test('props: facade controls exist and the facade space is listed', () => {
  for (const id of ['r3dFacadeBox', 'r3dFrame', 'r3dRowMode', 'r3dDoor', 'r3dWin', 'r3dDoorW', 'r3dDoorH']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing from the facade panel');
  }
  // گزینه‌های پهنای قاب باید همان‌هایی باشند که موتور می‌شناسد
  for (const mode of ['none', 'half', 'one', 'two']) {
    assert.ok(html.includes('value="' + mode + '"'), 'frame mode ' + mode + ' missing');
  }
});

test('props: the facade room appears in «فضاهای من» too', () => {
  const lib = readFileSync(new URL('../lib/spaces.js', import.meta.url), 'utf8');
  assert.ok(lib.includes("id: 'facade'"), 'facade space missing from the room list');
});

test('facade: multi-floor controls are wired', () => {
  for (const id of ['r3dFloors', 'r3dPerFloor', 'r3dFrameStyle', 'r3dWinW', 'r3dWinH', 'r3dSteps', 'r3dPiers']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' missing from the panel');
    assert.ok(js.includes("'" + id + "'"), id + ' not read by room3d.js');
  }
  // پنج گزینه برای طبقات، و سبک‌های واقعی قاب
  for (const v of ['1', '2', '3', '4', '5']) assert.ok(html.includes('id="r3dFloors"') && html.includes('value="' + v + '"'));
  for (const v of ['flush', 'raised', 'recess', 'light', 'wood']) {
    assert.ok(html.includes('value="' + v + '"'), 'frame style ' + v + ' missing');
  }
});
