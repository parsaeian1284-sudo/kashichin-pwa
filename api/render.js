/* Vercel Serverless Function — رندر فوتورئال Gemini + Flux رایگان Cloudflare (v2.38)
 *
 * چرا سرور: کلید API هرگز نباید در app.js یا index.html باشد؛ هر کسی
 * می‌تواند آن را از مرورگر بخواند و به هزینهٔ شما استفاده کند.
 *
 * جریان کار:
 *   ۱) مرورگر یک رندر سه‌بعدی کوچک + توضیح «کف این، دیوار چپ این…» می‌فرستد
 *   ۲) سرور با اولین تأمین‌کنندهٔ تنظیم‌شده تصویر می‌سازد
 *   ۳) عکس به‌صورت dataURL برمی‌گردد؛ جایی ذخیره نمی‌شود
 *
 * زنجیره (lib/providers.js chainFor): Gemini Nano Banana اتاق را با حفظ
 *   طرح کاشی بازطراحی می‌کند، Flux رایگان Cloudflare Workers AI
 *   (@cf/black-forest-labs/flux-2-klein-4b) دکور را دقیق سر جایش
 *   می‌نشاند، BFL پولی و OpenAI پشتیبان‌اند. پارامترهای طراحی فقط از
 *   فهرست سفید lib/design-params.js می‌آیند. کلیدها: GEMINI_API_KEY و
 *   CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (کاربر خودش در Vercel
 *   می‌گذارد؛ مقدارشان هرگز به مرورگر برنمی‌گردد).
 *
 * حفاظت:
 *   - بدون کلید → ۲۰۰ با configured:false، سایت بی‌صدا آفلاین می‌ماند
 *   - سقف بسیار سخت روی اندازهٔ بدنه
 *   - محدودساز نرخ per-IP کوتاه‌مدت و روزانه — هر تصویر هزینه دارد
 *   - ورودی مرورگر هرگز خام به مدل نمی‌رود؛ فقط برچسب‌های پاک‌سازی‌شده
 *   - خطای تأمین‌کننده لاگ می‌شود، نه به مرورگر لو می‌رود
 */
const { check: rlCheck, prune: rlPrune } = require('../lib/ratelimit.js');
const AUTH = require('../lib/auth.js');
const ACT = require('../lib/activity.js');
const P = require('../lib/providers.js');
const DP = require('../lib/design-params.js');
const CE = require('../lib/company-env.js');
const BRAIN = require('../lib/mobo-brain.js');
const CF = require('../lib/cf-ai.js');
const SV = require('../lib/scene-variants.js');
const Q = require('../lib/cf-quota.js');
/* نگهبان سهمیهٔ طراحی: بودجهٔ Flux ‏۸٬۹۰۰ از ۱۰٬۰۰۰ نورون روزانه؛
 * کیفیت نهایی klein-9b داخل همان بودجه، حداکثر ۲ بار در روز. */
const quotaState = Q.createState();

/* تصویر گران است: سقف‌ها عمداً سخت‌گیرانه‌اند */
const RL_SHORT = { limit: 3, windowMs: 60 * 1000 };          // ۳ تصویر در دقیقه
const RL_DAY = { limit: 40, windowMs: 24 * 60 * 60 * 1000 }; // ۴۰ تصویر در روز
const MAX_BODY_BYTES = 3.2 * 1024 * 1024;                     // ~۳ مگابایت
const MAX_LABEL = 90;

const rlShortState = new Map();
const rlDayState = new Map();
let rlLastPrune = 0;

function clientIp(req) {
  const h = (req && req.headers) || {};
  const xf = h['x-forwarded-for'] || h['X-Forwarded-For'] || '';
  const first = String(Array.isArray(xf) ? xf[0] : xf).split(',')[0].trim();
  return first || (req && req.socket && req.socket.remoteAddress) || 'unknown';
}

/* سقف‌های مؤثر: اگر مدل رایگان است، سقف روزانه بالاتر می‌رود */
function limitsFor(provider) {
  if (provider === 'gemini' || provider === 'cloudflare') {
    /* سهمیهٔ رایگان Cloudflare ≈ ۹۱ ویرایش/روز برای کل حساب؛ سقف IP پایین‌تر می‌ماند */
    return { short: { limit: 4, windowMs: 60 * 1000 }, day: { limit: 60, windowMs: 24 * 60 * 60 * 1000 } };
  }
  return { short: RL_SHORT, day: RL_DAY };
}

function rateLimitHit(req, res, provider) {
  const L = limitsFor(provider);
  const now = Date.now();
  if (now - rlLastPrune > 10 * 60 * 1000) {
    rlLastPrune = now;
    rlPrune(rlShortState, now, L.short.windowMs);
    rlPrune(rlDayState, now, L.day.windowMs);
  }
  const ip = clientIp(req);
  const a = rlCheck(rlShortState, ip, now, L.short);
  const b = rlCheck(rlDayState, ip, now, L.day);
  if (!a.allowed || !b.allowed) {
    const retryAfterSec = Math.max(a.retryAfterSec, b.retryAfterSec);
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({ ok: false, mode: 'rate-limited', retryAfterSec });
    return true;
  }
  return false;
}

