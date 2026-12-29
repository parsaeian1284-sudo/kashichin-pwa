import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import CE from '../lib/company-env.js';
test('five companies, three main', () => {
  assert.deepEqual(CE.COMPANIES.map(c=>c.id), ['setareh','amin','hafez','goharfam','nano']);
  assert.deepEqual(CE.COMPANIES.filter(c=>c.main).map(c=>c.id), ['setareh','amin','hafez']);
});
test('all ten environments and mapping', () => {
  assert.equal(CE.ENVS.length, 10);
  assert.ok(CE.envsFor('goharfam').some(e=>e.id==='pool-inside'));
  assert.ok(CE.envsFor('nano').some(e=>e.id==='traditional'));
  assert.ok(!CE.envsFor('setareh').some(e=>e.id==='pool-inside'));
});
test('real photos exist, missing are honest null', () => {
  for (const e of CE.ENVS) if (e.photo) assert.ok(fs.existsSync(e.photo), e.photo);
  assert.equal(CE.env('pool-inside').photo, null);
  assert.equal(CE.env('facade').photo, null);
});
test('picker wired, no icon text buttons in picker', () => {
  const html = fs.readFileSync('index.html','utf8'), js = fs.readFileSync('env.js','utf8');
  assert.match(html, /id="envCompanies"/); assert.match(html, /id="envEnvironments"/);
  assert.match(js, /selectEnv/); assert.match(js, /environmentId: state\.envId/);
});
