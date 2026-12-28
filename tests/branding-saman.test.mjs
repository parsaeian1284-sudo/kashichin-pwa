/* v2.42: برند هلدینگ سامان در همه‌جای قابل‌مشاهده */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('Holding Saman branding in shell, manifest and MOBO greeting', () => {
  const html = read('index.html');
  assert.match(html, /<title>هلدینگ سامان/);
  assert.match(html, /<h1>هلدینگ سامان<\/h1>/);
  assert.match(html, /assets\/saman-logo\.png/);
  const man = JSON.parse(read('manifest.json'));
  assert.equal(man.short_name, 'هلدینگ سامان');
  assert.match(man.name, /هلدینگ سامان/);
  assert.match(read('mobo.js'), /MOBO هلدینگ سامان/);
  assert.match(read('api/assist.js'), /هلدینگ سامان/);
});

test('no EMPARS brand in user-visible sources (migration strings excepted)', () => {
  for (const f of ['index.html','manifest.json','app.js','designer.js','plan.js','liveSpace.js','env.js']) {
    const t = read(f).replace(/\['گروه امپارس','امپارس','EMPARS','کاشی‌چین'\]/g, '');
    assert.ok(!t.includes('امپارس'), f);
    assert.ok(!t.includes('EMPARS'), f);
  }
  assert.match(read('env.js'), /company: 'هلدینگ سامان'/);
  assert.match(read('env.js'), /saman-design\.png/);
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/saman-logo.png')));
  assert.ok(!fs.existsSync(path.join(ROOT, 'assets/empars-logo.png')));
});