/* فقط رشتهٔ کوتاه و امن از برچسب کاشی */
function cleanLabel(s) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
}

/* آیا dataURL واقعاً یک JPEG/PNG است؟ (جلوی هر محتوای دیگری را می‌گیرد) */
function isImageDataUrl(s) {
  if (typeof s !== 'string' || s.length < 200 || s.length > 2.6 * 1024 * 1024) return false;
  const head = s.slice(0, 120);
  return /^data:image\/(jpeg|jpg|png);base64,[A-Za-z0-9+/=]/.test(head);
}

function splitDataUrl(s) {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(s || '');
  if (!m) return null;
  return { mime: m[1] === 'image/jpg' ? 'image/jpeg' : m[1], b64: m[2] };
}

/* بدون فرش: کاشی قهرمان صحنه است و نباید پوشیده شود */
const DECOR_EN = { sofa: 'one simple fabric sofa against the back wall', plant: 'one small potted green plant in a corner',
  lamp: 'a warm floor lamp', table: 'a small wooden coffee table',
  chair: 'an accent armchair' };
/* جای دکور روی صحنه (x/y نرمال) → عبارت دقیق برای Flux؛ اعداد clamp می‌شوند */
function placeWords(x, y) {
  const cx = Math.min(1, Math.max(0, Number(x) || .5));
  const cy = Math.min(1, Math.max(0, Number(y) || .8));
  const horiz = cx < .34 ? 'on the left side' : cx > .66 ? 'on the right side' : 'in the centre';
  const depth = cy < .62 ? 'near the back wall' : cy > .86 ? 'in the foreground' : 'in the middle ground';
  return horiz + ', ' + depth;
}
function decorEnList(body) {
  const items = Array.isArray(body.decorItems) && body.decorItems.length
    ? body.decorItems
    : (Array.isArray(body.decor) ? body.decor.map(t => ({ type: t })) : []);
  return items.filter(d => d && DECOR_EN[d.type]).slice(0, 8)
    .map(d => DECOR_EN[d.type] + (d.x != null ? ' placed ' + placeWords(d.x, d.y) : ''));
}
/* پرامپت گام دکور Flux: فقط وسایل را دقیق بنشان، کاشی و اتاق دست نخورد */
function buildDecorPrompt(body) {
  const design = DP.normalize(body.design);
  const list = decorEnList(body);
  return [
    'Edit this interior photograph: keep the room, walls, camera angle and the exact floor tiles completely unchanged.',
    'Place only these items on the tiled floor, exactly where described, with correct perspective scale,',
    'realistic materials and soft contact shadows on the tiles: ' + (list.join('; ') || 'no added items') + '. Minimal decor only at the edges; absolutely NO rug, NO carpet, NO mat; keep the tile clearly visible and mostly uncovered.',
    DP.promptFragment(design),
    'Photorealistic architectural photography, no people, no text, no watermarks.',
  ].join('\n');
}

