#!/usr/bin/env node
/* tools/add_company.js — افزودن/به‌روزرسانی آلبوم یک شرکت (v2.14)
 *
 * ساختار هر شرکت:
 *   tiles/img/<slug>/albums/<album>/album.json   فهرست کاشی‌های همان آلبوم
 *   tiles/img/<slug>/albums/<album>/*.jpg        عکس‌های محصول
 *   tiles/img/<slug>/spaces/*                    عکس فضاهای اجراشده (اختیاری)
 *   tiles/brands.json                            فهرست شرکت‌ها (خودکار بازسازی می‌شود)
 *
 * استفاده:
 *   node tools/add_company.js --slug hafez --name "حافظ" --album default \
 *        --images ./new-photos
 *   node tools/add_company.js --slug shahin --name "شاهین" --album 1403
 *   node tools/add_company.js --rebuild          # فقط بازسازی brands.json
 *   node tools/add_company.js --check            # بررسی سقف‌ها بدون تغییر فایل
 *
 * گزینه‌ها:
 *   --slug <s>       شناسهٔ انگلیسی شرکت (نام پوشه)
 *   --name <n>       نام نمایشی فارسی
 *   --album <id>     نام آلبوم (پیش‌فرض: default)
 *   --title <t>      عنوان نمایشی آلبوم
 *   --note <t>       توضیح کوتاه شرکت
 *   --images <dir>   پوشهٔ عکس‌های تازه (کپی با فشرده‌سازی به سقف)
 *   --max-edge <px>  سقف بزرگ‌ترین ضلع (پیش‌فرض 1400)
 *   --target-kb <k>  سقف حجم هر عکس (پیش‌فرض 260)
 *   --rebuild        فقط brands.json را از روی دیسک بازسازی کن
 *   --check          فقط گزارش سقف‌ها
 *   --clear-images   همهٔ عکس‌های آلبوم‌ها را حذف کن (ساختار شرکت‌ها می‌ماند)
 *   --dry-run        بدون نوشتن فایل
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const AL = require('../lib/albums.js');

const ROOT = path.resolve(__dirname, '..');
const TILES = path.join(ROOT, 'tiles');
const IMG = path.join(TILES, 'img');
const BRANDS = path.join(TILES, 'brands.json');
const EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.avif'];

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

const A = args(process.argv.slice(2));
const DRY = !!A['dry-run'];

function log(...m) { console.log(...m); }
function die(msg) { console.error('✗ ' + msg); process.exit(1); }

function which(cmd) {
  try { execFileSync('which', [cmd], { stdio: 'pipe' }); return true; } catch (e) { return false; }
}

function imageSize(file) {
  // ابعاد و حجم را با ImageMagick می‌گیریم؛ اگر نصب نبود فقط حجم را برمی‌گردانیم
  const bytes = fs.statSync(file).size;
  if (!which('identify')) return { w: 0, h: 0, bytes };
  const out = execFileSync('identify', ['-format', '%w %h', file], { encoding: 'utf8' }).trim();
  const [w, h] = out.split(/\s+/).map(Number);
  return { w, h, bytes };
}

function listImages(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => EXTS.includes(path.extname(f).toLowerCase()))
    .sort();
}

function albumStats(dir) {
  return listImages(dir).map(f => {
    const p = path.join(dir, f);
    return { file: f, kb: Math.round(fs.statSync(p).size / 1024) };
  });
}

/* فشرده‌سازی یک عکس به سقف تعیین‌شده */
function compressInto(src, dst, plan) {
  if (!which('convert')) {
    fs.copyFileSync(src, dst);
    return { compressed: false };
  }
  const args = [src, '-auto-orient', '-strip',
    '-resize', `${plan.maxEdge}x${plan.maxEdge}>`,
    '-quality', String(Math.round((plan.quality || 0.82) * 100)),
    '-interlace', 'Plane', dst];
  execFileSync('convert', args, { stdio: 'pipe' });
  return { compressed: true };
}

