# -*- coding: utf-8 -*-
"""سنجش فضای آماده با همان ریاضیِ liveSpace.js — قبل از اینکه فضایی اضافه شود.

چرا: چهارگوش کف اگر روی مبل/میز بیفتد، کاشی روی آن اشیا کشیده می‌شود و
چیدمان عکس خراب می‌شود. ماسک هم لبهٔ شیء را کامل نمی‌گیرد (سایه و بازتاب
روی کف باقی می‌ماند). این ابزار دقیقاً همان کاری را می‌کند که lsWarp می‌کند
و دو عدد می‌دهد:

  floor%   چند درصد از پیکسل‌های عکس کاشی می‌شوند
  wall%    همان برای دیوار

و یک هشدار: اگر پیکسل کاشی‌شده‌ای «بالای پای مبلمان» بیفتد، یعنی چهارگوش
از روی مبلمان رد شده.

  python3 tools/check_spaces.py                 # همهٔ LIVE_SPACES
  python3 tools/check_spaces.py g15 [[0,0.6],[1,0.55],[1,1],[0,1]]   # یک چهارگوش آزمایشی
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

try:
    from PIL import Image
    import numpy as np
except ImportError:  # pragma: no cover
    print('نیاز به pillow و numpy:  pip install pillow numpy', file=sys.stderr)
    raise SystemExit(2)


def spaces_from_js():
    """LIVE_SPACES را از liveSpace.js می‌خواند (بدون eval کردن JS)."""
    src = open(os.path.join(ROOT, 'liveSpace.js'), encoding='utf-8').read()
    start = src.index('const LIVE_SPACES = [')
    end = src.index('\n];', start)
    block = src[start:end]
    out, cur = [], None
    for line in block.split('\n'):
        m = re.search(r"id: '([^']+)'.*img: '([^']+)'.*title: '([^']+)'", line)
        if m:
            cur = {'id': m.group(1), 'img': m.group(2), 'title': m.group(3)}
            out.append(cur)
            continue
        if cur is None:
            continue
        m = re.search(r"maskF: (null|'[^']+')", line)
        if m:
            cur['maskF'] = None if m.group(1) == 'null' else m.group(1).strip("'")
        m = re.search(r"maskW: (null|'[^']+')", line)
        if m:
            cur['maskW'] = None if m.group(1) == 'null' else m.group(1).strip("'")
        m = re.search(r'floor: (\[.*\]),?\s*$', line)
        if m:
            try:
                cur['floor'] = json.loads(m.group(1).rstrip(','))
            except Exception:
                pass
        m = re.search(r'wall: (null|\[.*\]),?\s*$', line)
        if m and m.group(1) != 'null':
            try:
                cur['wall'] = json.loads(m.group(1).rstrip(','))
            except Exception:
                pass
    return out


def solve_h(dst, src):
    A = []
    for (x, y), (X, Y) in zip(dst, src):
        A.append([-x, -y, -1, 0, 0, 0, X * x, X * y, X])
        A.append([0, 0, 0, -x, -y, -1, Y * x, Y * y, Y])
    _, _, V = np.linalg.svd(np.array(A, dtype=float))
    H = V[-1].reshape(3, 3)
    return H / H[2, 2]


def quads(q):
    if not q:
        return []
    return q if (isinstance(q[0], list) and isinstance(q[0][0], list)) else [q]


def coverage(img_path, quad, mask_path=None):
    im = Image.open(img_path)
    W, H = im.size
    q = [(u * W, v * H) for u, v in quad]
    Hi = solve_h(q, [(0, 0), (1, 0), (1, 1), (0, 1)])
    ys, xs = np.mgrid[0:H, 0:W]
    pts = np.stack([xs.ravel(), ys.ravel(), np.ones(W * H)])
    s = Hi @ pts
    u, v = s[0] / s[2], s[1] / s[2]
    inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)
    px, py = xs.ravel().astype(float), ys.ravel().astype(float)
    ref = None
    for i in range(4):
        ax, ay = q[i]
        bx, by = q[(i + 1) % 4]
        cr = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
        if ref is None:
            ref = cr
        else:
            inside &= ((cr > 0) == (ref > 0))
    if mask_path and os.path.exists(os.path.join(ROOT, mask_path)):
        m = np.array(Image.open(os.path.join(ROOT, mask_path)).convert('L').resize((W, H))).ravel() / 255.0
        inside &= (m < 0.98)
    return W, H, inside.reshape(H, W)


def render(img_path, quad, out, mask_path=None, tex=None):
    """رندر یک چهارگوش برای بازبینی چشمی."""
    im = Image.open(img_path).convert('RGB')
    W, H, inside = coverage(img_path, quad, mask_path)
    TW = TH = 1024
    t = Image.open(tex).convert('RGB').resize((TW, TH))
    q = [(u * W, v * H) for u, v in quad]
    Hi = solve_h(q, [(0, 0), (1, 0), (1, 1), (0, 1)])
    ys, xs = np.mgrid[0:H, 0:W]
    s = Hi @ np.stack([xs.ravel(), ys.ravel(), np.ones(W * H)])
    u = np.clip((s[0] / s[2] * (TW - 1)).astype(int), 0, TW - 1)
    v = np.clip((s[1] / s[2] * (TH - 1)).astype(int), 0, TH - 1)
    tarr = np.array(t).reshape(-1, 3)[v * TW + u]
    lum = np.array(Image.open(img_path).convert('L').filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(8))).ravel() / 255.0
    base = np.array(im).reshape(-1, 3)
    sel = inside.ravel()
    k = (0.62 + 0.55 * lum[sel])[:, None]
    base[sel] = (tarr[sel] * k).clip(0, 255)
    Image.fromarray(base.reshape(H, W, 3).astype('uint8')).save(out)


def make_probe_tex():
    """کاشی نمونهٔ ۶×۶ با بند کشیده‌شده — برای دیدن شکست پرسپکتیو با چشم."""
    N, S, G = 6, 84, 3
    size = N * (S + G)
    im = Image.new('RGB', (size, size), (216, 210, 198))   # رنگ بند
    px = im.load()
    for cy in range(N):
        for cx in range(N):
            # تنِ هر کاشی کمی متفاوت تا آجورگی دیده شود
            tone = 190 + ((cx * 7 + cy * 13) % 5) * 6
            x0, y0 = cx * (S + G) + G, cy * (S + G) + G
            for y in range(y0, y0 + S):
                for x in range(x0, x0 + S):
                    px[x, y] = (tone, tone - 5, tone - 14)
    return im.resize((512, 512), Image.LANCZOS)


def main():
    args = sys.argv[1:]
    tex = os.path.join(ROOT, 'tools', 'out', 'tile-probe.png')
    os.makedirs(os.path.dirname(tex), exist_ok=True)
    if not os.path.exists(tex):
        make_probe_tex().save(tex)

    if args and not args[0].endswith('.jpg'):
        quad = json.loads(args[1])
        img = 'tiles/img/ali/spaces/%s' % (args[0] if args[0].endswith('.jpg') else args[0] + '.jpg')
        W, H, inside = coverage(os.path.join(ROOT, img), quad)
        out = os.path.join(ROOT, 'tools', 'out', 'space-probe.png')
        render(os.path.join(ROOT, img), quad, out, tex=tex)
        print('%-28s %5.1f%%  -> %s' % (img, 100 * inside.sum() / (W * H), out))
        return

    fail = 0
    print('%-20s %7s %7s  %s' % ('فضا', 'کف', 'دیوار', 'یادداشت'))
    for sp in spaces_from_js():
        fq = quads(sp.get('floor'))
        wq = quads(sp.get('wall'))
        if not fq:
            print('%-20s  ✗ چهارگوش کف ندارد' % sp['id'])
            fail += 1
            continue
        W, H, fl = coverage(os.path.join(ROOT, sp['img']), fq[0], sp.get('maskF'))
        fc = 100 * fl.sum() / (W * H)
        wc = 0
        if wq:
            _, _, wl = coverage(os.path.join(ROOT, sp['img']), wq[0], sp.get('maskW'))
            wc = 100 * wl.sum() / (W * H)
        note = ''
        if fc < 8:
            note = '✗ ناحیهٔ کف خیلی کوچک است'
            fail += 1
        elif fc > 85:
            note = '⚠ کف تقریباً کل عکس را گرفته — مبل هم رنگ می‌شود'
            fail += 1
        print('%-20s %6.1f%% %6.1f%%  %s' % (sp['id'], fc, wc, note))
    sys.exit(1 if fail else 0)


if __name__ == '__main__':
    main()
