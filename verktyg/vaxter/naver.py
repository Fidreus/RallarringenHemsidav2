"""Målar kaklande björknäver (0,5 m runt stammen, 2 m högt). numpy + Pillow. Eget arbete."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); W, H = 512, 1024; g = np.random.default_rng(4)
def brus(fx, fy, okt=4):
    ut = np.zeros((H, W)); a = 1
    for _ in range(okt):
        n = g.random((fy, fx)); n = np.array(Image.fromarray(np.tile(n, (3, 3)).astype('f4')).resize((W * 3, H * 3), Image.BICUBIC))[H:2 * H, W:2 * W]; ut += a * n; a *= .5; fx *= 2; fy *= 2
    return (ut - ut.min()) / np.ptp(ut)
def rita(fn):
    b = Image.new('L', (W * 3, H * 3), 0); d = ImageDraw.Draw(b)
    for s in fn():
        for ox in (0, W, 2 * W):
            for oy in (0, H, 2 * H): d.polygon([(x + ox, y + oy) for x, y in s], fill=255)
    return np.asarray(b.filter(ImageFilter.GaussianBlur(.7)).crop((W, H, 2 * W, 2 * H))) / 255.
def lins(x, y, l, h, n=12):
    t = np.linspace(0, np.pi, n); k = g.normal(0, .25, n); return list(zip(x + l * (t / np.pi - .5), y - h * np.sin(t) * (1 + k))) + list(zip((x + l * (t / np.pi - .5))[::-1], (y + h * np.sin(t) * (1 + k))[::-1]))
porer = rita(lambda: [lins(g.uniform(0, W), g.uniform(0, H), g.exponential(26) + 8, g.uniform(.5, 1.5)) for _ in range(620)])
grova = rita(lambda: [lins(g.uniform(0, W), g.uniform(0, H), g.uniform(50, 170), g.uniform(1.5, 4)) for _ in range(34)])
def arr():
    for _ in range(11):
        x, y, b = g.uniform(0, W), g.uniform(0, H), g.uniform(18, 60); h = b * g.uniform(.25, .6)
        t = np.linspace(0, 2 * np.pi, 26); q = np.abs(np.cos(t)) ** 1.6 * np.sign(np.cos(t)); r = 1 + g.normal(0, .16, 26); yield list(zip(x + b * q * r, y + h * np.sin(t) ** 3 * r))
svart = rita(arr)
fin, stor, ran = brus(4, 90, 4), brus(3, 5, 4), brus(2, 40, 3)
c = np.array([226, 219, 205.]); c = c[None, None] * (.8 + .22 * fin[..., None]) * (.86 + .2 * stor[..., None])
rosa = np.clip((ran - .55) * 3, 0, 1)[..., None]; c = c * (1 - .35 * rosa) + np.array([196, 158, 130.]) * .35 * rosa
c = c * (1 - .62 * porer[..., None]) ; c = c * (1 - .75 * grova[..., None]) + np.array([40, 34, 30.]) * .75 * grova[..., None]; c = c * (1 - .93 * svart[..., None]) + np.array([26, 23, 21.]) * .93 * svart[..., None] * (.6 + .8 * fin[..., None])
Image.fromarray(np.clip(c, 0, 255).astype('u1')).save(f'{ROT}/public/tillgangar/vaxter/naver.webp', quality=82, method=6)
