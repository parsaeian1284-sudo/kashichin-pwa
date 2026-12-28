/* ===== دستیار یکپارچه (آفلاین هوشمند + اتصال اختیاری آنلاین روی Vercel) ===== */
const ASSIST = {
  onlineConfigured: null,
  history: [],
  busy: false,
};

function assistHexLuma(hex) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return 180;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function assistNormDigits(str) {
  return String(str || '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function assistParseIntent(raw) {
  const txt = assistNormDigits(raw).trim();
  const low = txt.toLowerCase();
  const has = (...words) => words.some(w => low.includes(w));

  let lightness = null;
  if (has('کم‌نور', 'کم نور', 'تاریک', 'کوچک', 'کوچیک', 'دلباز', 'روشن', 'نورگیر', 'بزرگ‌تر', 'سفید', 'کرم')) {
    lightness = 'light';
  } else if (has('تیره', 'مشکی', 'ذغالی', 'دودی', 'آنتراسیت', 'سنگین')) {
    lightness = 'dark';
  }

  let style = null;
  if (has('مرمر', 'ماربل', 'سنگ', 'اسلب', 'لوکس', 'کلکته', 'کلاسیک', 'بوک‌مچ', 'بوکمچ', 'آینه')) style = 'marble';
  else if (has('چوب', 'پارکت', 'طرح چوب', 'گرم', 'گردو', 'بلوط')) style = 'wood';
  else if (has('بتن', 'طوسی', 'خاکستری', 'مدرن', 'مینیمال', 'سیمان')) style = 'concrete';

  let pattern = null;
  if (has('بوک‌مچ', 'بوکمچ', 'آینه‌ای', 'آینه ای', 'آینه')) pattern = 'book';
  else if (has('حصیر', 'جناغ')) pattern = 'herr';
  else if (has('آجر', 'نصف', 'افست')) pattern = '50';
  else if (has('۳۶۹', 'یک‌سوم', 'یک سوم')) pattern = '369';
  else if (has('تصادفی', 'نامنظم')) pattern = 'rand';

  const minimizeWaste = has('پرت', 'برش', 'باریک', 'بهینه', 'اقتصاد', 'ارزان', 'صرفه', 'کمترین');
  const wallTwoTone = has('دوتکه', 'دو تکه', 'دو رنگ', 'دورنگ', 'قرنیز', 'دیوار', 'حمام', 'سرویس', 'آشپزخانه', 'ست');

  let budgetMax = 0;
  const bm = txt.match(/(?:زیر|تا|حداکثر|بودجه)\s*(\d[\d,\.]{2,})/);
  if (bm) {
    let val = parseFloat(bm[1].replace(/,/g, '')) || 0;
    if (val > 0 && val < 5000) val *= 1000;
    if (val > 10000) budgetMax = val;
  } else if (has('اقتصادی', 'ارزان', 'مناسب')) {
    budgetMax = 650000;
  }

  return { raw: txt, lightness, style, pattern, minimizeWaste, wallTwoTone, budgetMax };
}

function assistScoreTile(tile, intent) {
  let sc = 0;
  const name = `${tile.name || ''} ${tile.brand || ''}`.toLowerCase();
  const luma = assistHexLuma(tile.base);
  const w = tile.w || 60, h = tile.h || 60;
  const area = w * h;

  if (intent.lightness === 'light') {
    sc += (luma - 120) * 0.45;
    if (/سفید|کرم|عاج|بژ|شیری|روشن|کلکته|calacatta|white|cream|beige|ivory/.test(name)) sc += 28;
  } else if (intent.lightness === 'dark') {
    sc += (160 - luma) * 0.45;
    if (/مشکی|تیره|طوسی|ذغال|دودی|black|dark|grey|charcoal|nero/.test(name)) sc += 28;
  }

  if (intent.style === 'marble') {
    if (/مرمر|ماربل|سنگ|کلکته|اسلب|بوک|marble|stone|onyx|travert/.test(name)) sc += 32;
    if (area >= 3600) sc += 10;
  } else if (intent.style === 'wood') {
    if (/چوب|پارکت|بلوط|گردو|wood|oak|plank/.test(name)) sc += 36;
    if (Math.max(w, h) / Math.min(w, h) >= 2) sc += 12;
  } else if (intent.style === 'concrete') {
    if (/بتن|طوسی|سیمان|خاکستری|مدرن|concrete|cement|grey|gray/.test(name)) sc += 32;
  }

  if (intent.budgetMax > 0 && tile.priceM2 > 0) {
    if (tile.priceM2 <= intent.budgetMax) sc += 25;
    else sc -= 40;
  }
  if (tile.img) sc += 4;
  return sc;
}

function assistPickGroutColor(tile, intent) {
  const luma = assistHexLuma(tile && tile.base);
  if (intent.lightness === 'light' || luma > 205) return '#ece8de';
  if (luma < 95) return '#595550';
  return '#d8d2c4';
}

function assistCenterOffset(W, L, tile, offSel, groutMm) {
  const grout = (groutMm || 0) / 10;
  const off = String(offSel || '0');
  const rot = off === 'rot';
  const tw = rot ? tile.h : tile.w, th = rot ? tile.w : tile.h;
  const px = tw + grout, py = th + grout;
  if (px <= 0 || py <= 0) return { sx: 0, sy: 0 };
  if (off === 'herr') {
    const u = Math.max(tile.w, tile.h) + grout;
    const period = 2 * u;
    return {
      sx: Math.round(((((W / 2) % period) + period) % period) * 10) / 10,
      sy: Math.round(((((L / 2) % period) + period) % period) * 10) / 10,
    };
  }
  return {
    sx: Math.round(((((W / 2 - tw / 2) % px) + px) % px) * 10) / 10,
    sy: Math.round(((((L / 2 - th / 2) % py) + py) % py) * 10) / 10,
  };
}

function assistEvaluateLayout(tile, W, L, offPref, groutMm, wastePct) {
  const offsets = offPref ? [offPref] : ['0', '50', 'book'];
  let best = null;
  for (const off of offsets) {
    const c = assistCenterOffset(W, L, tile, off, groutMm);
    const stZero = statsFor(tile, W, L, off, wastePct, groutMm, { sx: 0, sy: 0 });
    const stCen = statsFor(tile, W, L, off, wastePct, groutMm, c);
    const useCenter = stCen && stZero && ((stCen.slivers || 0) < (stZero.slivers || 0) || (stCen.boxes || 999) <= (stZero.boxes || 999));
    const st = useCenter ? stCen : stZero;
    if (!st) continue;
    const score = (st.slivers || 0) * 18 + (st.cuts || 0) * 1.4 + (st.boxes || 0) * 6;
    if (!best || score < best.score) {
      best = {
        off,
        startMode: useCenter ? 'center' : null,
        sx: useCenter ? c.sx : 0,
        sy: useCenter ? c.sy : 0,
        st,
        sliversZero: stZero ? (stZero.slivers || 0) : 0,
        score,
      };
    }
  }
  return best;
}

function assistRecommend(query) {
  const intent = assistParseIntent(query);
  const { W, L } = roomNumbers();
  const ty = curType();
  const s = roomStudio();
  const tiles = (db.tiles || []).slice();
  if (!tiles.length) {
    return {
      mode: 'offline',
      title: 'کاتالوگ خالی است',
      reply: 'ابتدا حداقل یک کاشی به کاتالوگ اضافه کنید تا پیشنهاد بدهم.',
      bullets: [],
      patch: null,
    };
  }

  const curTile = tileById(db.selRoom) || tiles[0];
  const wastePct = +$('#rmWaste').value || 10;
  const groutMm = +$('#rmGrout').value || 2;
  const curEval = assistEvaluateLayout(curTile, W, L, intent.pattern || offFloor(), groutMm, wastePct);

  const ranked = tiles
    .map(t => ({ t, sc: assistScoreTile(t, intent) }))
    .sort((a, b) => b.sc - a.sc)
    .slice(0, 12);

  let chosen = ranked[0].t;
  let chosenEval = assistEvaluateLayout(chosen, W, L, intent.pattern, groutMm, wastePct);

  if (intent.minimizeWaste || (!intent.style && !intent.lightness)) {
    const minSc = (intent.style || intent.lightness) ? ranked[0].sc - 20 : -Infinity;
    for (const item of ranked.slice(0, 6)) {
      if (item.sc < minSc) continue;
      const ev = assistEvaluateLayout(item.t, W, L, intent.pattern, groutMm, wastePct);
      if (!ev || !chosenEval) continue;
      const curRank = (chosenEval.st.slivers || 0) * 20 + (chosenEval.st.boxes || 0) * 4;
      const newRank = (ev.st.slivers || 0) * 20 + (ev.st.boxes || 0) * 4;
      if (newRank < curRank) {
        chosen = item.t;
        chosenEval = ev;
      }
    }
  }

  const usePattern = intent.pattern || (chosenEval ? chosenEval.off : '0');
  const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
  let wallLow = null, wallTop = null, wallSplit = false, wallSplitH = 120;
  if (ty.wall) {
    const lightCandidates = tiles
      .filter(t => t.id !== chosen.id)
      .map(t => ({ t, luma: assistHexLuma(t.base), sc: assistScoreTile(t, Object.assign({}, intent, { lightness: 'light' })) }))
      .sort((a, b) => (b.luma + b.sc) - (a.luma + a.sc));
    const midCandidates = tiles
      .filter(t => t.id !== chosen.id)
      .map(t => ({ t, luma: assistHexLuma(t.base), sc: assistScoreTile(t, intent) }))
      .sort((a, b) => b.sc - a.sc);
    wallLow = (midCandidates[0] && midCandidates[0].t) || wallTile('back') || chosen;
    wallTop = (lightCandidates.find(x => x.t.id !== wallLow.id) || {}).t || wallLow;
    if (intent.wallTwoTone || wallLow.id !== wallTop.id) {
      wallSplit = wallH >= 100;
      wallSplitH = clamp(Math.round(wallH * 0.48), 90, Math.min(135, wallH - 40));
    }
  }

  const groutColor = assistPickGroutColor(chosen, intent);
  const offName = (typeof OFFSET_LABEL !== 'undefined' && OFFSET_LABEL[usePattern]) || 'معمولی';
  const patch = {
    floorId: chosen.id,
    offSel: usePattern,
    startMode: chosenEval ? chosenEval.startMode : null,
    startX: chosenEval ? chosenEval.sx : 0,
    startY: chosenEval ? chosenEval.sy : 0,
    grout: groutMm,
    groutColor,
    cutMap: intent.minimizeWaste ? true : !!s.cutMap,
  };
  if (ty.wall && wallLow) {
    patch.wallId = wallLow.id;
    patch.wallSplit = wallSplit;
    patch.wallSplitH = wallSplitH;
    patch.wallTopId = wallTop ? wallTop.id : wallLow.id;
  }

  const bullets = [];
  bullets.push(`کاشی کف: ${chosen.brand ? chosen.brand + ' · ' : ''}${chosen.name || 'بی‌نام'} (${fa(chosen.w)}×${fa(chosen.h)} سم)`);
  bullets.push(`چیدمان پیشنهادی: ${offName}${patch.startMode === 'center' ? ' + شروع از مرکز (کاهش تکهٔ باریک)' : ''}`);
  if (chosenEval && chosenEval.st) {
    const st = chosenEval.st;
    bullets.push(`برآورد کف: ${fa(st.tiles)} کاشی ≈ ${fa(st.boxes)} کارتن${st.slivers ? ` (فقط ${fa(st.slivers)} تکهٔ باریک)` : ' (بدون تکهٔ باریک ✓)'}`);
    if (st.priceTotal > 0) bullets.push(`برآورد هزینهٔ کف: حدود ${fmt(st.priceTotal, 0)} تومان`);
  }
  if (ty.wall && wallLow) {
    bullets.push(wallSplit
      ? `دیوار دوتکه: پایین «${wallLow.name || 'بی‌نام'}» تا ${fa(wallSplitH)} سم · بالا «${(wallTop && wallTop.name) || 'بی‌نام'}»`
      : `کاشی دیوار: «${wallLow.name || 'بی‌نام'}»`);
  }

  const introParts = [];
  if (intent.lightness === 'light') introParts.push('برای دلبازتر و روشن‌تر شدن فضا، رنگ روشن با بندکشی هم‌رنگ انتخاب شد.');
  else if (intent.lightness === 'dark') introParts.push('برای حس مدرن و کنتراست قوی، طیف تیره پیشنهاد شد.');
  if (curEval && curEval.st && curEval.sliversZero > 0 && chosenEval && (chosenEval.st.slivers || 0) < curEval.sliversZero) {
    introParts.push(`با این چیدمان، تکه‌های باریک لبه‌ها از ${fa(curEval.sliversZero)} به ${fa(chosenEval.st.slivers || 0)} کاهش پیدا می‌کند.`);
  }
  if (!introParts.length) {
    introParts.push(`بر اساس ابعاد ${fa(W)}×${fa(L)} سانتی‌متر در «${ty.name}»، این ترکیب کمترین پرت و بهترین هماهنگی را دارد.`);
  }

  return {
    mode: 'offline',
    title: 'پیشنهاد هوشمند برای ' + ty.name,
    reply: introParts.join(' '),
    bullets,
    patch,
    candidates: ranked.slice(0, 6).map(x => ({
      id: x.t.id, name: x.t.name, brand: x.t.brand, w: x.t.w, h: x.t.h, priceM2: x.t.priceM2 || 0,
    })),
  };
}

function assistApplyPatch(patch) {
  if (!patch) return;
  const s = roomStudio();
  if (patch.floorId && tileById(patch.floorId)) db.selRoom = patch.floorId;
  if (patch.offSel) {
    s.offF = patch.offSel;
    if (patch.wallId) s.offW = patch.offSel;
    $('#rmOffset').value = patch.offSel;
  }
  s.startMode = patch.startMode || null;
  s.startX = patch.startX || 0;
  s.startY = patch.startY || 0;
  if (patch.grout != null) {
    $('#rmGrout').value = String(patch.grout);
    if ($('#rmGroutVal')) $('#rmGroutVal').textContent = fa(patch.grout);
  }
  if (patch.groutColor) {
    db.ui.groutColor = patch.groutColor;
    const t = tileById(db.selRoom);
    if (t) t.groutColor = patch.groutColor;
  }
  if (typeof patch.cutMap === 'boolean') {
    s.cutMap = patch.cutMap;
    if ($('#rmCutMap')) $('#rmCutMap').checked = s.cutMap;
  }
  if (patch.wallId && tileById(patch.wallId)) {
    s.wallId = patch.wallId;
    s.walls = s.walls || {};
    WALL_SLOTS.forEach(x => { s.walls[x.id] = patch.wallId; });
  }
  if (typeof patch.wallSplit === 'boolean') s.wallSplit = patch.wallSplit;
  if (patch.wallSplitH) s.wallSplitH = patch.wallSplitH;
  if (patch.wallTopId && tileById(patch.wallTopId)) s.wallTopId = patch.wallTopId;
  saveDb();
  fillSelects();
  renderRoomStudio();
  if (typeof R3 !== 'undefined') R3.dirty = true;
  scheduleRender();
  switchTab('room');
  toast('پیشنهاد دستیار روی فضا اعمال شد ✨');
}

function assistCanProbeRemote() {
  if (typeof location === 'undefined') return false;
  const host = String(location.hostname || '');
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '';
  if (isLocal && !(db && db.ui && db.ui.assistOnline)) return false;
  return typeof navigator === 'undefined' ? false : navigator.onLine !== false;
}

async function assistCheckOnline() {
  if (!assistCanProbeRemote()) { ASSIST.onlineConfigured = false; return false; }
  if (ASSIST.onlineConfigured !== null) return ASSIST.onlineConfigured;
  try {
    const r = await fetch('api/assist', { method: 'GET', cache: 'no-store' });
    if (!r.ok) { ASSIST.onlineConfigured = false; return false; }
    const j = await r.json();
    ASSIST.onlineConfigured = !!(j && j.configured);
  } catch (e) {
    ASSIST.onlineConfigured = false;
  }
  return ASSIST.onlineConfigured;
}

async function assistAsk(query) {
  const rec = assistRecommend(query);
  const onlineReady = await assistCheckOnline();
  if (onlineReady) {
    try {
      const { W, L } = roomNumbers();
      const ty = curType();
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5500) : null;
      const r = await fetch('api/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          query,
          context: { type: ty.name, widthCm: W, lengthCm: L, hasWalls: !!ty.wall },
          candidates: rec.candidates,
        }),
      });
      if (timer) clearTimeout(timer);
      if (r.status === 429) {
        // محدودیت نرخ سمت سرور — بی‌صدا به موتور آفلاین برمی‌گردیم
        toast('تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید');
      } else if (r.ok) {
        const j = await r.json();
        if (j && j.ok && j.text) {
          rec.mode = 'online';
          rec.reply = j.text;
          if (j.provider === 'cloudflare' && window.kcRecordQuota) {
            window.kcRecordQuota('chat', j.neurons);
          }
        }
      }
    } catch (e) {
      /* بازگشت بی‌صدا به موتور آفلاین */
    }
  }
  return rec;
}

