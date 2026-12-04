# -*- coding: utf-8 -*-
"""Builds exclusion masks (white = do not paint) for the live-space previews.
Polygons are traced in normalized photo coords (0..1) and rasterized at the
photo's native size, then dilated so tile never bleeds onto furniture edges.
Run from the project root:  python3 tools/build_masks.py
"""
import json, os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------------------------------------------------------- definitions
# Each space: img, quads (floor/wall may be one quad or a list), and exclusion
# polygons per part. All coords normalized 0..1.
SPACES = json.load(open(os.path.join(ROOT, 'tools', 'masks.json'), encoding='utf-8'))


def raster(poly_list, w, h, dilate):
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    for poly in poly_list:
        pts = [(u * w, v * h) for (u, v) in poly]
        d.polygon(pts, fill=255)
    if dilate > 0:
        im = im.filter(ImageFilter.MaxFilter(dilate)).filter(ImageFilter.GaussianBlur(2))
    return im


def main():
    out_dir = os.path.join(ROOT, 'tiles', 'img', 'ali')
    report = []
    for sp in SPACES:
        img_path = os.path.join(ROOT, sp['img'])
        with Image.open(img_path) as im0:
            w, h = im0.size
        dil = 3 if max(w, h) >= 600 else 1
        for part, key in (('f', 'floorExcl'), ('w', 'wallExcl')):
            polys = sp.get(key) or []
            out = os.path.join(out_dir, '%s-%s.png' % (sp['id'], part))
            if polys:
                raster(polys, w, h, dil).save(out, optimize=True)
            elif os.path.exists(out):
                os.remove(out)
            report.append((sp['id'], part, len(polys), os.path.getsize(out) if polys else 0))
        # verification overlay
        ov = Image.open(img_path).convert('RGB')
        ov = ov.resize((600, int(600 * h / w)), Image.LANCZOS)
        d = ImageDraw.Draw(ov, 'RGBA')
        W, H = ov.size
        for part, col in (('f', (255, 30, 30, 110)), ('w', (30, 120, 255, 110))):
            for poly in (sp.get('floorExcl' if part == 'f' else 'wallExcl') or []):
                d.polygon([(u * W, v * H) for (u, v) in poly], fill=col, outline=col[:3] + (255,))
        for qk, qc in (('floor', (0, 255, 90, 255)), ('wall', (255, 220, 0, 255))):
            quads = sp.get(qk)
            if not quads:
                continue
            for q in (quads if isinstance(quads[0], list) and isinstance(quads[0][0], list) else [quads]):
                d.polygon([(u * W, v * H) for (u, v) in q], outline=qc, width=3)
        ov_dir = os.path.join(ROOT, 'tools', 'out')
        os.makedirs(ov_dir, exist_ok=True)
        ov.save(os.path.join(ov_dir, 'maskchk-%s.png' % sp['id']))
    for r in report:
        print('%-18s %s  polys=%-2d  %5d bytes' % r)


if __name__ == '__main__':
    main()