/* v2.78 مقیاس دقیق: بند میلی‌متر است، نه سانتی‌متر؛ ستون/ردیف کامل + برش */
function tileGrid(body) {
  const ts = body.tileSpec || {}, sd = body.surfaceDims || {}, room = body.room || {};
  const surfWm = Math.min(30, Math.max(.5, Number(sd.w) || Number(room.W) || 3));
  const surfHm = Math.min(30, Math.max(.5, Number(sd.h) || Number(room.H) || 2.7));
  const tileWcm = Math.max(5, Number(ts.w) || 60), tileHcm = Math.max(5, Number(ts.h) || 60);
  const groutCm = Math.max(0, Number(body.groutMm) || 0) / 10;
  const axis = (surfM, tileCm) => {
    const surfCm = surfM * 100, pitch = tileCm + groutCm;
    const full = Math.max(0, Math.floor((surfCm + groutCm) / pitch));
    const used = full ? full * tileCm + (full - 1) * groutCm : 0;
    const cutCm = Math.max(0, surfCm - used - (full ? groutCm : 0));
    return { full, cutCm: Math.round(cutCm * 10) / 10, total: full + (cutCm > 1 ? 1 : 0) };
  };
  return { surfWm, surfHm, tileWcm, tileHcm, groutCm, cols: axis(surfWm, tileWcm), rows: axis(surfHm, tileHcm) };
}
function gridWords(g) {
  const part = (a, noun) => a.total + ' ' + noun + ' (' + a.full + ' full' + (a.cutCm > 1 ? ' + 1 cut tile about ' + a.cutCm + ' cm' : '') + ')';
  return part(g.cols, 'columns across') + ' and ' + part(g.rows, 'rows');
}
function buildPrompt(body) {
  const tileNote = isImageDataUrl(body.tileImage)
    ? 'TILE FIDELITY LOCK — REFERENCE ORDER: FIRST reference image is a deterministic tiled surface built from the customer tile photo at exact scale; SECOND is the single exact tile face; THIRD, if present, is only the room/geometry guide. The tile is the product being sold and outranks styling. Copy the FIRST and SECOND references exactly on every assigned surface: same base colour, same pattern, same veining, same contrast and same tile proportions. Do NOT recolour, lighten, whiten, blue-shift, gold-shift, marble-ize, simplify or replace it with a similar tile. If styling conflicts with tile fidelity, styling loses.'
    : (body.tileName ? ' Tile design: ' + cleanLabel(body.tileName) + '.' : '');
  const p = body.panels || {};
  const room = body.room || {};
  const floor = cleanLabel(p.floor);
  const left = cleanLabel(p.left);
  const right = cleanLabel(p.right);
  const back = cleanLabel(p.back);
  const grout = Number(body.groutMm) || 0;
  const gloss = Number(body.gloss) || 0;
  const w = Math.round((Number(room.W) || 3) * 100);
  const l = Math.round((Number(room.L) || 3.5) * 100);
  const h = Math.round((Number(room.H) || 2.7) * 100);

  const finish = gloss >= 0.75 ? 'polished, mirror-like reflections'
    : gloss >= 0.45 ? 'polished with soft reflections'
      : gloss >= 0.2 ? 'satin / honed finish'
        : 'matte, natural stone finish';

  const decorList = decorEnList(body);
  const staging = decorList.length
    ? 'Simple uncluttered staging with only ' + decorList.join(', ') +
      ', small and at the edges with correct perspective scale and soft contact shadows. The tile is the hero: keep it clearly visible and mostly uncovered. Absolutely NO rug, NO carpet, NO mat.'
    : 'Simple uncluttered room, no furniture, absolutely NO rug, NO carpet, NO mat; the tile is the hero and stays clearly visible and mostly uncovered.';
  const design = DP.normalize(body.design);
  const ts = body.tileSpec || {};
  /* اطلاعات شرکت از فهرست سفید سرور می‌آید، نه متن آزاد مرورگر؛ MOBO آن را به طراح می‌دهد */
  const co = CE.designerInfo ? CE.designerInfo(body.companyId || ts.companyId) : null;
  const designerLine = co
    ? 'DESIGNER BRIEF FROM MOBO (company tile info): ' + co.useEn +
      '. Respect this tile type and its intended use when staging the room; do not turn it into a different kind of tile.'
    : '';
  const specLine = 'TILE SPECIFICATIONS (exact): ' + cleanLabel(ts.name || body.tileName || 'chosen tile') +
    (co ? ' by ' + cleanLabel(co.name) + ' company' : '') +
    ', size ' + (Number(ts.w) || 60) + '×' + (Number(ts.h) || 60) + ' cm' +
    (ts.finish ? ', finish ' + cleanLabel(ts.finish) : '') +
    ', grout ' + grout + ' mm, layout ' + cleanLabel(body.layout || ts.layout || 'straight') +
    '. Show the tile at true scale for that size.';
  const facadeLine = body.environmentId === 'facade'
    ? 'BUILDING FACADE SAMPLE: exterior building facade and yard wall in daylight, tile courses perfectly level and aligned across the whole facade, true tile scale, clean architectural presentation, minimal surroundings, no people, no text.'
    : '';
  const surface = 'SURFACE CONTROL (strict): each surface keeps ONLY its own assigned tile below. Never swap, merge or copy a tile from one surface to another. Unassigned surfaces stay plain and unchanged.';
  const g = tileGrid(body);
  const dimsLine = 'EXACT TILE GRID (count it, do not approximate): main surface ' + g.surfWm + '×' + g.surfHm +
    ' metres; each tile exactly ' + g.tileWcm + '×' + g.tileHcm + ' cm with ' + grout + ' mm grout. That is exactly ' +
    gridWords(g) + ' on that surface. Draw that many tile columns and rows in perspective; never merge tiles, never enlarge a tile to fill space, never stretch or squash the rectangle.';
  const geometryLine = 'GEOMETRY GUIDE (Roomsmith principle): the code-drawn reference and the stated dimensions define exact surface proportions, tile grid, layout, grout and camera geometry. Preserve that geometry and tile count; the image model adds only photoreal light, material, atmosphere and believable fixtures. Never let styling move walls, openings, surface boundaries or tile joints.';
  const immersiveLine = 'IMMERSIVE 3D ENVIRONMENT PHOTO: a photorealistic spatial scene with real depth and perspective, floor and multiple walls visible together where the environment allows, believable room proportions from the stated dimensions, natural light falloff and contact shadows. It must feel like standing in the finished space, not a flat tile catalogue backdrop and not a blocky 3D model.';
  return [
    tileNote,
    'Photorealistic photograph of this environment: ' + ((CE.env(body.environmentId)||{}).prompt || 'tiled interior') + ', ' + w + '×' + l + ' cm floor, ' + h + ' cm walls.',
    surface, specLine, dimsLine, geometryLine, immersiveLine, designerLine, facadeLine, staging,
    body.sceneMode === 'customer-room'
      ? 'PRESERVE the customer room geometry, openings and surface boundaries; change only the assigned tile surfaces, light treatment and minimal staging.'
      : body.sceneMode === 'multi-view'
      ? 'Use the code-drawn reference as the exact geometry/layout guide for one room; render matching views of that same room, changing only camera position.'
      : 'Use the code-drawn reference as exact tile-layout/surface-proportion guide, but rebuild a genuinely different environment, photoreal, architecture and camera composition for this sample; do not copy furniture placement or viewpoint.',
    SV.promptFragment(body.environmentId, body.variantIndex, body.seed, body.sceneMode, body.view),
    (typeof body.roomStructure === 'string' && /^[A-Za-z0-9 ,.;:%-]+$/.test(body.roomStructure) ? body.roomStructure.slice(0, 320) : ''),
    'SURFACE MAP — apply exactly, surface by surface:',
    '  • FLOOR: ' + floor + ' — ' + finish + ', grout lines ' + grout + ' mm, visible bevel on tile edges.',
    '  • LEFT WALL: ' + left + '.',
    '  • RIGHT WALL: ' + right + '.',
    '  • FAR WALL: ' + back + '.',
    'Requirements: physically correct perspective and shadows, crisp grout joints of even width, subtle specular highlights,',
    'soft contact shadows at the wall-floor junction, no people, no text, no watermarks.',
    DP.promptFragment(design, { tileFidelity: isImageDataUrl(body.tileImage) }),
    BRAIN.qualityFragment({ tile: { name: ts.name || body.tileName, w: ts.w, h: ts.h, finish: ts.finish }, envId: body.environmentId, company: co }),
    'The result must look like a finished room photographed by a professional, not like a 3D preview. Final check before output: tile colour/pattern must match reference 1 and 2, and the visible grid must match the exact column/row count above.',
  ].join('\n');
}

