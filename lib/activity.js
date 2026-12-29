/* ===== EMPARS — lib/activity.js (v2.63، فقط سمت سرور) =====
 * گزارش فعالیت داخل برنامه برای مدیر اصلی (پارسا): ورودها، طرح‌های
 * ساخته‌شده و ذخیره/اشتراک‌شده با شرکت/محیط/سایز و زمان. فقط فعالیت
 * داخل همین برنامه ثبت می‌شود؛ هیچ ردیابی بیرون از برنامه نیست و فقط
 * حساب مدیر اصلی می‌تواند گزارش را ببیند.
 *
 * ماندگاری صادقانه: پشتهٔ فعلی EMPARS (Vercel Serverless) پایگاه‌داده
 * ندارد. بدون تنظیم Supabase، رویدادها فقط در حافظهٔ موقت همان نمونهٔ
 * سرور می‌مانند (با ری‌استارت/نمونهٔ تازه پاک می‌شوند). برای ثبت
 * ماندگار، پارسا خودش این دو متغیر را در Vercel می‌گذارد و جدول را در
 * Supabase می‌سازد (SQL در docs/LOGIN-SETUP-262-fa.md):
 *   KASHICHIN_SUPABASE_URL
 *   KASHICHIN_SUPABASE_SERVICE_ROLE_KEY   (فقط سرور؛ هرگز در مرورگر)
 */
'use strict';

const TYPES = ['login', 'login_failed', 'logout', 'design_generated', 'design_saved', 'design_shared'];
const memory = [];
const MEMORY_MAX = 200;

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, max || 80);
}

function sanitize(input) {
  const e = input || {};
  const type = TYPES.includes(e.type) ? e.type : null;
  if (!type) return null;
  return {
    ts: new Date(+e.ts > 0 ? +e.ts : Date.now()).toISOString(),
    role: clean(e.role, 20),
    account: clean(e.account, 60),
    type,
    company: clean(e.company, 60),
    environment: clean(e.environment, 60),
    size: clean(e.size, 30),
    detail: clean(e.detail, 160),
  };
}

function supabase(env) {
  const e = env || process.env;
  const url = String(e.KASHICHIN_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(e.KASHICHIN_SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return url && key ? { url, key } : null;
}
function persistent(env) { return Boolean(supabase(env)); }
function missingEnv(env) {
  const e = env || process.env;
  const out = [];
  if (!String(e.KASHICHIN_SUPABASE_URL || '').trim()) out.push('KASHICHIN_SUPABASE_URL');
  if (!String(e.KASHICHIN_SUPABASE_SERVICE_ROLE_KEY || '').trim()) out.push('KASHICHIN_SUPABASE_SERVICE_ROLE_KEY');
  return out;
}

async function fetchT(url, opts, ms) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), ms || 2500) : null;
  try { return await fetch(url, Object.assign({}, opts, ctl ? { signal: ctl.signal } : {})); }
  finally { if (timer) clearTimeout(timer); }
}

/* ثبت رویداد؛ هرگز خطا به کاربر برنمی‌گرداند و کار اصلی را خراب نمی‌کند. */
async function record(input, env) {
  const event = sanitize(input);
  if (!event) return { ok: false, stored: 'none' };
  memory.push(event);
  if (memory.length > MEMORY_MAX) memory.splice(0, memory.length - MEMORY_MAX);
  const sb = supabase(env);
  if (!sb) return { ok: true, stored: 'memory', event };
  try {
    const r = await fetchT(sb.url + '/rest/v1/kashichin_activity', {
      method: 'POST',
      headers: {
        apikey: sb.key, Authorization: 'Bearer ' + sb.key,
        'Content-Type': 'application/json', Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        created_at: event.ts, role: event.role, account: event.account, type: event.type,
        company: event.company, environment: event.environment, size: event.size, detail: event.detail,
      }),
    });
    return { ok: r.ok, stored: r.ok ? 'supabase' : 'memory', event };
  } catch (e) {
    return { ok: false, stored: 'memory', event };
  }
}

async function list(limit, env) {
  const n = Math.min(200, Math.max(1, Math.round(+limit) || 100));
  const sb = supabase(env);
  if (!sb) {
    return { stored: 'memory', persistent: false, missingEnv: missingEnv(env),
      events: memory.slice(-n).reverse() };
  }
  try {
    const r = await fetchT(sb.url + '/rest/v1/kashichin_activity' +
      '?select=created_at,role,account,type,company,environment,size,detail' +
      '&order=created_at.desc&limit=' + n, {
      headers: { apikey: sb.key, Authorization: 'Bearer ' + sb.key },
    }, 5000);
    if (!r.ok) throw new Error('supabase ' + r.status);
    const rows = await r.json();
    return { stored: 'supabase', persistent: true, missingEnv: [],
      events: (Array.isArray(rows) ? rows : []).map(row => sanitize({
        ts: Date.parse(row.created_at), role: row.role, account: row.account, type: row.type,
        company: row.company, environment: row.environment, size: row.size, detail: row.detail,
      })).filter(Boolean) };
  } catch (e) {
    return { stored: 'memory', persistent: false, missingEnv: [],
      error: 'supabase-unreachable', events: memory.slice(-n).reverse() };
  }
}

module.exports = { TYPES, sanitize, record, list, persistent, missingEnv, _memory: memory };
