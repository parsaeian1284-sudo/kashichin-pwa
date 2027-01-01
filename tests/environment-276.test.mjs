import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SV = require('../lib/scene-variants.js');
const RV = require('../room-viewer.js');
const SA = require('../lib/surface-assign.js');
const P = require('../lib/providers.js');
const R = require('../api/render.js');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v2.77 every environment has distinct 3D geometry, fixtures and labels', () => {
  const envs = ['living-floor','room-wall','bath-wall','bath-floor','kitchen','yard-outdoor','pool-inside','pool-around','facade','traditional'];
  assert.deepEqual(Object.keys(RV.SPECS).sort(), envs.slice().sort());
  const signatures = new Set();
  for (const id of envs) {
    const s = RV.specFor(id);
    assert.ok(s.fixtures.length >= 5, id);
    assert.deepEqual(Object.keys(s.labels).sort(), RV.SURFACES.slice().sort(), id);
    signatures.add(JSON.stringify([s.dims, s.ceiling, s.fixtures.map(f => f.c)]));
  }
  assert.equal(signatures.size, envs.length);
  assert.equal(RV.specFor('pool-inside').water, .92);
  assert.equal(RV.specFor('facade').facade, true);
  assert.equal(RV.specFor('traditional').traditional, true);
  assert.deepEqual(Object.keys(RV.PRESETS), ['facing','left','right','back','floor','overview']);
});

test('v2.77 separate surfaces include back wall and exact guided fields', () => {
  assert.deepEqual(SA.SURFACES, ['facing','left','right','back','floor']);
  const a = SA.assign({}, 'back', { name:'x', w:60, h:120, layout:'herringbone', groutMm:3, surfW:3, surfH:4 });
  assert.equal(a.back.layout, 'herringbone'); assert.equal(a.back.surfW, 3);
  const env = read('env.js');
  for (const s of ['ابعاد این سطح چقدر است؟','سایز کاشی چقدر است؟','چیدمان را انتخاب کن','از گالری عکس بده','با دوربین عکس بگیر','کاتالوگ شرکت','عکس کامل بده','برگشت و ویرایش','یک نمونه متفاوت دیگر'])
    assert.ok(env.includes(s), s);
  assert.match(env, /openSurfaceFlow\(surface\)/);
  assert.match(env, /showFinalPhoto/);
  assert.match(env, /stampFinal/);
  assert.doesNotMatch(env, /openFinalPreview\([^)]*saveFinal/);
});

test('v2.77 AI variants rotate architecture camera and light with distinct seeds', () => {
  for (const env of Object.keys(SV.SCENES)) {
    const vars = [0,1,2,3,4,5].map(i => SV.variantFor(env, i, 1000 + i));
    assert.equal(new Set(vars.map(v => v.architecture)).size, 6, env);
    assert.ok(new Set(vars.map(v => v.camera)).size >= 5, env);
    assert.ok(new Set(vars.map(v => v.light)).size >= 5, env);
    assert.notEqual(SV.promptFragment(env, 0, 11), SV.promptFragment(env, 1, 22));
  }
  const body = { environmentId:'bath-wall', variantIndex:2, seed:12345, sceneMode:'sample-environment',
    panels:{floor:'tile 60×120',back:'tile 60×120',left:'plain',right:'plain'}, room:{W:3,L:4,H:2.7},
    tileSpec:{name:'x',w:60,h:120}, layout:'brick', groutMm:2 };
  const prompt = R._internals.buildPrompt(body);
  assert.match(prompt, /SCENE VARIATION bath-wall-/);
  assert.match(prompt, /seed 12345/);
  assert.match(prompt, /genuinely different environment/);
  assert.match(prompt, /exact tile dimensions\/scale/);
  assert.match(prompt, /no rug/);
  const customer = R._internals.buildPrompt({ ...body, sceneMode:'customer-room' });
  assert.match(customer, /PRESERVE the customer room/);
});

test('v2.77 seed reaches supported providers and generation path is obvious', () => {
  assert.equal(P.build('gemini', { key:'k', prompt:'p', b64:'x', seed:42 }).body.generationConfig.seed, 42);
  assert.equal(P.build('cloudflare', { key:'k', accountId:'a', prompt:'p', seed:42 }).multipart.seed, 42);
  assert.equal(P.build('flux', { key:'k', prompt:'p', b64:'x', seed:42 }).body.seed, 42);
  const idx = read('index.html'), env = read('env.js'), css = read('design.css'), sw = read('sw.js');
  assert.match(idx, /id="roomViewerCanvas"/); assert.match(idx, /id="envBuildBtn2"[^>]*>عکس واقعی بساز/);
  assert.match(idx, /id="env3dBtn2">چرخیدن در فضا/);
  assert.match(env, /state\.sceneRound = startVariant \+ \(viewMode === 'same-room' \? 1 : wanted\)/);
  assert.match(env, /variantIndex, seed, sceneMode/);
  assert.match(css, /\.photo-surface[^{]*\{display:none!important\}/);
  assert.match(css, /scrollbar-width:none/);
  assert.match(sw, /room-viewer\.js/); assert.match(sw, /scene-variants\.js/);
  assert.doesNotMatch(idx + env, /موجودی/);
});

test('v2.77 polish uses bevelled fixtures, materials and clean controls', () => {
  const all = Object.values(RV.SPECS).flatMap(s => s.fixtures);
  const types = new Set(all.map(f => f.type));
  for (const t of ['rbox','torus','tube','lathe','shadow','sphere','disc']) assert.ok(types.has(t), t);
  const kinds = new Set(all.map(f => f.kind));
  for (const k of ['mirror','glass','water','fabric','wood','stone','ceramic','metal','lamp']) assert.ok(kinds.has(k), k);
  assert.ok(RV.specFor('bath-wall').fixtures.some(f => f.kind === 'mirror'));
  assert.ok(RV.specFor('bath-wall').fixtures.some(f => f.kind === 'glass'));
  const room = read('room-viewer.js'), css = read('design.css'), app = read('app.js'), env = read('env.js');
  assert.match(room, /سطح کاشی/); assert.match(room, /زاویه دید/);
  assert.match(room, /hideSelection/); assert.match(env, /snapshot\(\{clean:true\}\)/);
  assert.match(css, /\.room3d-surfaces\{display:grid;grid-template-columns:repeat\(5/);
  assert.match(css, /\.room3d-views\{display:grid;grid-template-columns:repeat\(6/);
  assert.match(css, /\.toast\{top:calc\(76px/);
  assert.match(css, /body\.kc-more \.env-sheet\{display:block!important;position:fixed/);
  assert.match(app, /ar\.left - br\.left/);
});
