/* v2.77 عکس شرکت از گوشی مدیر اصلی؛ برنامه با عکس پر نمی‌شود */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PC = require('../lib/phone-catalog.js');
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const face = 'data:image/jpeg;base64,' + Buffer.alloc(500, 7).toString('base64');

test('phone design logic: validates name/company/size/faces, safe id', () => {
  const d = PC.makeDesign({ name: 'پرادو ۲۰۱', company: 'setareh', w: '۶۰', h: 120, faces: [face, face], now: 1700000000000 });
  assert.equal(d.companyFa, 'ستاره');
  assert.equal(d.size, '60×120');
  assert.equal(d.img, face);
  assert.equal(d.faces.length, 2);
  assert.match(d.id, /^phone-[a-z0-9-]+$/);
  assert.equal(PC.makeDesign({ name: '', company: 'setareh', w: 60, h: 60, faces: [face] }), null);
  assert.equal(PC.makeDesign({ name: 'x', company: 'goharfam', w: 60, h: 60, faces: [face] }), null);
  assert.equal(PC.makeDesign({ name: 'x', company: 'amin', w: 0, h: 60, faces: [face] }), null);
  assert.equal(PC.makeDesign({ name: 'x', company: 'amin', w: 60, h: 60, faces: [] }), null);
  assert.equal(PC.makeDesign({ name: 'x', company: 'amin', w: 60, h: 60, faces: Array(7).fill(face) }), null);
});

test('mergeDesigns adds phone designs once, seeded catalogue untouched', () => {
  const items = [{ id: 'seed-1', name: 'اصلی' }];
  const d = PC.makeDesign({ name: 'تازه', company: 'hafez', w: 80, h: 80, faces: [face], now: 1700000000000 });
  assert.equal(PC.mergeDesigns(items, [d, d, { id: 'junk' }]), 1);
  assert.equal(items.length, 2);
  assert.equal(items[0].name, 'اصلی');
  assert.equal(PC.mergeDesigns(items, [d]), 0);
});

test('catalogue panel: camera capture, gallery multiple, preview then save, admin-only', () => {
  const html = read('index.html'), client = read('catalog-admin.js');
  assert.match(html, /id="kcPhoneAdd" hidden/);
  assert.match(html, /عکس بگیر<input type="file" id="kcPhoneCamera" accept="image\/\*" capture="environment"/);
  assert.match(html, /از گوشی اضافه کن<input type="file" id="kcPhoneGallery" accept="image\/\*" multiple/);
  assert.match(html, /id="kcPhonePreview"/);
  assert.match(html, /همین عکس را ذخیره کن/);
  assert.match(html, /طرح تازه/);
  assert.match(client, /panel\.hidden=!\s*\(isAdmin\(\)&&panel\.dataset\.open==='1'\)/);
  assert.match(client, /if\(!isAdmin\(\)\)return;/);
  assert.match(client, /indexedDB\.open\(DB,2\)/);
  assert.match(client, /createObjectStore\(DESIGNS/);
  assert.match(client, /mergeDesigns\(c\.ITEMS/);
  assert.match(client, /data-delete-design/);
  assert.match(client, /data-replace/); // delete/replace/restore preserved
  assert.match(client, /data-delete-photo/);
  assert.match(client, /data-restore-photo/);
  assert.match(client, /toDataURL\('image\/jpeg',\.92\)/); // no colour degradation
  assert.doesNotMatch(client, /\.filter\s*=/);
  assert.match(read('sw.js'), /lib\/phone-catalog\.js/);
});

test('three-line menu holds secondary (no stock); bottom nav is clean text-only core', () => {
  const html = read('index.html'), menu = read('menu.js'), css = read('design.css');
  assert.match(html, /id="btnMenu"[^>]*aria-label="منوی سه‌خط"/);
  assert.match(html, /id="kcMenu"[^>]*role="dialog"/);
  for (const label of ['عکس شرکت از گوشی', 'عکس‌های کاتالوگ', 'استودیو', 'اتاق فکر', 'تنظیمات و پشتیبان', 'قفل کن'])
    assert.ok(html.includes(label), label);
  assert.ok(!html.includes('kcMenuStock') && !html.includes('موجودی انبار'));
  assert.match(menu, /data-admin-only/);
  assert.match(menu, /Escape/);
  const nav = html.slice(html.indexOf('<nav class="tabbar"'), html.indexOf('</nav>', html.indexOf('<nav class="tabbar"')));
  assert.doesNotMatch(nav, /<svg|<img/);
  for (const core of ['عکس واقعی', 'کاشی‌ها', 'پیش‌نمایش', 'فضاها']) assert.ok(nav.includes(core), core);
  for (const secondary of ['استودیو', 'اتاق فکر', 'موجودی']) assert.ok(!nav.includes(secondary), secondary);
  assert.doesNotMatch(css, /stock/);
  assert.match(read('sw.js'), /menu\.js/);
});
