import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeSandbox() {
  const storage = new Map();
  const makeCtx = (w = 64, h = 64) => {
    const buf = new Uint8ClampedArray(w * h * 4);
    return {
      canvas: { width: w, height: h },
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      direction: 'ltr',
      clearRect() {},
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      arcTo() {},
      ellipse() {},
      quadraticCurveTo() {},
      rect() {},
      clip() {},
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      setLineDash() {},
      fill() {},
      stroke() {},
      fillText() {},
      drawImage() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      createImageData(iw, ih) { return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }; },
      getImageData(x, y, iw, ih) { return { width: iw, height: ih, data: buf.slice(0, iw * ih * 4) }; },
      putImageData() {},
    };
  };
  const makeEl = () => ({
    style: {},
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    dataset: {},
    value: '0',
    checked: false,
    hidden: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    width: 100,
    height: 100,
    children: [],
    parentElement: { clientWidth: 400 },
    appendChild(c) { this.children.push(c); return c; },
    append(...cs) { this.children.push(...cs); },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getContext() { return makeCtx(this.width, this.height); },
    toDataURL() { return 'data:image/jpeg;base64,'; },
    toBlob(cb) { cb(null); },
  });
  const els = new Map();
  const getEl = k => {
    if (!els.has(k)) els.set(k, makeEl());
    return els.get(k);
  };
  const doc = {
    documentElement: { classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } },
    querySelector: s => getEl(s),
    querySelectorAll: () => [],
    getElementById: id => getEl('#' + id),
    createElement: () => makeEl(),
    addEventListener() {},
    fonts: null,
  };
  const ctx = {
    console,
    Math, Number, String, Array, Object, Set, Map, JSON, Date, Intl, Promise, Uint8Array, Float32Array, Uint8ClampedArray,
    TextEncoder, atob, encodeURIComponent,
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame() {},
    scrollTo() {},
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
    },
    Image: class { constructor() { this.complete = true; this.naturalWidth = 0; this.naturalHeight = 0; } addEventListener() {} },
    document: doc,
    navigator: {},
    location: { origin: 'http://localhost' },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  for (const file of ['app.js', 'liveSpace.js', 'plan.js', 'designer.js', 'assist.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), ctx, { filename: file });
  }
  vm.runInContext(`
    db = {
      tiles: [
        { id: 't1', name: 'Tile 60', brand: 'B', w: 60, h: 60, perBox: 4, boxM2: 1.44, grout: 2, groutColor: '#d8d2c4' },
        { id: 't2', name: 'Wood 20x120', brand: 'B', w: 20, h: 120, perBox: 6, boxM2: 1.44, grout: 2, groutColor: '#d8d2c4' },
      ],
      selRoom: 't1',
      selPreview: 't1',
      ui: { groutColor: '#d8d2c4', room: { type: 'wc', wallId: 't1', wallIds: { back: 't1', front: 't1', left: 't1', right: 't1' } } },
    };
  `, ctx);
  return ctx;
}

const sb = makeSandbox();

test('rectUnionArea computes exact union without double-counting overlaps', () => {
  assert.equal(sb.rectUnionArea([]), 0);
  assert.equal(sb.rectUnionArea([{ x: 0, y: 0, w: 100, h: 20 }]), 2000);
  // Two identical overlapping rects should equal area of one
  assert.equal(sb.rectUnionArea([
    { x: 10, y: 10, w: 80, h: 20 },
    { x: 10, y: 10, w: 80, h: 20 },
  ]), 1600);
  // Partial overlap: 100*20 + 100*20 - 50*20 = 3000
  assert.equal(sb.rectUnionArea([
    { x: 0, y: 0, w: 100, h: 20 },
    { x: 50, y: 0, w: 100, h: 20 },
  ]), 3000);
});