function assistUpdateBadge() {
  const b = $('#assistModeBadge');
  if (!b) return;
  const on = ASSIST.onlineConfigured === true && (typeof navigator === 'undefined' || navigator.onLine !== false);
  b.textContent = on ? 'آنلاین + آفلاین' : 'آفلاین هوشمند';
  b.classList.toggle('online', on);
}

function assistRenderFeed() {
  const feed = $('#assistFeed');
  if (!feed) return;
  if (!ASSIST.history.length) {
    feed.innerHTML =
      '<div class="assist-msg bot">' +
      '<b>دستیار طراحی در کنار شماست</b>' +
      '<p>ابعاد و نیاز فضا را بنویسید (مثلاً: «حمام کم‌نور و روشن با کمترین پرت و دیوار دوتکه») یا یکی از گزینه‌های آماده را بزنید تا بهترین کاشی و چیدمان را بچینم.</p>' +
      '</div>';
    return;
  }
  feed.innerHTML = ASSIST.history.map((item, idx) => {
    if (item.role === 'user') {
      return `<div class="assist-msg user">${esc(item.text)}</div>`;
    }
    const r = item.rec;
    const list = (r.bullets || []).map(x => `<li>${esc(x)}</li>`).join('');
    return `<div class="assist-msg bot">` +
      `<div class="assist-msg-head"><b>${esc(r.title)}</b><span class="assist-tag">${r.mode === 'online' ? 'آنلاین' : 'آفلاین'}</span></div>` +
      `<p>${esc(r.reply)}</p>` +
      (list ? `<ul>${list}</ul>` : '') +
      (r.patch ? `<button type="button" class="btn primary assist-apply" data-idx="${idx}">اعمال روی فضا ✨</button>` : '') +
      `</div>`;
  }).join('');
  feed.querySelectorAll('.assist-apply').forEach(btn => {
    btn.onclick = () => {
      const it = ASSIST.history[+btn.dataset.idx];
      if (it && it.rec && it.rec.patch) {
        assistApplyPatch(it.rec.patch);
        const modal = $('#assistModal');
        if (modal) modal.classList.remove('show');
      }
    };
  });
  feed.scrollTop = feed.scrollHeight;
}