async function fetchWithTimeout(url, opts, ms) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    return await fetch(url, Object.assign({}, opts, { signal: ctrl ? ctrl.signal : undefined }));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ابعاد عکس از هدر JPEG/PNG (بدون decode کامل) */
function imageSize(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50) { /* PNG IHDR */
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) { /* JPEG SOF */
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}
/* Cloudflare: هر ورودی باید کوچک‌تر از 512×512 باشد؛ سمت سرور با sharp
 * کوچک می‌شود (نسبت حفظ، حداکثر 511). اگر sharp نبود و عکس بزرگ بود،
 * null برمی‌گردد تا گام رد شود و نتیجهٔ قبلی سالم بماند. */
const CF_MAX = 511;
async function resizeForCloudflare(img) {
  const buf = Buffer.from(img.b64, 'base64');
  const size = imageSize(buf);
  if (size && size.w <= CF_MAX && size.h <= CF_MAX) return img;
  let sharp;
  try { sharp = require('sharp'); } catch (e) { return size ? null : img; }
  const out = await sharp(buf)
    .resize({ width: CF_MAX, height: CF_MAX, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 94 }).toBuffer();
  return { mime: 'image/jpeg', b64: out.toString('base64') };
}
/* v2.78 مرجع اصلی: سطحِ چیده‌شده با خود عکس کاشی، در مقیاس دقیق.
 * مدل دیگر لازم نیست طرح را از یک کاشی کوچک حدس بزند؛ همان سطح را
 * فوتورئال می‌کند. خروجی حداکثر 511px (سقف ورودی Cloudflare). */
