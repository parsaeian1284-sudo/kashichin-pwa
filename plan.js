/* ============================================================
   کاشی‌چین v2.10 — «نقشه اجرایی»
   الهام از Tilelook Planner Pro و EasyTile: برگهٔ A4 با پلان
   چیدمان، ابعاد، جدول متریال و برچسب برند — خروجی PDF (و JPG).
   همه روی دستگاه: بدون سرور، بدون کتابخانهٔ خارجی.
   ============================================================ */

function planB64ToBytes(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

/* PDF حداقلی تک‌صفحه‌ای با تصویر JPEG به‌عنوان کل برگه (A4) */
function planPdfFromJpeg(jb, iw, ih, pwPt, phPt) {
  const enc = new TextEncoder();
  const parts = [];
  let offset = 0;
  const offs = [];
  const push = s => { const u = typeof s === 'string' ? enc.encode(s) : s; parts.push(u); offset += u.length; };
  push('%PDF-1.4\n');
  offs[1] = offset; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offs[2] = offset; push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offs[3] = offset; push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pwPt + ' ' + phPt + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
  offs[4] = offset; push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + iw + ' /Height ' + ih + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jb.length + ' >>\nstream\n');
  push(jb); push('\nendstream\nendobj\n');
  const content = 'q ' + pwPt + ' 0 0 ' + phPt + ' 0 0 cm /Im0 Do Q';
  offs[5] = offset; push('5 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
  const xrefOff = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(xref);
  push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefOff + '\n%%EOF');
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  parts.forEach(p => { out.set(p, o); o += p.length; });
  return out;
}

