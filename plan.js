/* ============================================================
   هلدینگ سامان v2.11 — «نقشه اجرایی»
   الهام از Tilelook Planner Pro و EasyTile: برگهٔ A4 با پلان
   چیدمان، ابعاد، جدول متریال و برچسب برند — خروجی PDF (و JPG).
   همه روی دستگاه: بدون سرور، بدون کتابخانهٔ خارجی.
   ============================================================ */
'use strict';

function planB64ToBytes(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

/* PDF چندصفحه‌ای با تصویر JPEG برای هر برگه (A4) */
function planPdfFromPages(pages, pwPt, phPt) {
  const enc = new TextEncoder();
  const parts = [];
  let offset = 0;
  const offs = [];
  const push = s => { const u = typeof s === 'string' ? enc.encode(s) : s; parts.push(u); offset += u.length; };
  push('%PDF-1.4\n');
  offs[1] = offset; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pageObjNums = pages.map((_, i) => 3 + i * 3);
  offs[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [' + pageObjNums.map(n => n + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>\nendobj\n');
  pages.forEach((p, i) => {
    const pageObj = 3 + i * 3, imgObj = pageObj + 1, contObj = pageObj + 2;
    offs[pageObj] = offset;
    push(pageObj + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pwPt + ' ' + phPt + '] /Resources << /XObject << /Im0 ' + imgObj + ' 0 R >> >> /Contents ' + contObj + ' 0 R >>\nendobj\n');
    offs[imgObj] = offset;
    push(imgObj + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + p.iw + ' /Height ' + p.ih + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jb.length + ' >>\nstream\n');
    push(p.jb); push('\nendstream\nendobj\n');
    const content = 'q ' + pwPt + ' 0 0 ' + phPt + ' 0 0 cm /Im0 Do Q';
    offs[contObj] = offset;
    push(contObj + ' 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
  });
  const objCount = 3 + pages.length * 3;
  const xrefOff = offset;
  let xref = 'xref\n0 ' + objCount + '\n0000000000 65535 f \n';
  for (let i = 1; i < objCount; i++) xref += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(xref);
  push('trailer\n<< /Size ' + objCount + ' /Root 1 0 R >>\nstartxref\n' + xrefOff + '\n%%EOF');
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  parts.forEach(p => { out.set(p, o); o += p.length; });
  return out;
}

/* سازگاری با API تک‌صفحه‌ای */
function planPdfFromJpeg(jb, iw, ih, pwPt, phPt) {
  return planPdfFromPages([{ jb, iw, ih }], pwPt, phPt);
}

let planLogoImg = null;
try {
  if (typeof Image !== 'undefined') {
    planLogoImg = new Image();
    planLogoImg.src = 'icon-192.png';
    window.__planMfsImg = new Image(); window.__planMfsImg.src = window.MFS_LOGO_BLACK || 'assets/mfs-logo-black.png';
  }
} catch (e) {}

function planBrandInfo() {
  let shop = '', client = '';
  try { shop = (localStorage.getItem('kcShopName_v1') || '').trim(); if (['گروه امپارس','امپارس','EMPARS','کاشی‌چین'].includes(shop)) shop = 'هلدینگ سامان'; } catch (e) {}
  try { client = (localStorage.getItem('kcClientName_v1') || '').trim(); } catch (e) {}
  return { shop, client };
}

function planDrawHeader(g, PW, PH, M, subtitle, pageNum, totalPages) {
  const brand = planBrandInfo();
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, PW, PH);
  g.direction = 'rtl';
  g.textBaseline = 'alphabetic';
  g.strokeStyle = '#211d18'; g.lineWidth = 6;
  g.strokeRect(M * 0.5, M * 0.5, PW - M, PH - M);
  g.lineWidth = 2;
  g.strokeRect(M * 0.5 + 14, M * 0.5 + 14, PW - M - 28, PH - M - 28);

  const y = M + 150;
  let titleRight = PW - M;
  if (planLogoImg && planLogoImg.complete && planLogoImg.naturalWidth) {
    const ls = 148, lx = PW - M - ls, ly = M + 48;
    try {
      g.drawImage(planLogoImg, lx, ly, ls, ls);
      g.strokeStyle = '#c59b2c'; g.lineWidth = 3;
      g.strokeRect(lx, ly, ls, ls);
      titleRight = lx - 34;
    } catch (e) {}
  }
  g.fillStyle = '#9e741f';
  g.font = 'bold 84px Vazir, Tahoma, sans-serif';
  g.textAlign = 'right';
  g.fillText(brand.shop || 'هلدینگ سامان', titleRight, y, PW * 0.48);
  g.fillStyle = '#211d18';
  g.font = 'bold 54px Vazir, Tahoma, sans-serif';
  g.fillText(subtitle, titleRight, y + 84, PW * 0.55);
  g.fillStyle = '#6b6355';
  g.font = '38px Vazir, Tahoma, sans-serif';
  let dateStr = '';
  try { dateStr = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch (e) {}
  g.textAlign = 'left';
  g.fillText(dateStr + (totalPages > 1 ? ' · صفحه ' + fa(pageNum) + ' از ' + fa(totalPages) : ''), M, y);
  g.fillText(brand.client ? ('مشتری / پروژه: ' + brand.client) : 'برآورد اجرایی هلدینگ سامان', M, y + 60, PW * 0.45);
  g.strokeStyle = '#ddd6c9'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(M, y + 110); g.lineTo(PW - M, y + 110); g.stroke();
  return y;
}

function planDrawFooter(g, PW, PH, M) {
  const brand = planBrandInfo();
  g.fillStyle = '#766d5f';
  g.font = '36px Vazir, Tahoma, sans-serif';
  g.textAlign = 'center';
  g.fillText('مقادیر تقریبی است — پیش از نصب، برداشت میدانی کنید', PW / 2, PH - M * 0.5 - 60);
  const mfs = window.__planMfsImg;
  if (mfs && mfs.complete && mfs.naturalWidth) { const mw = 184, mh = Math.round(mw * 179 / 460); g.save(); g.globalAlpha = 1; try { g.drawImage(mfs, M, PH - mh - 22, mw, mh); } catch (e) {} g.restore(); }
}

/* --- برگهٔ ۱: نقشه کف روی canvas --- */
function planDrawSheet(g, PW, PH, pageNum, totalPages) {
  const st = computeStats();
  const ty = curType();
  const s = roomStudio();
  const t = st.tile;
  const M = 130;                       // حاشیهٔ برگه
  const y = planDrawHeader(g, PW, PH, M, 'نقشه اجرایی کف — ' + ty.name, pageNum || 1, totalPages || 1);

  // ---- پلان ----
  const grout = (+$('#rmGrout').value || 0) / 10;
  const offSel = String(st.offSel);
  const rot90 = st.rot90;
  const twr = rot90 ? t.h : t.w, thr = rot90 ? t.w : t.h;
  const pitchX = twr + grout, pitchY = thr + grout;
  const sx0 = (+s.startX || 0), sy0 = (+s.startY || 0);
  const ops = Array.isArray(s.openings) ? s.openings : [];
  const planTop = y + 190;
  const tableH = 820;
  const availW = PW - M * 2 - 260;               // جا برای خط ابعاد راست
  const availH = PH - M - tableH - planTop - 220;
  const scale = Math.min(availW / st.W, availH / st.L);
  const rw = st.W * scale, rh = st.L * scale;
  const px = M + 130, py = planTop;
  const img = (imgCache && imgCache.get && imgCache.get(t.id)) || null;

  g.save();
  // زمینهٔ بندکشی
  g.fillStyle = t.groutColor || '#d8d2c4';
  g.fillRect(px - 8, py - 8, rw + 16, rh + 16);
  g.beginPath(); g.rect(px, py, rw, rh); g.clip();
  // کاشی‌ها
  const rows = Math.ceil(st.L / pitchY) + 2, cols = Math.ceil(st.W / pitchX) + 3;
  const opCover = (ix0, iy0, ix1, iy1) => {
    if (!ops.length) return 0;
    if (ops.length === 1) {
      const o = ops[0];
      const ax = Math.min(ix1, o.x + o.w) - Math.max(ix0, o.x);
      const ay = Math.min(iy1, o.y + o.h) - Math.max(iy0, o.y);
      return (ax > 0 && ay > 0) ? ax * ay : 0;
    }
    const clipped = [];
    for (let k = 0; k < ops.length; k++) {
      const o = ops[k];
      const ax0 = Math.max(ix0, o.x), ax1 = Math.min(ix1, o.x + o.w);
      const ay0 = Math.max(iy0, o.y), ay1 = Math.min(iy1, o.y + o.h);
      if (ax1 > ax0 && ay1 > ay0) clipped.push({ x: ax0, y: ay0, w: ax1 - ax0, h: ay1 - ay0 });
    }
    return typeof rectUnionArea === 'function' ? rectUnionArea(clipped) : clipped.reduce((a, r) => a + r.w * r.h, 0);
  };
  const drawPlanTile = (cx, cy, cw, ch, rotImg, ix0, iy0, ix1, iy1, fx, fy) => {
    if (ops.length && opCover(ix0, iy0, ix1, iy1) >= (ix1 - ix0) * (iy1 - iy0) * 0.985) return;
    const dx = px + ix0 * scale, dy = py + iy0 * scale;
    const dw = (ix1 - ix0) * scale, dh = (iy1 - iy0) * scale;
    if (img && img.complete && img.naturalWidth) {
      if (rotImg || fx < 0 || fy < 0) {
        g.save();
        g.beginPath(); g.rect(dx, dy, dw, dh); g.clip();
        g.translate(px + (cx + cw / 2) * scale, py + (cy + ch / 2) * scale);
        if (rotImg) g.rotate(Math.PI / 2);
        if (fx < 0 || fy < 0) g.scale(fx || 1, fy || 1);
        const rwc = rotImg ? ch : cw, rhc = rotImg ? cw : ch;
        try { g.drawImage(img, -rwc * scale / 2, -rhc * scale / 2, rwc * scale, rhc * scale); }
        catch (e) { g.fillStyle = t.base || '#cfc8ba'; g.fillRect(-rwc * scale / 2, -rhc * scale / 2, rwc * scale, rhc * scale); }
        g.restore();
      } else {
        const sw = img.naturalWidth * (ix1 - ix0) / cw;
        const sh = img.naturalHeight * (iy1 - iy0) / ch;
        const sox = img.naturalWidth * ((ix0 - cx) / cw);
        const soy = img.naturalHeight * ((iy0 - cy) / ch);
        try { g.drawImage(img, sox, soy, Math.min(sw, img.naturalWidth - sox), Math.min(sh, img.naturalHeight - soy), dx, dy, dw, dh); }
        catch (e) { g.fillStyle = t.base || '#cfc8ba'; g.fillRect(dx, dy, dw, dh); }
      }
    } else { g.fillStyle = t.base || '#cfc8ba'; g.fillRect(dx, dy, dw, dh); }
    g.strokeStyle = 'rgba(33,29,24,.25)'; g.lineWidth = 1.5;
    g.strokeRect(dx, dy, dw, dh);
  };
  if (offSel === 'herr' && typeof forEachHerringbone === 'function') {
    forEachHerringbone({ x: 0, y: 0, w: st.W, h: st.L }, t, grout, sx0, sy0, 60000, (cell, ix0, iy0, ix1, iy1) => {
      drawPlanTile(cell.x, cell.y, cell.w, cell.h, cell.rot, ix0, iy0, ix1, iy1, 1, 1);
    });
  } else if (rows * cols < 60000) {
    const isBook = offSel === 'book';
    for (let r = Math.floor(-sy0 / pitchY); r < rows; r++) {
      const ry = r * pitchY + sy0;
      if (ry >= st.L) break;
      const shift = typeof rowShiftFor === 'function' ? rowShiftFor(r, pitchX, offSel)
        : ((((r % 2) + 2) % 2 === 1) ? ((parseFloat(offSel) || 0) / 100) * pitchX : 0);
      const fy = isBook && (((r % 2) + 2) % 2 === 1) ? -1 : 1;
      for (let c = Math.floor((-shift - sx0) / pitchX); ; c++) {
        if (c * pitchX + shift + sx0 >= st.W) break;
        if (c > cols + 40) break;
        const x = c * pitchX + shift + sx0;
        const ix0 = Math.max(x, 0), ix1 = Math.min(x + twr, st.W);
        const iy0 = Math.max(ry, 0), iy1 = Math.min(ry + thr, st.L);
        if (ix1 <= ix0 + 0.01 || iy1 <= iy0 + 0.01) continue;
        const fx = isBook && (((c % 2) + 2) % 2 === 1) ? -1 : 1;
        drawPlanTile(x, ry, twr, thr, rot90, ix0, iy0, ix1, iy1, fx, fy);
      }
    }
  }
  g.restore();
  // بازشوها روی پلان
  if (ops.length) {
    g.save();
    ops.forEach(o => {
      const ox = px + o.x * scale, oy = py + o.y * scale, ow = o.w * scale, oh = o.h * scale;
      g.fillStyle = o.kind === 'win' ? 'rgba(31,108,143,.22)' : 'rgba(143,74,28,.18)';
      g.fillRect(ox, oy, ow, oh);
      g.strokeStyle = o.kind === 'win' ? '#1f6c8f' : '#8f4a1c';
      g.lineWidth = 5;
      g.strokeRect(ox, oy, ow, oh);
      if (o.kind === 'win') {
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(ox, oy + oh / 2); g.lineTo(ox + ow, oy + oh / 2);
        g.moveTo(ox + ow / 2, oy); g.lineTo(ox + ow / 2, oy + oh); g.stroke();
      } else {
        g.lineWidth = 3;
        g.beginPath();
        g.arc(ox, oy + oh, Math.min(ow, oh), -Math.PI / 2, 0);
        g.stroke();
      }
      g.fillStyle = '#211d18';
      g.font = 'bold 34px Vazir, Tahoma, sans-serif';
      g.textAlign = 'center';
      g.fillText((o.kind === 'win' ? 'پنجره ' : 'در ') + fa(o.w), ox + ow / 2, oy + oh / 2 + 12);
    });
    g.restore();
  }
  // دیوار محیطی
  g.strokeStyle = '#211d18'; g.lineWidth = 10;
  g.strokeRect(px, py, rw, rh);

  // خط ابعاد افقی (پایین)
  g.strokeStyle = '#6b6355'; g.lineWidth = 3;
  const dy = py + rh + 70;
  g.beginPath(); g.moveTo(px, dy); g.lineTo(px + rw, dy); g.stroke();
  [[px, 1], [px + rw, -1]].forEach(([xx, dir]) => {
    g.beginPath(); g.moveTo(xx, dy - 18); g.lineTo(xx, dy + 18); g.stroke();
    g.beginPath(); g.moveTo(xx, dy); g.lineTo(xx + dir * 26, dy - 10); g.moveTo(xx, dy); g.lineTo(xx + dir * 26, dy + 10); g.stroke();
  });
  g.fillStyle = '#211d18';
  g.font = 'bold 46px Vazir, Tahoma, sans-serif';
  g.textAlign = 'center';
  g.fillText(fa(st.W) + ' سانتی‌متر', px + rw / 2, dy + 74);
  // خط ابعاد عمودی (راستِ پلان)
  const dx2 = px + rw + 90;
  g.beginPath(); g.moveTo(dx2, py); g.lineTo(dx2, py + rh); g.stroke();
  [[py, 1], [py + rh, -1]].forEach(([yy, dir]) => {
    g.beginPath(); g.moveTo(dx2 - 18, yy); g.lineTo(dx2 + 18, yy); g.stroke();
    g.beginPath(); g.moveTo(dx2, yy); g.lineTo(dx2 - 10, yy + dir * 26); g.moveTo(dx2, yy); g.lineTo(dx2 + 10, yy + dir * 26); g.stroke();
  });
  g.save();
  g.translate(dx2 + 74, py + rh / 2);
  g.rotate(Math.PI / 2);
  g.fillText(fa(st.L) + ' سانتی‌متر', 0, 0);
  g.restore();
  // برچسب مشخصات کاشی
  g.textAlign = 'center';
  g.font = '42px Vazir, Tahoma, sans-serif';
  g.fillStyle = '#6b6355';
  const startLabel = (+s.startX || +s.startY || s.startMode === 'center')
    ? (' · ' + (s.startMode === 'center' ? 'قرینه از مرکز' : 'شروع بهینه') + ' ' + fa(Math.round(s.startX)) + ',' + fa(Math.round(s.startY)))
    : '';
  g.fillText('کاشی ' + fa(t.w) + '×' + fa(t.h) + ' · ' + (OFFSET_LABEL[offSel] || 'معمولی') + ' · بندکشی ' + fa(+$('#rmGrout').value || 0) + ' میلی‌متر' + startLabel, px + rw / 2, py - 34);

  // ---- جدول متریال ----
  const ty0 = py + rh + 200;
  const rowsT = [];
  rowsT.push(['کاشی کف', (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام') + ' — ' + fa(t.w) + '×' + fa(t.h)]);
  if (ops.length && typeof opArea === 'function' && opArea() > 0) {
    const grossM2 = st.W * st.L / 10000;
    const netM2 = Math.max(0, grossM2 - opArea() / 10000);
    rowsT.push(['کسر بازشو', fa(ops.length) + ' بازشو — ' + fa((opArea() / 10000).toFixed(2)) + ' م²']);
    rowsT.push(['مساحت خالص کف', fa(netM2.toFixed(2)) + ' متر مربع' + ' (از ' + fa(grossM2.toFixed(2)) + ')']);
  } else {
    rowsT.push(['مساحت کف', fa(st.m2.toFixed(2)) + ' متر مربع']);
  }
  rowsT.push(['تعداد کاشی', fa(st.tiles) + ' عدد' + (st.cuts ? ' (با ' + fa(st.cuts) + ' برش‌خور)' : '')]);
  rowsT.push(['کارتن لازم', fa(st.boxes) + ' کارتن' + (t.perBox ? ' (هر کارتن ' + fa(t.perBox) + ' کاشی)' : '')]);
  rowsT.push(['پرت و شکست', fa(st.waste) + '٪']);
  let grandPrice = st.priceTotal || 0;
  if (ty.wall && typeof wallSummary === 'function') {
    const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
    const ws = wallSummary(st.W, st.L, wallH, offWall(), +$('#rmWaste').value || 0);
    if (ws && ws.groups.length) {
      grandPrice += (ws.tot.priceTotal || 0);
      ws.groups.forEach(gr => {
        const wt = gr.tile;
        let lbl = ws.groups.length === 1 ? 'کاشی دیوار (۴ دیوار)' : 'دیوار (' + gr.names.join('، ') + ')';
        if (gr.names.length === 4 && gr.names.every(n => n.includes('(پایین)'))) lbl = 'بخش پایین (۴ دیوار)';
        else if (gr.names.length === 1 && gr.names[0] === 'بالای دیوار') lbl = 'بخش بالا (۴ دیوار)';
        rowsT.push([lbl, (wt.brand ? wt.brand + ' · ' : '') + (wt.name || 'بی‌نام') + ' — ' + fa(gr.tiles) + ' کاشی ≈ ' + fa(gr.boxes) + ' کارتن']);
      });
    }
  } else if (ty.wall) {
    const wt = wallTile(s.wallFocus || 'back');
    if (wt) {
      const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
      const stw = statsFor(wt, st.W, wallH, offWall(), +$('#rmWaste').value || 0);
      if (stw) rowsT.push(['کاشی دیوار (هر دیوار)', (wt.brand ? wt.brand + ' · ' : '') + (wt.name || '') + ' — ' + fa(stw.tiles) + ' کاشی ≈ ' + fa(stw.boxes) + ' کارتن']);
    }
  }
  if (grandPrice > 0) {
    rowsT.push(['برآورد هزینه کل', fmt(grandPrice, 0) + ' تومان (بر اساس کارتن)']);
  }
  const maxTableH = (PH - M * 0.5 - 120) - ty0;
  const rowH = Math.min(92, Math.max(54, Math.floor(maxTableH / Math.max(1, rowsT.length))));
  const tw2 = PW - M * 2;
  const divX = M + tw2 * 0.68;
  g.strokeStyle = '#ddd6c9'; g.lineWidth = 2;
  g.fillStyle = '#faf7f1';
  g.fillRect(M, ty0, tw2, rowH * rowsT.length);
  rowsT.forEach((row, i) => {
    const ry = ty0 + i * rowH;
    g.strokeRect(M, ry, tw2, rowH);
    g.beginPath(); g.moveTo(divX, ry); g.lineTo(divX, ry + rowH); g.stroke();
    g.fillStyle = '#6b6355';
    g.font = 'bold 38px Vazir, Tahoma, sans-serif';
    g.textAlign = 'right';
    g.fillText(row[0], M + tw2 - 28, ry + rowH * 0.66, tw2 * 0.32 - 56);
    g.fillStyle = '#211d18';
    g.font = '38px Vazir, Tahoma, sans-serif';
    g.textAlign = 'right';
    g.fillText(row[1], divX - 28, ry + rowH * 0.66, tw2 * 0.68 - 56);
  });

  planDrawFooter(g, PW, PH, M);
}

/* --- برگهٔ ۲: نمای ۴ دیوار (اگر فضا دیوار داشته باشد) --- */
function planDrawWallsSheet(g, PW, PH, pageNum, totalPages) {
  const st = computeStats();
  const ty = curType();
  const M = 130;
  const y = planDrawHeader(g, PW, PH, M, 'نمای اجرایی دیوارها — ' + ty.name, pageNum, totalPages);
  const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
  const grout = (+$('#rmGrout').value || 0) / 10;
  const waste = +$('#rmWaste').value || 0;
  const ws = wallSummary(st.W, st.L, wallH, offWall(), waste);

  const gridTop = y + 180;
  const gapX = 90, gapY = 140;
  const cellW = (PW - M * 2 - gapX) / 2;
  const cellH = 880;
  const maxSpan = Math.max(st.W, st.L, 1);
  const sc = Math.min((cellW - 40) / maxSpan, (cellH - 130) / wallH);

  ws.per.forEach((p, idx) => {
    const col = idx % 2, row = Math.floor(idx / 2);
    const bx = M + col * (cellW + gapX);
    const by = gridTop + row * (cellH + gapY);
    const span = p.x.span === 'L' ? st.L : st.W;
    const rw = span * sc, rh = wallH * sc;
    const ox = bx + (cellW - rw) / 2, oy = by + 70;
    g.fillStyle = '#211d18';
    g.font = 'bold 42px Vazir, Tahoma, sans-serif';
    g.textAlign = 'center';
    g.fillText(p.x.name + ' — ' + fa(span) + '×' + fa(wallH) + ' سم', bx + cellW / 2, by + 30);
    if (p.split && p.topT && typeof drawTilesRect === 'function') {
      const topH = wallH - p.splitH;
      drawTilesRect(g, v => ox + v * sc, v => oy + v * sc, sc, { x: 0, y: 0, w: span, h: topH }, p.topT, tileImage(p.topT), grout, offWall(), p.topT.base, p.topT.groutColor);
      drawTilesRect(g, v => ox + v * sc, v => oy + v * sc, sc, { x: 0, y: topH, w: span, h: p.splitH }, p.t, tileImage(p.t), grout, offWall(), p.t.base, p.t.groutColor);
      g.fillStyle = '#c8aa7e';
      g.fillRect(ox, oy + topH * sc - 3, rw, 6);
    } else if (p.t && typeof drawTilesRect === 'function') {
      const wImg = tileImage(p.t);
      drawTilesRect(g, v => ox + v * sc, v => oy + v * sc, sc, { x: 0, y: 0, w: span, h: wallH }, p.t, wImg, grout, offWall(), p.t.base, p.t.groutColor);
    } else {
      g.fillStyle = '#efe9dc';
      g.fillRect(ox, oy, rw, rh);
    }
    g.strokeStyle = '#211d18'; g.lineWidth = 6;
    g.strokeRect(ox, oy, rw, rh);
    g.fillStyle = '#6b6355';
    g.font = '34px Vazir, Tahoma, sans-serif';
    const cap = p.t
      ? ((p.t.brand ? p.t.brand + ' · ' : '') + (p.t.name || 'بی‌نام') + (p.split && p.topT ? ' + ' + (p.topT.name || 'بی‌نام') : '') + ' — ' + fa(p.st.tiles) + ' کاشی')
      : 'بدون کاشی دیوار';
    g.fillText(cap, bx + cellW / 2, oy + rh + 54, cellW);
  });

  // خلاصهٔ کارتن‌های دیوار پایین صفحه
  const sumY = gridTop + 2 * (cellH + gapY) + 40;
  const tw2 = PW - M * 2;
  const rowsW = ws.groups.map(gr => [
    gr.names.join('، '),
    (gr.tile.brand ? gr.tile.brand + ' · ' : '') + (gr.tile.name || 'بی‌نام') + ' — ' + fa(gr.tiles) + ' کاشی ≈ ' + fa(gr.boxes) + ' کارتن' + (gr.priceTotal > 0 ? ' (' + fmt(gr.priceTotal, 0) + ' ت)' : '')
  ]);
  rowsW.push(['جمع کل دیوارها', fa(ws.tot.tiles) + ' کاشی ≈ ' + fa(ws.tot.boxes) + ' کارتن (پرت ' + fa(waste) + '٪)']);
  const maxH = (PH - M * 0.5 - 120) - sumY;
  const rowH = Math.min(84, Math.max(52, Math.floor(maxH / Math.max(1, rowsW.length))));
  const divX = M + tw2 * 0.68;
  g.fillStyle = '#faf7f1';
  g.fillRect(M, sumY, tw2, rowH * rowsW.length);
  g.strokeStyle = '#ddd6c9'; g.lineWidth = 2;
  rowsW.forEach((r, i) => {
    const ry = sumY + i * rowH;
    g.strokeRect(M, ry, tw2, rowH);
    g.beginPath(); g.moveTo(divX, ry); g.lineTo(divX, ry + rowH); g.stroke();
    g.fillStyle = '#6b6355'; g.font = 'bold 36px Vazir, Tahoma, sans-serif'; g.textAlign = 'right';
    g.fillText(r[0], M + tw2 - 24, ry + rowH * 0.66, tw2 * 0.32 - 48);
    g.fillStyle = '#211d18'; g.font = '36px Vazir, Tahoma, sans-serif';
    g.fillText(r[1], divX - 24, ry + rowH * 0.66, tw2 * 0.68 - 48);
  });

  planDrawFooter(g, PW, PH, M);
}

/* --- برگهٔ ۳: نمای سه‌بعدی فضا --- */
function planDraw3DSheet(g, PW, PH, cv3d, pageNum, totalPages) {
  const st = computeStats();
  const ty = curType();
  const M = 130;
  const y = planDrawHeader(g, PW, PH, M, 'تصویر سه‌بعدی چیدمان — ' + ty.name, pageNum, totalPages);
  const boxTop = y + 180;
  const boxW = PW - M * 2;
  const boxH = Math.round(boxW * (cv3d.height / Math.max(1, cv3d.width)));
  g.fillStyle = '#efe9dc';
  g.fillRect(M, boxTop, boxW, boxH);
  g.drawImage(cv3d, M, boxTop, boxW, boxH);
  g.strokeStyle = '#211d18'; g.lineWidth = 6;
  g.strokeRect(M, boxTop, boxW, boxH);
  g.fillStyle = '#211d18';
  g.font = 'bold 42px Vazir, Tahoma, sans-serif';
  g.textAlign = 'center';
  g.fillText('ابعاد فضا: ' + fa(st.W) + '×' + fa(st.L) + ' سانتی‌متر · چیدمان کف: ' + (OFFSET_LABEL[String(st.offSel)] || 'معمولی'), PW / 2, boxTop + boxH + 100);
  g.fillStyle = '#6b6355';
  g.font = '38px Vazir, Tahoma, sans-serif';
  g.fillText('کاشی کف: ' + (st.tile.brand ? st.tile.brand + ' · ' : '') + (st.tile.name || 'بی‌نام') + ' (' + fa(st.boxes) + ' کارتن)', PW / 2, boxTop + boxH + 170);
  planDrawFooter(g, PW, PH, M);
}

/* ---------- v2.19: صفحهٔ پیشنهاد فروش برای مشتری ----------
 * تفاوت با برگهٔ نقشه: آن برای بناست، این برای مشتری. کاغذی که فروشنده
 * دست مشتری می‌دهد: کدام کاشی، چند کارتن، چند متر، چقدر.
 * محاسبات از lib/quote.js می‌آید تا این‌جا فقط رنگ و چیدمان باشد. */
function planDrawQuoteSheet(g, PW, PH, rows, tot, meta, pageNum, totalPages) {
  const M = 150;
  const y0 = planDrawHeader(g, PW, PH, M, 'پیشنهاد فروش کاشی', pageNum, totalPages);
  const Q = (typeof kcQuote !== 'undefined') ? kcQuote : null;
  const money = v => Q ? Q.faNum(Q.money(v)) : String(v);
  const faN = v => Q ? Q.faNum(v) : String(v);

  let y = y0 + 190;
  g.direction = 'rtl';

  /* نوار شماره و تاریخ */
  g.fillStyle = '#211d18';
  g.font = 'bold 44px Vazir, Tahoma, sans-serif';
  g.textAlign = 'right';
  g.fillText('شماره: ' + (meta.number || '—'), PW - M, y);
  g.fillStyle = '#6b6355';
  g.font = '38px Vazir, Tahoma, sans-serif';
  g.textAlign = 'left';
  g.fillText('تاریخ: ' + (meta.jalali || ''), M, y);
  y += 90;

  /* جدول */
  const colX = [PW - M, PW - M - 800, PW - M - 1060, PW - M - 1300, PW - M - 1520, M];
  const heads = ['کاشی', 'ابعاد (cm)', 'کارتن', 'متر مربع', 'مبلغ (تومان)'];
  const headY = y + 62;

  g.fillStyle = '#f6f1e6';
  g.fillRect(M, y, PW - M * 2, 92);
  g.strokeStyle = '#d8cfba'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(M, y + 92); g.lineTo(PW - M, y + 92); g.stroke();

  g.fillStyle = '#7a6a48';
  g.font = 'bold 34px Vazir, Tahoma, sans-serif';
  g.textAlign = 'right';
  g.fillText(heads[0], colX[0] - 20, headY);
  g.textAlign = 'center';
  for (let i = 1; i < heads.length - 1; i++) {
    const cx = (colX[i] + colX[i + 1]) / 2;
    g.fillText(heads[i], cx, headY);
  }
  g.textAlign = 'left';
  g.fillText(heads[4], colX[5] + 20, headY);

  y += 120;
  const rowH = 116;
  const maxRows = Math.floor((PH - y - 620) / rowH);

  rows.slice(0, maxRows).forEach((r, i) => {
    if (i % 2 === 1) {
      g.fillStyle = '#fbf9f4';
      g.fillRect(M, y - 30, PW - M * 2, rowH);
    }
    g.fillStyle = '#211d18';
    g.font = 'bold 32px Vazir, Tahoma, sans-serif';
    g.textAlign = 'right';
    // نام کاشی حداکثر در عرض ستون؛ CSS canvas خودش کوچک نمی‌کند
    g.fillText(String(r.name).slice(0, 34), colX[0] - 20, y + 40, 780);

    g.fillStyle = '#6b6355';
    g.font = '28px Vazir, Tahoma, sans-serif';
    // برند زیر نام
    if (r.brand) g.fillText(String(r.brand), colX[0] - 20, y + 76, 780);

    g.fillStyle = '#211d18';
    g.font = '30px Vazir, Tahoma, sans-serif';
    g.textAlign = 'center';
    g.fillText(faN(r.w) + '×' + faN(r.h), (colX[1] + colX[2]) / 2, y + 52);
    g.fillText(faN(r.boxes), (colX[2] + colX[3]) / 2, y + 52);
    g.fillText(faN(Q ? Q.round2(r.withWasteM2) : r.withWasteM2), (colX[3] + colX[4]) / 2, y + 52);

    g.fillStyle = r.total > 0 ? '#211d18' : '#9a9184';
    g.font = 'bold 30px Vazir, Tahoma, sans-serif';
    g.textAlign = 'left';
    g.fillText(r.total > 0 ? money(r.total) : 'استعلام', colX[5] + 20, y + 52);

    g.strokeStyle = '#eee7d9'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(M, y + 86); g.lineTo(PW - M, y + 86); g.stroke();
    y += rowH;
  });

  /* اگر ردیف‌ها جا نشدند، صریح بگوییم (نه اینکه ساکت حذف شوند) */
  if (rows.length > maxRows) {
    g.fillStyle = '#a34c20';
    g.font = 'bold 28px Vazir, Tahoma, sans-serif';
    g.textAlign = 'center';
    g.fillText('و ' + faN(rows.length - maxRows) + ' ردیف دیگر — فایل اکسل همراه این پیشنهاد را ببینید', PW / 2, y + 30);
    y += 60;
  }

  /* جعبهٔ جمع کل — پایین صفحه، چپ‌چین تا با RTL قاطی نشود */
  const boxW = 760, boxH = 470;
  const bx = M + 40, by = PH - M - boxH - 120;
  g.fillStyle = '#faf6ee';
  g.fillRect(bx, by, boxW, boxH);
  g.strokeStyle = '#c59b2c'; g.lineWidth = 3;
  g.strokeRect(bx, by, boxW, boxH);

  let ly = by + 78;
  const line = (label, value, opts) => {
    const o = opts || {};
    g.fillStyle = o.strong ? '#211d18' : '#6b6355';
    g.font = (o.strong ? 'bold 36px' : '30px') + ' Vazir, Tahoma, sans-serif';
    g.textAlign = 'right';
    g.fillText(label, bx + boxW - 40, ly);
    g.textAlign = 'left';
    g.fillStyle = o.strong ? '#9e741f' : '#211d18';
    g.fillText(value, bx + 40, ly);
    ly += o.gap || 74;
  };
  line('تعداد کارتن', faN(tot.boxes));
  line('متر مربع (با پرت)', faN(tot.withWasteM2) + ' متر');
  line('جمع', money(tot.subtotal) + ' تومان');
  if (tot.discount > 0) line('تخفیف ' + faN(tot.discountPct) + '٪', '− ' + money(tot.discount));
  if (tot.vat > 0) line('مالیات ' + faN(tot.vatPct) + '٪', money(tot.vat));
  g.strokeStyle = '#ddd6c9'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(bx + 40, ly - 44); g.lineTo(bx + boxW - 40, ly - 44); g.stroke();
  ly += 20;
  line('مبلغ نهایی', money(tot.grand) + ' تومان', { strong: true, gap: 0 });

  /* توضیح کنار جعبه */
  g.fillStyle = '#766d5f';
  g.font = '30px Vazir, Tahoma, sans-serif';
  g.textAlign = 'right';
  const notes = [
    '• مبالغ بر اساس تعداد کارتن کامل است، نه متراژ خالص.',
    '• درصد پرت برای برش و شکستگی در محاسبه لحاظ شده است.',
    '• قیمت‌ها تا پایان اعتبار پیشنهاد ثابت می‌ماند.',
    '• پیش از سفارش، نمونهٔ کاشی را از نزدیک ببینید.',
  ];
  notes.forEach((t, i) => g.fillText(t, PW - M - 40, by + 90 + i * 62, 1200));

  try { planDrawFooter(g, PW, PH, M); } catch (e) {}
}

/* ساخت ردیف‌های پیشنهاد از طرح فعلی برنامه.
 * اتاق + دیوار + کاشی‌های انتخابی. */
function planQuoteRows() {
  const Q = (typeof kcQuote !== 'undefined') ? kcQuote : null;
  if (!Q) return { rows: [], tot: Q ? Q.totals([]) : null, meta: {} };
  const rows = [];
  let waste = 10;
  try { const wv = document.getElementById('rmWaste'); if (wv) waste = +wv.value || 10; } catch (e) {}

  // کف
  try {
    const st = computeStats();
    if (st && st.tile) rows.push(Q.row(st.tile, st.netM2 || st.m2, { wastePct: waste }));
  } catch (e) {}

  // دیوار
  try {
    if (typeof wallSummary === 'function') {
      const ws = wallSummary();
      if (ws && ws.groups) {
        ws.groups.forEach(gr => {
          if (gr.tile) rows.push(Q.row(gr.tile, gr.m2 || 0, { wastePct: waste }));
        });
      }
    }
  } catch (e) {}

  /* اگر هیچ کاشی‌ای حساب نشد (مثلاً فضا انتخاب نشده)، از کاشی‌های
   * انتخاب‌شدهٔ کاربر استفاده کن تا کاغذ خالی صادر نشود. */
  if (!rows.length && typeof db !== 'undefined' && db.tiles) {
    const sel = [db.selPreview, db.selRoom].filter(Boolean);
    [...new Set(sel)].forEach(id => {
      const t = db.tiles.find(x => x.id === id);
      if (t) rows.push(Q.row(t, 1, { wastePct: waste }));
    });
  }

  const brand = planBrandInfo();
  return {
    rows,
    tot: Q.totals(rows),
    meta: {
      number: Q.quoteNumber(new Date()),
      jalali: (() => { try { return Q.toJalali(new Date()).text; } catch (e) { return ''; } })(),
      shop: brand.shop, client: brand.client,
    },
  };
}

/* دکمهٔ «پیشنهاد فروش» — یک صفحه PDF با جدول و جمع کل */
function planExportQuote() {
  const { rows, tot, meta } = planQuoteRows();
  const Q = (typeof kcQuote !== 'undefined') ? kcQuote : null;
  if (Q) {
    const v = Q.validate(rows, tot);
    if (!v.ok) {
      toast('پیشنهاد صادر نشد: ' + v.problems[0]);
      return;
    }
  }
  const PW = 2480, PH = 3508;
  const cv = document.createElement('canvas');
  cv.width = PW; cv.height = PH;
  planDrawQuoteSheet(cv.getContext('2d'), PW, PH, rows, tot, meta, 1, 1);
  const b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
  const pdf = planPdfFromPages([{ jb: planB64ToBytes(b64), iw: PW, ih: PH }], 595.28, 841.89);
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const name = 'پیشنهاد-' + (meta.number || 'کاشی') + '.pdf';
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'پیشنهاد فروش کاشی' }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('پیشنهاد فروش آماده شد 🧾');
}

/* خروجی CSV پیشنهاد — همان ارجاعی که در PDF داده می‌شود.
 * اکسل جای بیشتری از کاغذ دارد، پس ستون‌هایی که در PDF جا نشدند
 * (قیمت متری، درصد پرت) هم این‌جا می‌آیند. */
function planExportQuoteCsv() {
  const C = (typeof kcCsv !== 'undefined') ? kcCsv : null;
  if (!C) { toast('ساخت اکسل در دسترس نیست'); return; }
  const { rows, tot, meta } = planQuoteRows();
  const Q = (typeof kcQuote !== 'undefined') ? kcQuote : null;
  if (Q) {
    const v = Q.validate(rows, tot);
    if (!v.ok) { toast('اکسل صادر نشد: ' + v.problems[0]); return; }
  }
  const text = C.build(C.quoteRows(rows, tot, meta));
  /* نوع MIME: text/csv با charset تا مرورگر انکودینگ را اشتباه نگیرد */
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const name = C.safeFileName('پیشنهاد-' + (meta.number || 'کاشی'), 'csv');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('فایل اکسل آماده شد — در اکسل باز کنید 📊');
}

function planExport() {
  const st = computeStats();
  if (!st) { toast('ابتدا کاشی و ابعاد فضا را انتخاب کنید'); return; }
  const ty = curType();
  const hasWallPage = !!(ty.wall && typeof wallSummary === 'function' && WALL_SLOTS.some(x => wallTile(x.id)));
  const cv3d = (typeof capture3DCanvas === 'function') ? capture3DCanvas() : null;
  const totalPages = 1 + (hasWallPage ? 1 : 0) + (cv3d ? 1 : 0);
  const PW = 2480, PH = 3508;
  const encodePage = drawFn => {
    const cv = document.createElement('canvas');
    cv.width = PW; cv.height = PH;
    drawFn(cv.getContext('2d'), PW, PH);
    const b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
    return { jb: planB64ToBytes(b64), iw: PW, ih: PH };
  };
  let p = 1;
  const pages = [encodePage((g, w, h) => planDrawSheet(g, w, h, p++, totalPages))];
  if (hasWallPage) pages.push(encodePage((g, w, h) => planDrawWallsSheet(g, w, h, p++, totalPages)));
  if (cv3d) pages.push(encodePage((g, w, h) => planDraw3DSheet(g, w, h, cv3d, p++, totalPages)));
  const pdf = planPdfFromPages(pages, 595.28, 841.89);
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const name = 'نقشه-اجرایی-' + st.W + 'x' + st.L + '.pdf';
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'نقشه اجرایی — هلدینگ سامان' }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(totalPages > 1 ? `نقشه اجرایی PDF (${fa(totalPages)} صفحه) ساخته شد 📐` : 'نقشه اجرایی PDF ساخته شد 📐');
}