const surfaceRefCache = new WeakMap();
async function buildTiledSurfaceReference(tileImg, body) {
  if (!tileImg) return null;
  if (surfaceRefCache.has(body)) return surfaceRefCache.get(body);
  const job = (async () => {
    let sharp; try { sharp = require('sharp'); } catch (e) { return null; }
    const g = tileGrid(body);
    const aspect = g.surfWm / g.surfHm;
    const W = aspect >= 1 ? 511 : Math.max(160, Math.round(511 * aspect));
    const H = aspect >= 1 ? Math.max(160, Math.round(511 / aspect)) : 511;
    const pxPerCmX = W / (g.surfWm * 100), pxPerCmY = H / (g.surfHm * 100);
    const tilePxW = Math.max(8, Math.round(g.tileWcm * pxPerCmX));
    const tilePxH = Math.max(8, Math.round(g.tileHcm * pxPerCmY));
    const groutPx = Math.max(1, Math.round(g.groutCm * pxPerCmX));
    const groutColor = /^#[0-9a-f]{6}$/i.test(String(body.groutColor || '')) ? body.groutColor : '#d8d2c4';
    const face = await sharp(Buffer.from(tileImg.b64, 'base64'))
      .resize(tilePxW, tilePxH, { fit: 'fill' }).jpeg({ quality: 94 }).toBuffer();
    const layout = String(body.layout || (body.tileSpec && body.tileSpec.layout) || 'straight');
    const composites = [];
    for (let row = 0; row < g.rows.total; row++) {
      const y = Math.round(row * (tilePxH + groutPx));
      if (y >= H) break;
      const offset = layout === 'brick' && row % 2 ? -Math.round((tilePxW + groutPx) / 2) : 0;
      for (let col = -1; col <= g.cols.total; col++) {
        const x = Math.round(offset + col * (tilePxW + groutPx));
        if (x + tilePxW <= 0 || x >= W) continue;
        /* برش لبه با extract تا نسبت و مقیاس کاشی عوض نشود */
        const left = Math.max(0, -x), top = 0;
        const width = Math.min(tilePxW - left, W - Math.max(0, x));
        const height = Math.min(tilePxH, H - y);
        if (width < 2 || height < 2) continue;
        const piece = (left || width !== tilePxW || height !== tilePxH)
          ? await sharp(face).extract({ left, top, width, height }).jpeg({ quality: 94 }).toBuffer() : face;
        composites.push({ input: piece, left: Math.max(0, x), top: y });
      }
    }
    const out = await sharp({ create: { width: W, height: H, channels: 3, background: groutColor } })
      .composite(composites).jpeg({ quality: 94 }).toBuffer();
    return { mime: 'image/jpeg', b64: out.toString('base64'), width: W, height: H, grid: g };
  })().catch(e => { console.error('tiled surface reference failed', e && e.message); return null; });
  surfaceRefCache.set(body, job);
  return job;
}
/* ترتیب مرجع‌ها: سطح دقیق کاشی، تک‌کاشی، راهنمای اتاق/هندسه */
async function referenceImages(role, body, img, tileImg) {
  if (role !== 'room' || !tileImg) return [{ img, name: 'room.jpg', role: 'room' }];
  const surface = await buildTiledSurfaceReference(tileImg, body);
  return [
    ...(surface ? [{ img: surface, name: 'tiled-surface-exact.jpg', role: 'tiled-surface' }] : []),
    { img: tileImg, name: 'tile-face-exact.jpg', role: 'tile-face' },
    { img, name: 'room-geometry-guide.jpg', role: 'geometry' },
  ];
}
/* multipart کلادفلر: input_image_0 سطح دقیق کاشی، _1 تک‌کاشی، _2 هندسه */
async function cloudflareMultipart(spec, refs) {
  const form = new FormData();
  form.append('prompt', spec.multipart.prompt);
  form.append('width', String(spec.multipart.width));
  form.append('height', String(spec.multipart.height));
  if (spec.multipart.seed) form.append('seed', String(spec.multipart.seed));
  if (spec.multipart.steps) form.append('steps', String(spec.multipart.steps));
  for (let i = 0; i < Math.min(4, refs.length); i++) {
    const small = await resizeForCloudflare(refs[i].img);
    if (!small) return null;
    form.append('input_image_' + i, new Blob([Buffer.from(small.b64, 'base64')], { type: small.mime }), refs[i].name);
  }
  return form;
}

/* multipart فقط برای مسیر OpenAI لازم است */
function openAIMultipart(spec, refs) {
  const form = new FormData();
  form.append('model', spec.multipart.model);
  form.append('prompt', spec.multipart.prompt);
  form.append('size', spec.multipart.size);
  form.append('quality', spec.multipart.quality);
  form.append('input_fidelity', spec.multipart.input_fidelity);
  refs.slice(0, 4).forEach(ref => {
    form.append('image[]', new Blob([Buffer.from(ref.img.b64, 'base64')], { type: ref.img.mime || spec.multipart.imageMime }), ref.name);
  });
  return form;
}