test('statsFor handles 0, 50, 369, rot and overlapping openings without double-counting', () => {
  const tile = { id: 't1', w: 60, h: 60, perBox: 4, boxM2: 1.44 };
  // Exact 300x300 with 60x60 tile and 0mm grout = 25 tiles, 0 cuts
  const exact = sb.statsFor(tile, 300, 300, '0', 0, 0);
  assert.equal(exact.tiles, 25);
  assert.equal(exact.cuts, 0);
  assert.equal(exact.boxes, 7); // ceil(25/4) = 7

  // 369 offset on 300x300 produces cuts on shifted rows
  const s369 = sb.statsFor(tile, 300, 300, '369', 10, 2);
  assert.ok(s369.tiles > 25 && s369.cuts > 0);

  // Overlapping openings must not reduce netM2 or tiles twice
  const oneOp = sb.statsFor(tile, 300, 300, '0', 0, 0, {
    openings: [{ kind: 'door', x: 60, y: 60, w: 60, h: 60 }],
  });
  const dupOp = sb.statsFor(tile, 300, 300, '0', 0, 0, {
    openings: [
      { kind: 'door', x: 60, y: 60, w: 60, h: 60 },
      { kind: 'door', x: 60, y: 60, w: 60, h: 60 },
    ],
  });
  assert.equal(oneOp.tiles, 24);
  assert.equal(dupOp.tiles, 24);
  assert.equal(dupOp.netM2, oneOp.netM2);

  // rot swaps w and h for rectangular tiles (20x120 in a 120x20 room)
  const rectTile = { id: 't2', w: 20, h: 120, perBox: 6, boxM2: 1.44 };
  const normal = sb.statsFor(rectTile, 120, 20, '0', 0, 0);
  const rotated = sb.statsFor(rectTile, 120, 20, 'rot', 0, 0);
  assert.equal(normal.tiles, 6);
  assert.equal(rotated.tiles, 1);
  assert.equal(rotated.cuts, 0);
});

test('wallSummary groups by tile ID instead of summing 4 separate box ceil()s', () => {
  // 160x200 room, 240cm wallH, 60x60 tile (4 per box):
  // W=160 -> 3*4 = 12 tiles per wall -> 2 walls = 24 tiles
  // L=200 -> 4*4 = 16 tiles per wall -> 2 walls = 32 tiles
  // Total = 56 tiles (+0% waste -> 56/4 = 14 boxes).
  // Separate ceil per wall would give: ceil(12/4)*2 + ceil(16/4)*2 = 6+8 = 14;
  // With 10% waste: 12*1.1=14 -> 4 boxes*2=8, 16*1.1=18 -> 5 boxes*2=10 => 18 boxes!
  // Grouped: 56*1.1 = 62 -> ceil(62/4) = 16 boxes (saves 2 phantom boxes!).
  const ws = sb.wallSummary(160, 200, 240, '0', 10);
  assert.equal(ws.tot.tiles, 56);
  assert.equal(ws.tot.boxes, 16);
  assert.equal(ws.groups.length, 1);
});

test('startCost finds lower-cost start offset and handles >400 rows without silent truncation', () => {
  const tile = { id: 't1', w: 60, h: 60 };
  // Room 100x100 with 60x60 tile: start (0,0) has 1 full + 3 cuts (2 narrow 40x60 / 40x40 -> cost ~ 3+1.5=4.5)
  const c0 = sb.startCost(tile, 100, 100, '0', 0, 0, 0, []);
  assert.ok(c0 > 2);
  // Large room 3000x3000 with small 5x5 tile (600x600 cells) should still cap cleanly at 60000 without hanging
  const smallTile = { id: 'ts', w: 5, h: 5 };
  const cBig = sb.startCost(smallTile, 3000, 3000, '0', 0, 0, 0, []);
  assert.ok(Number.isFinite(cBig) && cBig > 0);
});

test('lsSolveH / lsApply homography maps unit square to quad corners accurately', () => {
  const quad = [[100, 200], [500, 180], [620, 480], [40, 490]];
  const unit = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const H = sb.lsSolveH(quad, unit);
  for (let i = 0; i < 4; i++) {
    const [x, y] = sb.lsApply(H, unit[i][0], unit[i][1]);
    assert.ok(Math.abs(x - quad[i][0]) < 1e-4, `corner ${i} x mismatch: ${x}`);
    assert.ok(Math.abs(y - quad[i][1]) < 1e-4, `corner ${i} y mismatch: ${y}`);
  }
});