async function assistSendQuery(rawText) {
  const q = String(rawText || '').trim();
  if (!q || ASSIST.busy) return;
  ASSIST.busy = true;
  const inp = $('#assistInput');
  if (inp) inp.value = '';
  ASSIST.history.push({ role: 'user', text: q });
  assistRenderFeed();
  try {
    const rec = await assistAsk(q);
    ASSIST.history.push({ role: 'bot', rec });
  } finally {
    ASSIST.busy = false;
    assistUpdateBadge();
    assistRenderFeed();
  }
}

function initAssist() {
  const btn = $('#btnAssist'), modal = $('#assistModal'), closeBtn = $('#assistClose');
  if (!btn || !modal) return;
  const openModal = () => {
    modal.classList.add('show');
    assistRenderFeed();
    assistCheckOnline().then(assistUpdateBadge);
    const inp = $('#assistInput');
    if (inp) setTimeout(() => inp.focus(), 80);
  };
  btn.onclick = openModal;
  if ($('#rmAssistBtn')) $('#rmAssistBtn').onclick = openModal;
  if (closeBtn) closeBtn.onclick = () => modal.classList.remove('show');
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('show'); });
  if ($('#assistSend')) $('#assistSend').onclick = () => assistSendQuery($('#assistInput') && $('#assistInput').value);
  if ($('#assistInput')) {
    $('#assistInput').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        assistSendQuery(e.target.value);
      }
    });
  }
  $$('#assistPrompts .chip').forEach(ch => {
    ch.onclick = () => assistSendQuery(ch.dataset.q || ch.textContent);
  });
  assistUpdateBadge();
}