/* یک گام از زنجیره را اجرا می‌کند؛ خروجی {b64,mime} یا null (خطا لاگ می‌شود) */
async function runStep(provider, role, body, img, tileImg, env, modelOverride) {
  const refs = await referenceImages(role, body, img, tileImg);
  const spec = P.build(provider, {
    key: P.keyOf(provider, env),
    accountId: env.CLOUDFLARE_ACCOUNT_ID,
    model: modelOverride || P.defaultModel(provider, env),
    prompt: role === 'decor' ? buildDecorPrompt(body) : buildPrompt(body),
    seed: SV.cleanSeed(body.seed),
    mime: img.mime,
    b64: img.b64,
    tileB64: tileImg ? tileImg.b64 : '',
    tileMime: tileImg ? tileImg.mime : 'image/jpeg',
    refs,
    baseUrl: provider === 'gemini' ? env.GEMINI_BASE_URL
      : provider === 'flux' ? env.BFL_BASE_URL
        : provider === 'dashscope' ? env.DASHSCOPE_BASE_URL
          : env.AI_BASE_URL,
  });
  if (!spec) return null;
  let multipartBody = null;
  if (spec.multipart && spec.multipart.kind === 'cloudflare') {
    multipartBody = await cloudflareMultipart(spec, refs);
    if (!multipartBody) { console.error('cloudflare resize unavailable'); return null; }
  } else if (spec.multipart) {
    multipartBody = openAIMultipart(spec, refs);
  }
  const r = spec.multipart
    ? await fetchWithTimeout(spec.url, { method: 'POST', headers: spec.headers, body: multipartBody }, P.timeoutFor(provider))
    : await fetchWithTimeout(spec.url, { method: 'POST', headers: spec.headers, body: JSON.stringify(spec.body) }, P.timeoutFor(provider));
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    console.error('render upstream failed', provider, r.status, txt.slice(0, 300));
    return null;
  }
  const ct0 = String((r.headers && r.headers.get && r.headers.get('content-type')) || '');
  if (/^image\//.test(ct0)) { /* بعضی مسیرها باینری برمی‌گردانند */
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 6 * 1024 * 1024) return null;
    return { b64: buf.toString('base64'), mime: ct0.split(';')[0] };
  }
  const data = await r.json().catch(() => null);
  let out;
  if (spec.asyncJob) { /* Flux: ثبت شد، حالا polling تا آماده‌شدن */
    const sub = P.parseFluxSubmit(data);
    out = sub ? await pollFlux(sub, spec, env) : null;
  } else {
    out = P.parse(provider, data);
  }
  if (!out || out.error) return null;
  if (out.b64) return { b64: out.b64, mime: out.mime || 'image/png' };
  if (!out.url) return null;
  // لینک موقت خارجی (Flux/DashScope) را خودمان دانلود می‌کنیم تا در صفحهٔ مشتری نیاید
  const imgRes = await fetchWithTimeout(out.url, { method: 'GET' }, 30000);
  if (!imgRes.ok) return null;
  const buf = Buffer.from(await imgRes.arrayBuffer());
  if (!buf.length || buf.length > 6 * 1024 * 1024) return null;
  const ct = String((imgRes.headers && imgRes.headers.get && imgRes.headers.get('content-type')) || 'image/png');
  return { b64: buf.toString('base64'), mime: /^image\//.test(ct) ? ct.split(';')[0] : 'image/png' };
}

async function pollFlux(sub, spec, env) {
  const base = String(env.BFL_BASE_URL || 'https://api.bfl.ai').replace(/\/+$/, '');
  const url = sub.pollingUrl || (base + '/v1/get_result?id=' + encodeURIComponent(sub.id));
  const deadline = Date.now() + 100000;
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 2500));
    const r = await fetchWithTimeout(url, { method: 'GET', headers: { 'x-key': spec.headers['x-key'] } }, 20000)
      .catch(() => null);
    if (!r || !r.ok) continue;
    const out = P.parseFluxPoll(await r.json().catch(() => null));
    if (out) return out; /* Ready یا خطا */
  }
  console.error('flux polling timeout');
  return null;
}

/* گام Cloudflare معمولی با رزرو بودجهٔ طراحی؛ اگر سقف پر است null و
 * پرچم quota تا صدا زننده بداند سهمیه تمام شده، نه خطای مدل. */
async function runCloudflareDesignStep(role, body, img, tileImg, env) {
  const est = Q.estimate.design();
  const gate = Q.reserve(quotaState, 'design', est);
  if (!gate.ok) return { out: null, quotaBlocked: true, neurons: 0 };
  const out = await runStep('cloudflare', role, body, img, tileImg, env)
    .catch(e => { console.error('render step error', 'cloudflare', e && e.message); return null; });
  if (!out) Q.refund(quotaState, 'design', est);
  return { out, quotaBlocked: false, neurons: out ? est : 0 };
}


/* v2.62 گزارش فعالیت مدیر: ساخت موفق طرح با شرکت/محیط/سایز ثبت می‌شود. */
async function logGenerated(req, body, quality) {
  const ts = (body && body.tileSpec) || {};
  const co = CE.designerInfo ? CE.designerInfo(body.companyId || ts.companyId) : null;
  const envInfo = CE.env ? CE.env(body.environmentId) : null;
  await ACT.record({ type: 'design_generated',
    role: req.kcSession ? req.kcSession.role : '',
    account: req.kcSession ? req.kcSession.displayName : '',
    company: (co && co.name) || ts.companyName || body.companyId || '',
    environment: (envInfo && (envInfo.name || envInfo.fa)) || body.environmentId || '',
    size: ts.size || ((Number(ts.w)||60) + '×' + (Number(ts.h)||60)),
    detail: [ts.name || body.tileName || '', body.layout || ts.layout || '', quality || ''].filter(Boolean).join(' · ') }, process.env);
}

