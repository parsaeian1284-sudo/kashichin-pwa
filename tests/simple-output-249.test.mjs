import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const DP = require('../lib/design-params.js');
const RC = require('../lib/real-core.js');
const R = require('../api/render.js');

test('v2.49 simple output: no rug, very minimal decor, tile hero', () => {
  assert.equal(DP.DEFAULTS.density, 'light');
  assert.deepEqual(DP.decorFor(null), ['plant']);
  for (const p of DP.PRESETS) assert.equal(p.design.density, 'light', p.id);
  for (const k of Object.keys(DP.DENSITY)) assert.ok(!DP.decorFor({density:k}).includes('rug'), k);
  assert.deepEqual(RC.stagePlan('living').map(d=>d.type), ['sofa','plant']);
  assert.deepEqual(RC.stagePlan('bath').map(d=>d.type), ['plant']);
  const frag = DP.promptFragment(null);
  assert.match(frag, /tile is the hero/); assert.match(frag, /mostly uncovered/); assert.match(frag, /NO rug/);
  const prompt = R._internals.buildPrompt({panels:{floor:'x'},room:{},design:{},decorItems:[{type:'rug',x:.5,y:.8}]});
  assert.match(prompt, /NO rug/); assert.ok(!prompt.includes('area rug'));
  const html = fs.readFileSync(new URL('../index.html', import.meta.url),'utf8');
  assert.ok(!html.includes('data-decor="rug"'));
});
