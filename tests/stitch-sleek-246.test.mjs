/* v2.49: الگوی Stitch/Sleek — واریانت، یک CTA، توکن DESIGN.md، فقط MOBO */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html'), css = read('env.css'), env = read('env.js');

test('first screen typography-only surface picker, no hero variants', () => {
  assert.ok(!html.includes('data-hero-preset') && !html.includes('env-hero-cap'));
  const picker = html.slice(html.indexOf('surf-picker'), html.indexOf('env-overlay'));
  assert.ok(!picker.includes('<svg') && !picker.includes('<img'), 'picker is typography only');
  assert.match(picker, /دیوار روبه‌رو/); assert.match(picker, /دیوار چپ/);
  assert.match(picker, /دیوار راست/); assert.match(picker, />کف</);
});

test('one gold CTA, neutral glass side actions, soft radii', () => {
  assert.match(css, /--kc-radius:28px/);
  assert.match(css, /body\.kc-simple #envTileBtn,body\.kc-simple #envShareBtn\{[^}]*rgba\(255,255,255,\.16\)/);
  assert.match(css, /body\.kc-simple #envBuildBtn\{flex:1\.35/);
  assert.match(css, /\.surf-head b\{[^}]*font-size:30px/);
});

test('DESIGN.md tokens exist and only MOBO assistant remains', () => {
  const design = read('DESIGN.md');
  assert.match(design, /accent: "#f2c94c"/);
  assert.match(design, /sheet: 28px/);
  assert.ok(!html.includes('id="btnAssist"') && !html.includes('دستیار پیشنهاد'));
  assert.match(html, /src="mobo\.js"/);
  assert.equal(JSON.parse(read('package.json')).version, '2.64.0');
});