module.exports = async function handler(req, res) {
  if (!AUTH.requireAuth(req, res, process.env)) return;
  const env = process.env;

  if (req.method === 'GET') {
    const chain = P.chainFor(env, 'auto', true);
    res.status(200).json({
      ok: true,
      configured: chain.length > 0,
      provider: chain.length ? chain[0].provider : null,
      providerLabel: chain.length ? P.label(chain[0].provider) : null,
      model: chain.length ? P.defaultModel(chain[0].provider, env) : null,
      chain: chain.map(s => ({ provider: s.provider, label: P.label(s.provider), role: s.role,
        model: P.defaultModel(s.provider, env) })),
      missingEnv: P.missingEnvNames(env), /* فقط نام‌ها؛ مقدار کلید هرگز برنمی‌گردد */
      cloudflareConfigured: Boolean(P.keyOf('cloudflare', env)),
      roomFallback: (P.keyOf('gemini', env) && P.keyOf('cloudflare', env)) ? 'cloudflare:room+decor' : null,
      freeQuotaFa: 'معمولی: Cloudflare FLUX.2 klein-4b رایگان، حدود ۱۳۰ نورون و نزدیک ۹۱ ساخت در روز. کیفیت نهایی: FLUX.2 dev رایگان، حدود ۴٬۴۰۰ نورون و حداکثر ۲ بار در روز؛ پشتیبان klein-9b. BFL/Gemini/OpenAI فقط اگر کلیدشان از قبل باشد.',
      finalModel: CF.modelFor('final', env), finalFallbackModel: '@cf/black-forest-labs/flux-2-klein-9b',
      quota: Q.snapshot(quotaState),
      free: chain.some(s => s.provider === 'gemini' || s.provider === 'cloudflare'),
    });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const cl = +((req.headers || {})['content-length'] || 0);
  if (cl > MAX_BODY_BYTES) {
    res.status(413).json({ ok: false, error: 'Payload too large' });
    return;
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch (e) {
    res.status(400).json({ ok: false, error: 'Bad JSON' });
    return;
  }
  const design = DP.normalize(body.design);
  const hasDecor = decorEnList(body).length > 0;
  const chain = P.chainFor(env, design.engine, hasDecor);

  // حتی بدون کلید هم محدود می‌کنیم تا این endpoint probe رایگان نشود
  if (rateLimitHit(req, res, chain.length ? chain[0].provider : null)) return;

  if (!chain.length && !(body.quality === 'final' && CF.configured(env))) {
    res.status(200).json({ ok: false, mode: 'offline', missingEnv: P.missingEnvNames(env), messageFa: 'هوش مصنوعی روی سرور تنظیم نشده است؛ کلیدهای ساخت عکس در Vercel کامل نیست.' });
    return;
  }
  if (!isImageDataUrl(body.image)) {
    res.status(400).json({ ok: false, error: 'Invalid image' });
    return;
  }
  const img = splitDataUrl(body.image);
  const tileImg = isImageDataUrl(body.tileImage) ? splitDataUrl(body.tileImage) : null;

  /* کیفیت نهایی v2.77: بهترین مسیرِ ازقبل‌کلیددار، بدون ثبت‌نام/پرداخت تازه.
   * BFL FLUX.2 Pro اگر کلیدش هست؛ وگرنه Cloudflare FLUX.2 dev رایگان
   * (قوی‌ترین نهاییِ رایگان، ~۴۴۰۰ نورون) و پشتیبانش klein-9b؛
   * بعد Gemini و OpenAI فقط اگر کلیدشان از قبل تنظیم شده باشد. */
  if (body.quality === 'final') {
    const hasBfl = Boolean(P.keyOf('flux', env));
    const hasCf = CF.configured(env);
    const hasGemini = Boolean(P.keyOf('gemini', env));
    const hasOpenAi = Boolean(P.keyOf('openai', env));
    if (!hasBfl && !hasCf && !hasGemini && !hasOpenAi) {
      res.status(200).json({ ok: false, mode: 'offline', missingEnv: CF.missingEnvNames(env),
        messageFa: 'برای کیفیت نهایی هیچ مسیر هوش مصنوعی تنظیم نشده است؛ کیفیت معمولی را امتحان کن.' });
      return;
    }
    const est = hasCf && !hasBfl ? Q.estimate.final() : 0;
    const gate = Q.reserve(quotaState, 'final', Math.max(1, est));
    if (!gate.ok) {
      res.status(200).json({ ok: false, mode: 'quota', feature: 'final',
        messageFa: 'سقف کیفیت نهایی امروز پر شد (۲ بار در روز) تا سهمیهٔ طراحی بماند؛ ساخت معمولی هنوز کار می‌کند.',
        quota: gate.quota });
      return;
    }
    const attempts = [];
    if (hasBfl) attempts.push(['flux', P.defaultModel('flux', env), 'bfl-flux-2-pro:room']);
    if (hasCf) {
      attempts.push(['cloudflare', CF.modelFor('final', env), 'cloudflare-flux-2-dev:room']);
      attempts.push(['cloudflare', '@cf/black-forest-labs/flux-2-klein-9b', 'cloudflare-klein-9b:room']);
    }
    if (hasGemini) attempts.push(['gemini', P.defaultModel('gemini', env), 'gemini:room']);
    if (hasOpenAi) attempts.push(['openai', P.defaultModel('openai', env), 'openai:room']);
    let out = null, usedFinal = '';
    for (const [provider, model, label] of attempts) {
      out = await runStep(provider, 'room', body, img, tileImg, env, model)
        .catch(e => { console.error('final render error', provider, e && e.message); return null; });
      if (out) { usedFinal = label; break; }
    }
    if (!out) {
      Q.refund(quotaState, 'final', Math.max(1, est));
      res.status(200).json({ ok: false, mode: 'upstream', chain: attempts.map(a => a[2]),
        messageFa: 'کیفیت نهایی ساخته نشد؛ برای حفظ سهمیه ساخت دیگری خودکار انجام نشد. کیفیت معمولی را امتحان کن.' });
      return;
    }
    await logGenerated(req, body, 'final');
    res.status(200).json({ ok: true, mode: 'online', provider: usedFinal.split(':')[0],
      used: [usedFinal], design, quality: 'final',
      neurons: est, quota: Q.snapshot(quotaState),
      image: 'data:' + out.mime + ';base64,' + out.b64 });
    return;
  }

  try {
    const used = []; let quotaBlocked = false, neuronsUsed = 0;
    let current = img, result = null, roomDoneBy = null;
    for (const step of chain) {
      /* اگر پشتیبانِ اتاق همان Flux بود، پرامپت اتاق دکور را هم چیده است؛
       * گام دکور جدا تکرار نمی‌شود تا سهمیهٔ رایگان هدر نرود. */
      if (step.role === 'decor' && roomDoneBy === step.provider) continue;
      let out, stepNeurons = 0;
      if (step.provider === 'cloudflare') {
        const r = await runCloudflareDesignStep(step.role, body, current, tileImg, env);
        out = r.out; stepNeurons = r.neurons;
        if (r.quotaBlocked) quotaBlocked = true;
      } else {
        out = await runStep(step.provider, step.role, body, current, tileImg, env).catch(e => {
          console.error('render step error', step.provider, e && e.message); return null;
        });
      }
      neuronsUsed += stepNeurons;
      if (out) {
        result = out; used.push(step.provider + ':' + step.role);
        if (step.role === 'room') roomDoneBy = step.provider;
        current = { mime: out.mime, b64: out.b64 }; /* گام بعدی روی نتیجهٔ قبلی */
      } else if (step.role === 'room' && !result) {
        /* v2.37: Gemini برای عکس سهمیهٔ رایگان ندارد و 429 می‌دهد؛ آن‌وقت
         * Flux رایگان Cloudflare اتاق+دکور را با هم می‌سازد (پرامپت اتاق
         * چیدمان دکور را هم دارد). پشتیبان از گام دکورِ بعدی زنجیره هم
         * می‌تواند بیاید، پس فقط اجراشده‌ها کنار گذاشته می‌شوند. */
        const fb = P.fallbackFor(env, [step.provider].concat(used.map(u => u.split(':')[0])), { tileFidelity: Boolean(tileImg) });
        if (fb) {
          let out2;
          if (fb === 'cloudflare') {
            const r = await runCloudflareDesignStep('room', body, current, tileImg, env);
            out2 = r.out; neuronsUsed += r.neurons;
            if (r.quotaBlocked) quotaBlocked = true;
          } else {
            out2 = await runStep(fb, 'room', body, current, tileImg, env).catch(() => null);
          }
          if (out2) {
            result = out2; roomDoneBy = fb;
            used.push(fb + (hasDecor ? ':room+decor' : ':room'));
            current = { mime: out2.mime, b64: out2.b64 };
          }
        }
      }
      /* گام دکور اگر خطا داد، نتیجهٔ اتاق همان‌طور برمی‌گردد */
    }
    if (!result) {
      if (quotaBlocked) {
        res.status(200).json({ ok: false, mode: 'quota', feature: 'design',
          messageFa: 'بودجهٔ طراحی امروز پر شد؛ سهمیه فردا ۰۰:۰۰ UTC برمی‌گردد. چیدمان آفلاین کامل کار می‌کند.',
          quota: Q.snapshot(quotaState) });
        return;
      }
      res.status(200).json({ ok: false, mode: 'upstream', chain: chain.map(s => s.provider), messageFa: 'مدل هوش مصنوعی این بار عکس را برنگرداند؛ با محیط و زاویهٔ متفاوت دوباره تلاش کن.' });
      return;
    }
    const mime = result.mime;
    await logGenerated(req, body, 'standard');
    res.status(200).json({ ok: true, mode: 'online', provider: used[0].split(':')[0],
      used, design, neurons: neuronsUsed, quota: Q.snapshot(quotaState),
      image: `data:${mime};base64,${result.b64}` });
  } catch (e) {
    console.error('render handler error', e && e.message);
    res.status(200).json({ ok: false, mode: 'offline', messageFa: 'ساخت عکس روی سرور به خطا خورد؛ دوباره تلاش کن.' });
  }
};

/* برای تست‌ها */
module.exports._internals = {
  clientIp, cleanLabel, isImageDataUrl, splitDataUrl, buildPrompt, buildDecorPrompt,
  decorEnList, placeWords, imageSize, resizeForCloudflare, CF_MAX, tileGrid, gridWords, buildTiledSurfaceReference, referenceImages, cloudflareMultipart,
  limitsFor, RL_SHORT, RL_DAY, MAX_BODY_BYTES, MAX_LABEL,
  rlShortState, rlDayState, quotaState,
};
