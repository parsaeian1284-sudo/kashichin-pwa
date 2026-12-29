/* v2.63: برند EMPARS در همه‌جای قابل‌مشاهده (نام فایل تاریخی است) */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('EMPARS branding in shell, login, manifest and MOBO greeting', () => {
  const html = read('index.html');
  assert.match(html, /<title>EMPARS/);
  assert.match(html, /<h1>هلدینگ سامان<\/h1>/); assert.match(html, /<span dir="ltr">EMPARS<\/span>/);
  assert.match(html, /ورود به <span dir="ltr">EMPARS<\/span>/);
  assert.match(html, /placeholder="empars"/);
  assert.match(html, /assets\/saman-logo\.png/);
  const man = JSON.parse(read('manifest.json'));
  assert.equal(man.short_name, 'EMPARS');
  assert.match(man.name, /EMPARS/);
  assert.match(read('mobo.js'), /MOBO EMPARS/);
  assert.match(read('api/assist.js'), /استودیوی EMPARS/);
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/empars-logo.svg')));
});

test('settings/about is EMPARS; Holding Saman only at top', () => {
  const html = read('index.html');
  const about = html.slice(html.indexOf('id="aboutModal"'), html.indexOf('id="pickModal"'));
  assert.match(about, /EMPARS \| گروه امپارس/);
  for (const f of ['index.html','manifest.json','app.js','designer.js','mobo.js','api/assist.js']) {
    const t = read(f);
    if(f!=='index.html') assert.ok(!t.includes('هلدینگ سامان'), f);
    assert.ok(!t.includes('کاشی‌چین'), f);
  }
  const env = read('env.js').replace(/\['گروه امپارس','امپارس','کاشی‌چین','هلدینگ سامان'\]/g, '');
  assert.match(env, /h\.textContent = 'هلدینگ سامان'/);
  assert.match(env, /company: 'EMPARS'/);
  assert.match(env, /empars-design\.png/);
});

test('MFS remains only the maker mark on exported photos/settings', () => {
  assert.match(read('lib/watermark.js'), /mfs-logo-black\.png/);
  assert.match(read('index.html'), /mfsSettingsLogo/);
});
