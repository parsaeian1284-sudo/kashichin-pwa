/* v2.49: فقط MOBO — گزینهٔ تکراری «دستیار» حذف شد */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html'), sw = read('sw.js'), envCss = read('env.css');

test('duplicate assistant option removed, only MOBO remains', () => {
  for (const gone of ['id="btnAssist"', 'id="assistModal"', 'id="rmAssistBtn"', 'دستیار پیشنهاد', '<span>دستیار</span>', 'src="assist.js"'])
    assert.ok(!html.includes(gone), gone + ' must be gone');
  assert.ok(!envCss.includes('.assist-fab'));
  assert.ok(!sw.includes("'./assist.js'"));
  assert.match(html, /src="mobo\.js"/);
  assert.match(read('mobo.js'), /btn\.id = 'moboBtn'/);
  assert.match(read('mobo.js'), /<span>MOBO<\/span>/);
});

test('v2.49 version labels', () => {
  assert.equal(JSON.parse(read('package.json')).version, '2.66.0');
  assert.match(html, /id="appVer">v2.66</);
  assert.match(sw, /empars-v2.66-r2/);
});