test('lsWarp samples photo lighting and specular map in photo-space UV, not quad-local UV', () => {
  // Photo is 100x100. Left half dark (rgb 50), right half bright (rgb 240).
  // Quad only covers the RIGHT half [0.5..1.0, 0..1.0].
  // Under the old quad-local UV bug, the left side of the quad sampled the left half of the photo (dark!),
  // and the right side of the quad sampled the right half. Under fixed photo-space UV, the whole quad is in the bright right half!
  const pw = 100, ph = 100;
  const pData = new Uint8ClampedArray(pw * ph * 4);
  const specData = new Uint8ClampedArray(pw * ph * 4);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const i = (y * pw + x) * 4;
      const v = x >= 50 ? 220 : 40;
      pData[i] = v; pData[i + 1] = v; pData[i + 2] = v; pData[i + 3] = 255;
      const sv = x >= 50 && x < 70 ? 255 : 0; // specular band at x=50..69 (left edge of the right-half quad)
      specData[i] = sv; specData[i + 1] = sv; specData[i + 2] = sv; specData[i + 3] = 255;
    }
  }
  const patData = new Uint8ClampedArray(20 * 20 * 4);
  for (let i = 0; i < patData.length; i += 4) { patData[i] = 150; patData[i + 1] = 150; patData[i + 2] = 150; patData[i + 3] = 255; }
  const patCv = { width: 20, height: 20, getContext: () => ({ getImageData: () => ({ data: patData }) }) };
  let written = null;
  const ctx = {
    canvas: { width: 100, height: 100 },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  // Intercept tmp canvas putImageData via document.createElement override inside vm
  vm.runInContext(`
    const _origCreateEl = document.createElement;
    window._lastOut = null;
    document.createElement = function(tag) {
      const el = _origCreateEl.call(this, tag);
      if (tag === 'canvas') {
        const origGet = el.getContext;
        el.getContext = function() {
          const g = origGet.call(this);
          g.putImageData = function(img) { window._lastOut = img; };
          return g;
        };
      }
      return el;
    };
  `, sb);
  vm.runInContext('LS.real = true;', sb);
  sb.lsWarp(ctx, { x: 0, y: 0, w: 100, h: 100 }, [[0.5, 0], [1, 0], [1, 1], [0.5, 1]], 1, patCv, null, 0.6, { w: 100, h: 100, d: pData, posK: 0.85 }, specData);
  written = sb._lastOut;
  assert.ok(written, 'lsWarp should produce output ImageData');
  // Pixel at local x=5 inside the 50px-wide quad (cx = 55 -> inside specular band 50..69!)
  // vs pixel at local x=35 (cx = 85 -> outside specular band, base ~150).
  const idxSpec = (50 * written.width + 5) * 4;
  const idxPlain = (50 * written.width + 35) * 4;
  assert.ok(written.data[idxSpec] > written.data[idxPlain] + 20,
    `specular highlight should align at cx=55 (${written.data[idxSpec]}) > cx=85 (${written.data[idxPlain]})`);
});

test('esc and dsEsc escape HTML special characters', () => {
  const payload = `<img src=x onerror="alert('xss')">&`;
  const expected = `&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;`;
  assert.equal(vm.runInContext(`esc(${JSON.stringify(payload)})`, sb), expected);
  assert.equal(vm.runInContext(`dsEsc(${JSON.stringify(payload)})`, sb), expected);
});

test('planPdfFromJpeg generates valid single-page PDF structure', () => {
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const bytes = sb.planPdfFromJpeg(fakeJpeg, 2480, 3508, 595.28, 841.89);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF'));
  assert.ok(text.includes('/MediaBox [0 0 595.28 841.89]'));
  assert.ok(text.includes('/Width 2480 /Height 3508'));
});

test('dsRgb2Lab and dsLab2Rgb round-trip accurately', () => {
  for (const [r, g, b] of [[255, 255, 255], [0, 0, 0], [192, 95, 46], [52, 120, 180]]) {
    const lab = sb.dsRgb2Lab(r, g, b);
    const [r2, g2, b2] = sb.dsLab2Rgb(lab[0], lab[1], lab[2]);
    assert.ok(Math.abs(r - r2) <= 2 && Math.abs(g - g2) <= 2 && Math.abs(b - b2) <= 2,
      `RGB(${r},${g},${b}) -> LAB(${lab}) -> RGB(${r2},${g2},${b2})`);
  }
});

