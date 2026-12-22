#!/usr/bin/env python3
"""Lägger en renderad bild bredvid referensfotot. Kräver Pillow.
python3 verktyg/jamfor.py render.png docs/referens/66-dronare.jpg ut.png [x0,y0,x1,y1 i andelar 0..1]"""
import sys
from PIL import Image
a, b = (Image.open(p).convert('RGB') for p in sys.argv[1:3])
if len(sys.argv) > 4:
    r = [float(v) for v in sys.argv[4].split(',')]
    a, b = (i.crop((int(r[0] * i.width), int(r[1] * i.height), int(r[2] * i.width), int(r[3] * i.height))) for i in (a, b))
w = 1000
a, b = (i.resize((w, round(w * i.height / i.width)), Image.LANCZOS) for i in (a, b))
h = min(a.height, b.height)
ut = Image.new('RGB', (w * 2, h * 2))
ut.paste(a, (0, 0)); ut.paste(b, (w, 0))
bl = Image.blend(a.crop((0, 0, w, h)), b.crop((0, 0, w, h)), 0.5)
ut.paste(bl.resize((w * h // h, h)), (0, h))
k = Image.new('RGB', (w, h))
for i in range(8):
    x0, x1 = i * w // 8, (i + 1) * w // 8
    k.paste((a if i % 2 else b).crop((x0, 0, x1, h)), (x0, 0))
ut.paste(k, (w, h)); ut.save(sys.argv[3]); print(sys.argv[3], ut.size, '(övre: render | foto, nedre: blandat | randigt)')
