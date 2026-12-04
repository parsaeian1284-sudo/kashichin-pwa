/* Vercel Serverless Function — لایهٔ اختیاری آنلاین دستیار
 * اگر در Vercel متغیر محیطی AI_API_KEY یا OPENAI_API_KEY تنظیم شده باشد،
 * پاسخ طبیعی فارسی می‌سازد؛ در غیر این صورت بدون خطا به حالت آفلاین برمی‌گردد.
 */
module.exports = async function handler(req, res) {
  const apiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, configured: Boolean(apiKey) });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }
  if (!apiKey) {
    res.status(200).json({ ok: false, mode: 'offline' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const query = String(body.query || '').slice(0, 600);
    const ctx = body.context || {};
    const candidates = Array.isArray(body.candidates) ? body.candidates.slice(0, 10) : [];
    const baseUrl = String(process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = String(process.env.AI_MODEL || 'gpt-4o-mini');

    const sys = [
      'تو دستیار حرفه‌ای طراحی و چیدمان کاشی و سرامیک هستی و به فارسی روان، کوتاه و کاربردی جواب می‌دهی.',
      'فقط بر اساس داده‌های واقعی فضا و کاشی‌های کاندید پاسخ بده و پیشنهاد غیرواقعی نساز.',
      'در ۲ تا ۴ جملهٔ شفاف توضیح بده چرا این ترکیب نور، پرت، بندکشی و چیدمان برای این فضا مناسب است.'
    ].join('\n');

    const userMsg = JSON.stringify({ query, space: ctx, candidates });
    const r = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 320,
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: userMsg },
        ],
      }),
    });
    if (!r.ok) {
      res.status(200).json({ ok: false, mode: 'offline' });
      return;
    }
    const data = await r.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
      ? String(data.choices[0].message.content).trim()
      : '';
    if (!text) {
      res.status(200).json({ ok: false, mode: 'offline' });
      return;
    }
    res.status(200).json({ ok: true, mode: 'online', text });
  } catch (e) {
    res.status(200).json({ ok: false, mode: 'offline' });
  }
};