test('drawScene rotates tile image by 90deg when rot90 is true', () => {
  const calls = [];
  const ctx = {
    clearRect() {}, fillRect() {}, beginPath() {}, rect() {}, clip() {},
    save() { calls.push('save'); },
    restore() { calls.push('restore'); },
    translate(x, y) { calls.push(['translate', x, y]); },
    rotate(a) { calls.push(['rotate', a]); },
    drawImage() { calls.push('drawImage'); },
    strokeRect() {}, setLineDash() {}, fillText() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  const fakeImg = { complete: true, naturalWidth: 100, naturalHeight: 200 };
  sb.drawScene(ctx, 200, 200, { x: 0, y: 0, w: 120, h: 120 }, {
    mode: 'room',
    tile: { id: 't2', w: 20, h: 120 },
    img: fakeImg,
    roomW: 120, roomL: 120,
    grout: 0, groutColor: '#fff', offsetPct: 0, rot90: true, grid: false,
  });
  assert.ok(calls.some(c => Array.isArray(c) && c[0] === 'rotate' && Math.abs(c[1] - Math.PI / 2) < 1e-6));
  assert.ok(calls.includes('drawImage'));
});

test('LIVE_SPACES and SPACES assets exist on disk', () => {
  const ls = vm.runInContext('LIVE_SPACES', sb);
  for (const sp of ls) {
    assert.ok(fs.existsSync(path.join(ROOT, sp.img)), `missing LIVE_SPACES img: ${sp.img}`);
    if (sp.maskF) assert.ok(fs.existsSync(path.join(ROOT, sp.maskF)), `missing LIVE_SPACES maskF: ${sp.maskF}`);
    if (sp.maskW) assert.ok(fs.existsSync(path.join(ROOT, sp.maskW)), `missing LIVE_SPACES maskW: ${sp.maskW}`);
  }
  const spList = vm.runInContext('SPACES', sb);
  for (const sp of spList) {
    assert.ok(fs.existsSync(path.join(ROOT, sp.img)), `missing SPACES img: ${sp.img}`);
  }
});

test('rand and herr patterns compute deterministic tiles, cuts, and drawing', () => {
  const rectTile = { id: 't2', w: 20, h: 120, perBox: 6, boxM2: 1.44, priceM2: 500000 };
  const sRand1 = sb.statsFor(rectTile, 240, 240, 'rand', 10, 2);
  const sRand2 = sb.statsFor(rectTile, 240, 240, 'rand', 10, 2);
  assert.equal(sRand1.tiles, sRand2.tiles);
  assert.equal(sRand1.cuts, sRand2.cuts);
  assert.ok(sRand1.tiles > 0 && sRand1.priceTotal === Math.round(sRand1.boxes * 1.44 * 500000));

  const sHerr = sb.statsFor(rectTile, 240, 240, 'herr', 10, 2);
  assert.ok(sHerr.tiles > 0 && sHerr.cuts > 0);
  const cHerr = sb.startCost(rectTile, 240, 240, 'herr', 0.2, 0, 0, []);
  assert.ok(Number.isFinite(cHerr) && cHerr > 0);

  // drawScene with herr draws both horizontal and rotated tiles
  const ops = [];
  const ctx = {
    clearRect() {}, fillRect() {}, beginPath() {}, rect() {}, clip() {},
    save() {}, restore() {}, translate() {}, rotate(a) { ops.push(a); },
    drawImage() { ops.push('img'); },
    strokeRect() {}, setLineDash() {}, fillText() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  sb.drawScene(ctx, 200, 200, { x: 0, y: 0, w: 240, h: 240 }, {
    mode: 'room', tile: rectTile, img: { complete: true, naturalWidth: 20, naturalHeight: 120 },
    roomW: 240, roomL: 240, grout: 0.2, groutColor: '#fff', offSel: 'herr', grid: false,
  });
  assert.ok(ops.includes('img'));
  assert.ok(ops.some(x => typeof x === 'number' && Math.abs(x - Math.PI / 2) < 1e-6));
});

test('centerStart aligns layout symmetrically from room center', () => {
  vm.runInContext(`
    db.selRoom = 't1';
    db.ui.room.offF = '0';
    db.ui.room.startX = 0;
    db.ui.room.startY = 0;
    db.ui.room.startMode = null;
    $('#rmW').value = '200';
    $('#rmL').value = '200';
    $('#rmGrout').value = '0';
  `, sb);
  sb.centerStart();
  const s = vm.runInContext('roomStudio()', sb);
  // 200cm room with 60x60 tile: center tile is [70..130], leaving 10cm cut on left [0..10] and 10cm on right [190..200] -> startX = 10
  assert.equal(s.startX, 10);
  assert.equal(s.startY, 10);
  assert.equal(s.startMode, 'center');
});

test('wallSummary aggregates priceTotal across grouped walls and planPdfFromPages generates multi-page PDF', () => {
  vm.runInContext(`
    db.tiles[0].priceM2 = 400000;
  `, sb);
  const ws = sb.wallSummary(160, 200, 240, '0', 10);
  assert.equal(ws.tot.boxes, 16);
  assert.equal(ws.tot.priceTotal, Math.round(16 * 1.44 * 400000));

  const j1 = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const j2 = new Uint8Array([0xff, 0xd8, 0x00, 0xff, 0xd9]);
  const bytes = sb.planPdfFromPages([
    { jb: j1, iw: 2480, ih: 3508 },
    { jb: j2, iw: 2480, ih: 3508 },
  ], 595.28, 841.89);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('/Count 2'));
  assert.ok(text.includes('/Kids [3 0 R 6 0 R]'));
  assert.ok(text.endsWith('%%EOF'));

  // Brand info flows from localStorage into planDrawHeader
  sb.localStorage.setItem('kcShopName_v1', 'گالری تست');
  sb.localStorage.setItem('kcClientName_v1', 'پروژه یک');
  const texts = [];
  const g = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '', direction: '',
    fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText(t) { texts.push(t); },
  };
  sb.planDrawHeader(g, 2480, 3508, 130, 'نقشه تست', 1, 2);
  assert.ok(texts.includes('گالری تست'));
  assert.ok(texts.some(t => t.includes('پروژه یک')));
});