/* ---- rebuild brands.json from disk ---- */
function rebuild() {
  const brandDirs = fs.existsSync(IMG)
    ? fs.readdirSync(IMG).filter(d => fs.statSync(path.join(IMG, d)).isDirectory())
    : [];
  const prev = fs.existsSync(BRANDS) ? JSON.parse(fs.readFileSync(BRANDS, 'utf8')) : { brands: [], order: [] };
  const prevBy = new Map((prev.brands || []).map(b => [b.slug, b]));

  const brands = brandDirs.map(slug => {
    const old = prevBy.get(slug) || {};
    const bdir = path.join(IMG, slug);
    const albumsDir = path.join(bdir, 'albums');
    const albums = [];
    if (fs.existsSync(albumsDir)) {
      fs.readdirSync(albumsDir).filter(d => fs.statSync(path.join(albumsDir, d)).isDirectory()).sort().forEach(id => {
        const adir = path.join(albumsDir, id);
        const meta = fs.existsSync(path.join(adir, 'album.json'))
          ? JSON.parse(fs.readFileSync(path.join(adir, 'album.json'), 'utf8')) : {};
        const imgs = albumStats(adir);
        albums.push({
          id,
          title: meta.title || (old.name || slug) + ' — آلبوم ' + id,
          count: imgs.length,
          sizeKB: imgs.reduce((n, i) => n + i.kb, 0),
          limit: Object.assign({}, AL.DEFAULT_LIMITS.album, (old.albums || []).find(a => a.id === id)?.limit || {}),
        });
      });
    }
    let spaces = null;
    const sdir = path.join(bdir, 'spaces');
    if (fs.existsSync(sdir)) {
      const imgs = albumStats(sdir);
      if (imgs.length) spaces = {
        count: imgs.length,
        sizeKB: imgs.reduce((n, i) => n + i.kb, 0),
        limit: Object.assign({}, AL.DEFAULT_LIMITS.spaces, old.spaces?.limit || {}),
      };
    }
    const totals = {
      count: albums.reduce((n, a) => n + a.count, 0),
      sizeKB: albums.reduce((n, a) => n + a.sizeKB, 0),
    };
    return {
      slug,
      name: old.name || slug,
      note: old.note || '',
      albums, spaces, totals,
      limit: Object.assign({}, AL.DEFAULT_LIMITS.brand, old.limit || {}),
    };
  });

  const order = (prev.order || []).filter(s => brands.some(b => b.slug === s))
    .concat(brands.map(b => b.slug).filter(s => !(prev.order || []).includes(s)));

  return { version: 3, updated: new Date().toISOString().slice(0, 10), order, brands };
}

function writeBrands(data) {
  if (DRY) { log('(dry-run) brands.json not written'); return; }
  fs.writeFileSync(BRANDS, JSON.stringify(data, null, 1).replace(/\n\s*/g, m => m) , 'utf8');
  // قالب‌بندی ثابت: یک خط برای هر کلید سطح بالا، خوانا برای diff
  fs.writeFileSync(BRANDS, JSON.stringify(data, null, 1), 'utf8');
}

function report(data) {
  let problems = 0;
  data.brands.forEach(b => {
    [['brand', { count: b.totals.count, sizeKB: b.totals.sizeKB }, b.limit],
     ...b.albums.map(a => ['album ' + a.id, a, a.limit]),
     ...(b.spaces ? [['spaces', b.spaces, b.spaces.limit]] : [])].forEach(([label, v, lim]) => {
      const st = AL.albumStatus(
        Array.from({ length: v.count || 0 }, () => ({ kb: (v.sizeKB || 0) / Math.max(1, v.count || 1) })),
        lim);
      const flag = st.over ? '✗ بیش از سقف' : '✓';
      if (st.over) problems++;
      log(`  ${flag} ${b.slug}/${label}: ${v.count || 0} عکس · ${(v.sizeKB / 1024).toFixed(1)}MB · سقف ${st.limit.count}/${(st.limit.sizeKB / 1024).toFixed(0)}MB (${st.pctCount}٪)${st.over ? ' — بیش از سقف!' : ''}`);
    });
  });
  return problems;
}

/* ---- add/update a company album ---- */
/* خالی‌کردن عکس‌ها: ساختار شرکت/آلبوم می‌ماند، فقط فایل‌ها و کاشی‌ها می‌روند.
 * چرا لازم است: عکس‌های اصلی تغییر می‌کنند و کاربر می‌خواهد از صفر پر کند،
 * بدون اینکه درخت پوشه‌ها را از دست بدهد. */
function clearImages() {
  const data = rebuild();
  let removed = 0, folders = 0;
  for (const b of data.brands) {
    for (const a of (b.albums || [])) {
      const dir = path.join(IMG, b.slug, 'albums', a.id || 'default');
      if (!fs.existsSync(dir)) continue;
      folders++;
      for (const f of fs.readdirSync(dir)) {
        if (f === 'album.json') continue;
        if (DRY) { removed++; continue; }
        try { fs.unlinkSync(path.join(dir, f)); removed++; } catch (e) {}
      }
      if (!DRY) {
        const aj = path.join(dir, 'album.json');
        if (fs.existsSync(aj)) {
          const j = JSON.parse(fs.readFileSync(aj, 'utf8'));
          j.tiles = [];
          j.updated = new Date().toISOString().slice(0, 10);
          fs.writeFileSync(aj, JSON.stringify(j, null, 1) + '\n', 'utf8');
        }
      }
    }
  }
  if (!DRY) writeBrands(rebuild());
  log(`${DRY ? '(dry-run) ' : ''}${removed} عکس در ${folders} آلبوم پاک شد — ساختار شرکت‌ها ماند`);
  return removed;
}

