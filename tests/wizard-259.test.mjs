import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('v2.63 MOBO wizard asks design/layout/size/env/walls then generates', () => {
  const idx = read('index.html'), css = read('studio.css'), env = read('env.js');
  assert.match(idx, /id="kcWizard"/);
  assert.match(idx, /قدم‌به‌قدم با MOBO بساز/);
  for (const step of ['طرح', 'چیدمان', 'سایز', 'محیط', 'دیوارها و کف', 'ساخت'])
    assert.ok(env.includes(`'${step}'`), step);
  assert.match(env, /نوع چیدمانش چه باشد؟/);
  assert.match(env, /سایز کاشی چقدر است؟/);
  assert.match(env, /کجا ببینیمش؟/);
  assert.match(env, /چند وجه دارد؟ هر کدام چه طرحی؟/);
  assert.match(env, /اطلاعات کامل شد؛ بسازمش؟/);
  assert.match(env, /چند عکس بسازم؟/); assert.match(env, /عکس را بساز/);
  // environments parsa named are all offered via company-env list
  for (const e of ['room-wall', 'kitchen', 'facade', 'yard-outdoor', 'bath-wall'])
    assert.ok(env.includes(`'${e}'`), e);
  // bathroom defaults to three walls, each with its own design controls
  assert.match(env, /'bath-wall': \['facing','left','right'\]/);
  assert.match(env, /data-wz-same/); assert.match(env, /data-wz-upload/); assert.match(env, /data-wz-catalog/);
  // generation keeps chosen layout and unselected surfaces stay plain
  assert.match(env, /generateSamples\(wzSampleCount, \{ wizard: true, quality: wzQuality \}\)/);
  assert.match(env, /wizardVariants/);
  assert.match(env, /plain surface, keep completely unchanged, no tile/);
  assert.match(css, /\.kc-wizard\{/); assert.match(css, /\.wz-card\{/);
  assert.equal(JSON.parse(read('package.json')).version, '2.74.0');
  assert.match(read('sw.js'), /empars-v2.74/);
});
test('v2.63 save generated image to photo album', () => {
  const env = read('env.js'), css = read('studio.css');
  assert.match(env, /async function saveToAlbum/);
  assert.match(env, /ذخیره در آلبوم عکس/);
  assert.match(env, /navigator\.canShare\(\{ files: \[file\] \}\)/);
  assert.match(env, /kc-rm-album/); assert.match(env, /sample-album/);
  assert.match(css, /\.sample-album\{/);
});
test('v2.63 company catalog photos classified by size', () => {
  const env = read('env.js');
  assert.match(env, /optgroup label="سایز/);
  assert.match(env, /env-cat-size/);
  assert.match(env, /از کاتالوگ شرکت، بر اساس سایز/);
});