test('bookmatch mirrors adjacent tiles and cutMap/slivers detect narrow edge cuts', () => {
  const scales = [];
  const ctx = {
    clearRect() {}, fillRect() {}, beginPath() {}, rect() {}, clip() {},
    save() {}, restore() {}, translate() {}, rotate() {},
    scale(fx, fy) { scales.push([fx, fy]); },
    drawImage() {},
    strokeRect() {}, setLineDash() {}, fillText() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  const tile = { id: 't1', w: 60, h: 60, perBox: 4, boxM2: 1.44 };
  sb.drawScene(ctx, 200, 200, { x: 0, y: 0, w: 120, h: 120 }, {
    mode: 'room', tile, img: { complete: true, naturalWidth: 60, naturalHeight: 60 },
    roomW: 120, roomL: 120, grout: 0, groutColor: '#fff', offSel: 'book', grid: false, cutMap: false,
  });
  assert.ok(scales.some(([fx, fy]) => fx === -1 && fy === 1), 'bookmatch should mirror X on odd cols');
  assert.ok(scales.some(([fx, fy]) => fx === 1 && fy === -1), 'bookmatch should mirror Y on odd rows');
  assert.ok(scales.some(([fx, fy]) => fx === -1 && fy === -1), 'bookmatch should mirror X+Y on odd row & col');

  // 125x125 room with 60x60 tile: leaves 5cm slivers along two edges (5 < 10cm limit)
  const sSliver = sb.statsFor(tile, 125, 125, '0', 10, 0);
  assert.ok(sSliver.slivers > 0, `expected slivers > 0, got ${sSliver.slivers}`);
  const sExact = sb.statsFor(tile, 120, 120, '0', 10, 0);
  assert.equal(sExact.slivers, 0);
});

test('2-zone wallSplit computes separate grouped boxes for lower and upper wall tiles', () => {
  vm.runInContext(`
    db.ui.room.wallSplit = true;
    db.ui.room.wallSplitH = 120;
    db.ui.room.wallTopId = 't2';
    db.tiles[0].priceM2 = 400000;
    db.tiles[1].priceM2 = 600000;
  `, sb);
  const ws = sb.wallSummary(160, 200, 240, '0', 10);
  assert.equal(ws.groups.length, 2);
  assert.ok(ws.per.every(p => p.split && p.topT && p.topT.id === 't2'));
  assert.ok(ws.tot.priceTotal > 0);
  vm.runInContext(`db.ui.room.wallSplit = false;`, sb);
});

test('assistParseIntent, assistRecommend, and assistApplyPatch work offline with 2-zone wall & layout optimization', () => {
  const intent = sb.assistParseIntent('حمام کم‌نور و روشن با بوک‌مچ، کمترین پرت و دیوار دوتکه زیر ۶۰۰۰۰۰ تومان');
  assert.equal(intent.lightness, 'light');
  assert.equal(intent.pattern, 'book');
  assert.equal(intent.minimizeWaste, true);
  assert.equal(intent.wallTwoTone, true);
  assert.equal(intent.budgetMax, 600000);

  vm.runInContext(`
    db.tiles[0].base = '#f7f5f0';
    db.tiles[1].base = '#6b5340';
    $('#rmW').value = '200';
    $('#rmL').value = '200';
    $('#rmWallH').value = '240';
    $('#rmGrout').value = '2';
    $('#rmWaste').value = '10';
  `, sb);
  const rec = sb.assistRecommend('حمام کم‌نور و روشن با دیوار دوتکه، بوک‌مچ و کمترین پرت');
  assert.equal(rec.mode, 'offline');
  assert.ok(rec.patch);
  assert.equal(rec.patch.floorId, 't1');
  assert.equal(rec.patch.offSel, 'book');
  assert.equal(rec.patch.wallSplit, true);
  assert.ok(rec.bullets.length >= 3);

  sb.assistApplyPatch(rec.patch);
  const s = vm.runInContext('roomStudio()', sb);
  assert.equal(s.offF, 'book');
  assert.equal(vm.runInContext("$('#rmOffset').value", sb), 'book');
  assert.equal(s.wallSplit, true);
  assert.equal(s.cutMap, true);
});

test('every LIVE_SPACE paints only empty floor (regression: g05/g24 erased the sofa)', () => {
  const ls = vm.runInContext('LIVE_SPACES', sb);
  assert.ok(ls.length >= 5, `expected at least 5 ready spaces, got ${ls.length}`);
  for (const sp of ls) {
    assert.ok(sp.floor, `${sp.id}: missing floor quad`);
    assert.ok(sp.dims && sp.dims.W > 0 && sp.dims.L > 0 && sp.dims.wallH > 0, `${sp.id}: bad dims`);
    // چهارگوش باید بالای عکس بسته شود و تا پایین ادامه داشته باشد،
    // وگرنه یا ناحیهٔ کاشی کوچک است یا نیمی از عکس بی‌کاشی می‌ماند.
    const quads = Array.isArray(sp.floor[0][0]) ? sp.floor : [sp.floor];
    const topY = Math.min(...quads.map(q => Math.min(q[0][1], q[1][1])));
    const botY = Math.max(...quads.map(q => Math.max(q[2][1], q[3][1])));
    assert.ok(topY > 0.15,
      `${sp.id}: floor quad starts at v=${topY.toFixed(3)} — that reaches into furniture, needs > 0.15`);
    assert.ok(botY >= 0.999, `${sp.id}: floor quad must reach the bottom edge of the photo`);
    // اگر ماسکی نیست، ناحیه باید حتماً از خط پای مبلمان پایین‌تر شروع شود.
    if (!sp.maskF) {
      assert.ok(topY > 0.35,
        `${sp.id}: no floor mask, so the quad must sit clearly below the furniture line (top=${topY})`);
    }
    for (const q of quads) {
      for (const [u, v] of q) {
        assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1, `${sp.id}: quad point out of [0,1]: ${u},${v}`);
      }
      // هر چهار گوشه باید چهارضلعی محدب بسازند (هموگرافی روی چهارضلعی مقعر می‌شکند)
      const cross = [];
      for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
        cross.push((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
      }
      const pos = cross.filter(x => x > 0).length;
      assert.ok(pos === 0 || pos === 4, `${sp.id}: floor quad is not convex (homography would fold)`);
    }
  }
  // کنترل منفی: فضایی که کل کادر را کف می‌گیرد باید همان قاعده را نقض کند
  const broken = { id: 'ls-living-white', floor: [[0, 0], [1, 0], [1, 1], [0, 1]], dims: { W: 1, L: 1, wallH: 1 } };
  const topBroken = Math.min(broken.floor[0][1], broken.floor[1][1]);
  assert.ok(!(topBroken > 0.35), 'negative control: a full-frame quad must NOT satisfy the rule');
});

test('LIVE_SPACES uses no dead mask files and no duplicated photos', () => {
  const ls = vm.runInContext('LIVE_SPACES', sb);
  const imgs = new Set(), ids = new Set();
  for (const sp of ls) {
    assert.ok(!ids.has(sp.id), `duplicate space id: ${sp.id}`);
    ids.add(sp.id);
    assert.ok(!imgs.has(sp.img), `photo reused by two spaces: ${sp.img}`);
    imgs.add(sp.img);
    for (const key of ['maskF', 'maskW']) {
      if (!sp[key]) continue;
      assert.ok(fs.existsSync(path.join(ROOT, sp[key])), `${sp.id}: mask on disk missing: ${sp[key]}`);
    }
  }
  // هر ماسک استفاده‌شده باید در sw.js هم کش شود، وگرنه آفلاین سفید می‌ماند
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const sp of ls) {
    for (const key of ['maskF', 'maskW']) {
      if (sp[key]) assert.ok(sw.includes(sp[key].replace('tiles/', './tiles/')), `${sp[key]} missing from sw ASSETS`);
    }
    assert.ok(sw.includes(sp.img.replace('tiles/', './tiles/')), `${sp.img} missing from sw ASSETS`);
  }
});