/* --- برگهٔ نقشه روی canvas --- */
function planDrawSheet(g, PW, PH) {
  const st = computeStats();
  const ty = curType();
  const s = roomStudio();
  const t = st.tile;
  const M = 130;                       // حاشیهٔ برگه
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, PW, PH);
  g.direction = 'rtl';
  g.textBaseline = 'alphabetic';

  // کادر و سربرگ
  g.strokeStyle = '#211d18'; g.lineWidth = 6;
  g.strokeRect(M * 0.5, M * 0.5, PW - M, PH - M);
  g.lineWidth = 2;
  g.strokeRect(M * 0.5 + 14, M * 0.5 + 14, PW - M - 28, PH - M - 28);

  let y = M + 150;
  g.fillStyle = '#a34c20';
  g.font = 'bold 92px Vazir, Tahoma, sans-serif';
  g.textAlign = 'right';
  g.fillText('کاشی‌چین', PW - M, y);
  g.fillStyle = '#211d18';
  g.font = 'bold 58px Vazir, Tahoma, sans-serif';
  g.fillText('نقشه اجرایی کف', PW - M, y + 84);
  g.fillStyle = '#6b6355';
  g.font = '40px Vazir, Tahoma, sans-serif';
  let dateStr = '';
  try { dateStr = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch (e) {}
  g.textAlign = 'left';
  g.fillText(dateStr, M, y);
  g.fillText('انبار کاشی — امین و ستاره', M, y + 60);
  g.strokeStyle = '#ddd6c9'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(M, y + 110); g.lineTo(PW - M, y + 110); g.stroke();

  // ---- پلان ----
  const grout = (+$('#rmGrout').value || 0) / 10;
  const rot90 = st.rot90;
  const twr = rot90 ? t.h : t.w, thr = rot90 ? t.w : t.h;
  const pitchX = twr + grout, pitchY = thr + grout;
  const offFrac = rot90 ? 0 : ((parseFloat(st.offSel) || 0) / 100);
  const planTop = y + 190;
  const tableH = 760;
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
  const rows = Math.ceil(st.L / pitchY), cols = Math.ceil(st.W / pitchX) + 2;
  if (rows * cols < 60000) {
    for (let r = 0; r < rows; r++) {
      const ry = r * pitchY;
      const shift = (((r % 2) + 2) % 2 === 1) ? offFrac * pitchX : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * pitchX + shift;
        const ix0 = Math.max(x, 0), ix1 = Math.min(x + twr, st.W);
        const iy0 = Math.max(ry, 0), iy1 = Math.min(ry + thr, st.L);
        if (ix1 <= ix0 + 0.01 || iy1 <= iy0 + 0.01) continue;
        const dx = px + ix0 * scale, dy = py + iy0 * scale;
        const dw = (ix1 - ix0) * scale, dh = (iy1 - iy0) * scale;
        if (img && img.naturalWidth) {
          // نسبت برش: همان کاشی کامل، برش‌خورها از لبهٔ خودِ عکس
          const sw = img.naturalWidth * (ix1 - ix0) / twr;
          const sh = img.naturalHeight * (iy1 - iy0) / thr;
          const sox = img.naturalWidth * (x < 0 ? -x / twr : 0);
          const soy = img.naturalHeight * (ry < 0 ? -ry / thr : 0);
          try { g.drawImage(img, sox, soy, Math.min(sw, img.naturalWidth - sox), Math.min(sh, img.naturalHeight - soy), dx, dy, dw, dh); }
          catch (e) { g.fillStyle = t.base || '#cfc8ba'; g.fillRect(dx, dy, dw, dh); }
        } else { g.fillStyle = t.base || '#cfc8ba'; g.fillRect(dx, dy, dw, dh); }
        g.strokeStyle = 'rgba(33,29,24,.25)'; g.lineWidth = 1.5;
        g.strokeRect(dx, dy, dw, dh);
      }
    }
  }
  g.restore();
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
  g.fillText('کاشی ' + fa(t.w) + '×' + fa(t.h) + ' · ' + (OFFSET_LABEL[String(st.offSel)] || 'معمولی') + ' · بندکشی ' + fa(+$('#rmGrout').value || 0) + ' میلی‌متر', px + rw / 2, py - 34);

  // ---- جدول متریال ----
  const ty0 = py + rh + 200;
  const wt = (ty.wall) ? wallTile(s.wallFocus || 'back') : null;
  const rowsT = [];
  rowsT.push(['کاشی کف', (t.brand ? t.brand + ' · ' : '') + (t.name || 'بی‌نام') + ' — ' + fa(t.w) + '×' + fa(t.h)]);
  rowsT.push(['مساحت کف', fa(st.m2, 2) + ' متر مربع']);
  rowsT.push(['تعداد کاشی', fa(st.tiles) + ' عدد' + (st.cuts ? ' (با ' + fa(st.cuts) + ' برش‌خور)' : '')]);
  rowsT.push(['کارتن لازم', fa(st.boxes) + ' کارتن' + (t.perBox ? ' (هر کارتن ' + fa(t.perBox) + ' کاشی)' : '')]);
  rowsT.push(['پرت و شکست', fa(st.waste) + '٪']);
  if (wt) {
    const wallH = clamp(+$('#rmWallH').value || 240, 100, 400);
    const stw = statsFor(wt, st.W, wallH, offWall(), +$('#rmWaste').value || 0);
    if (stw) rowsT.push(['کاشی دیوار (هر دیوار)', (wt.brand ? wt.brand + ' · ' : '') + (wt.name || '') + ' — ' + fa(stw.tiles) + ' کاشی ≈ ' + fa(stw.boxes) + ' کارتن']);
  }
  const rowH = 92, tw2 = PW - M * 2;
  g.strokeStyle = '#ddd6c9'; g.lineWidth = 2;
  g.fillStyle = '#faf7f1';
  g.fillRect(M, ty0, tw2, rowH * rowsT.length);
  rowsT.forEach((row, i) => {
    const ry = ty0 + i * rowH;
    g.strokeRect(M, ry, tw2, rowH);
    g.beginPath(); g.moveTo(M + tw2 * 0.34, ry); g.lineTo(M + tw2 * 0.34, ry + rowH); g.stroke();
    g.fillStyle = '#6b6355';
    g.font = 'bold 44px Vazir, Tahoma, sans-serif';
    g.textAlign = 'right';
    g.fillText(row[0], M + tw2 - 30, ry + rowH * 0.66);
    g.fillStyle = '#211d18';
    g.font = '44px Vazir, Tahoma, sans-serif';
    g.textAlign = 'right';
    g.fillText(row[1], M + tw2 * 0.34 - 30, ry + rowH * 0.66);
  });

  // پانویس
  g.fillStyle = '#766d5f';
  g.font = '38px Vazir, Tahoma, sans-serif';
  g.textAlign = 'center';
  g.fillText('مقدارت تقریبی است — پیش از نصب، برداشت میدانی کنید · kashichin-pwa.vercel.app', PW / 2, PH - M * 0.5 - 60);
}

function planExport() {
  const st = computeStats();
  if (!st) { toast('ابتدا کاشی و ابعاد فضا را انتخاب کنید'); return; }
  const PW = 2480, PH = 3508;
  const cv = document.createElement('canvas');
  cv.width = PW; cv.height = PH;
  const g = cv.getContext('2d');
  planDrawSheet(g, PW, PH);
  const b64 = cv.toDataURL('image/jpeg', 0.92).split(',')[1];
  const jb = planB64ToBytes(b64);
  const pdf = planPdfFromJpeg(jb, PW, PH, 595.28, 841.89);
  const blob = new Blob([pdf], { type: 'application/pdf' });
  const name = 'نقشه-اجرایی-' + st.W + 'x' + st.L + '.pdf';
  const file = new File([blob], name, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'نقشه اجرایی — کاشی‌چین' }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('نقشه اجرایی PDF ساخته شد 📐');
}