function main() {
  if (A['clear-images']) {
    clearImages();
    const p = report(rebuild());
    process.exit(p ? 1 : 0);
  }
  if (A.rebuild) {
    const data = rebuild();
    writeBrands(data);
    log(`✓ brands.json بازسازی شد — ${data.brands.length} شرکت`);
    const p = report(data);
    process.exit(p ? 1 : 0);
  }

  if (A.check) {
    const data = rebuild();
    log('گزارش سقف آلبوم‌ها:');
    const p = report(data);
    if (p) die(`${p} مورد بیش از سقف است`);
    log('✓ همهٔ آلبوم‌ها داخل سقف هستند');
    return;
  }

  const slug = String(A.slug || '').trim();
  const album = String(A.album || 'default').trim();
  if (!slug && !A['rebuild']) die('--slug لازم است (شناسهٔ انگلیسی شرکت)');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) die('slug فقط حروف کوچک انگلیسی، رقم و خط تیره');

  const bdir = path.join(IMG, slug);
  const adir = path.join(bdir, 'albums', album);
  if (!DRY) { fs.mkdirSync(adir, { recursive: true }); }

  // ۱) کپی/فشرده‌سازی عکس‌های تازه
  if (A.images) {
    const src = path.resolve(String(A.images));
    if (!fs.existsSync(src)) die('پوشهٔ عکس پیدا نشد: ' + src);
    const files = listImages(src);
    if (!files.length) die('در آن پوشه عکسی نبود (jpg/png/webp/avif)');
    const taken = new Set(listImages(adir));
    let added = 0, skipped = 0;
    for (const f of files) {
      const from = path.join(src, f);
      const info = imageSize(from);
      const sizeKB = Math.round(info.bytes / 1024);
      const name = AL.safeImageName(f, taken);
      const to = path.join(adir, name);
      const plan = AL.compressionPlan(info.w || 2000, info.h || 2000, sizeKB, {
        imageMaxEdge: +A['max-edge'] || AL.DEFAULT_LIMITS.imageMaxEdge,
        imageTargetKB: +A['target-kb'] || AL.DEFAULT_LIMITS.imageTargetKB,
      });
      if (!DRY) compressInto(from, to, plan);
      const finalKB = DRY ? sizeKB : Math.round(fs.statSync(to).size / 1024);
      log(`  + ${name}  ${sizeKB}KB → ${finalKB}KB${plan.needed ? ' (فشرده شد)' : ''}`);
      taken.add(name);
      added++;
    }
    log(`✓ ${added} عکس به ${slug}/${album} اضافه شد (رد‌شده: ${skipped})`);
  }

  // ۲) album.json: اگر نبود بساز، وگرنه فقط آمار را به‌روز کن
  const aj = path.join(adir, 'album.json');
  if (!fs.existsSync(aj)) {
    const imgs = listImages(adir);
    const tiles = imgs.map((f, i) => ({
      id: `${slug}-${album}-${String(i + 1).padStart(3, '0')}`,
      name: path.basename(f, path.extname(f)),
      w: 60, h: 60, perBox: 4, boxM2: 1.44, img: f,
    }));
    if (!DRY) fs.writeFileSync(aj, JSON.stringify({
      version: 1, brand: slug,
      title: (A.title || `${A.name || slug} — آلبوم ${album}`),
      updated: new Date().toISOString().slice(0, 10), tiles,
    }, null, 1), 'utf8');
    log(`✓ album.json ساخته شد (${tiles.length} ردیف)`);
    if (!A.name) log('  ⚠ نام نمایشی شرکت را با --name بدهید تا در brands.json درست ثبت شود');
  } else {
    log('• album.json از قبل هست — دست نخورد (برای افزودن عکس، همان فایل را ویرایش کنید)');
  }

  // ۳) نام/توضیح شرکت در brands.json
  let data = fs.existsSync(BRANDS) ? JSON.parse(fs.readFileSync(BRANDS, 'utf8')) : { version: 3, order: [], brands: [] };
  const rebuilt = rebuild();
  if (A.name) {
    const b = rebuilt.brands.find(x => x.slug === slug);
    if (b) b.name = String(A.name);
  } else {
    const prev = (data.brands || []).find(x => x.slug === slug);
    const b = rebuilt.brands.find(x => x.slug === slug);
    if (b && prev) b.name = prev.name;
  }
  const b2 = rebuilt.brands.find(x => x.slug === slug);
  if (b2 && A.note) b2.note = String(A.note);
  // ترتیب: شرکت تازه ته صف
  if (!rebuilt.order.includes(slug)) rebuilt.order.push(slug);
  writeBrands(rebuilt);

  log('گزارش نهایی:');
  const p = report(rebuilt);
  if (p) { console.error('✗ بعضی آلبوم‌ها از سقف رد شده‌اند'); process.exit(1); }
  log('✓ آماده است — git add tiles/ && git commit');
}

main();
