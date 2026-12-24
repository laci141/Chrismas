"""Turns the daytime pictures of Touge Night into snowy ones.

Usage: python3 tools/make-snow.py <folder of touge-night> <folder of ashfall> [assets]
Needs: numpy scipy pillow

Plants get snow where their normal map points up, roofs and rock where the light falls from above.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import find_objects, gaussian_filter, label

SRC = Path(sys.argv[1]) / 'assets'
SKY = Path(sys.argv[1]) / 'raw/milkyway.jpg'
ASHFALL = Path(sys.argv[2]) / 'assets'
OUT = Path(sys.argv[3] if len(sys.argv) > 3 else 'assets')
SNOW = np.array([.90, .94, 1.0])


def load(name):
    return np.asarray(Image.open(SRC / name).convert('RGBA')).astype(np.float32) / 255


def save(name, a, quality=82, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8'))
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(OUT / name, quality=quality, method=6, exact=True)
    print(name, im.size, (OUT / name).stat().st_size // 1024, 'kB')


def step(lo, hi, v):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def cover(rgb, mask, shade):
    mask = mask[..., None]
    return rgb * (1 - mask) + SNOW * (.70 + .30 * shade[..., None]) * mask


def plant(name):
    a, n = load(f'{name}.webp'), load(f'{name}-normal.webp')
    h, w = a.shape[:2]
    if n.shape[:2] != (h, w):
        n = np.asarray(Image.fromarray((n * 255).astype('uint8')).resize((w, h))).astype(np.float32) / 255
    rgb, light = a[..., :3], a[..., :3].mean(-1)
    # Cold, slightly grey needles under the snow.
    rgb = (rgb * .72 + light[..., None] * .28) * np.array([.86, .97, 1.02])
    soft = gaussian_filter(light, 6)
    up = gaussian_filter(n[..., 1] * 2 - 1, 1.2)
    # Upper edge of every bough: opaque here, open a few pixels above.
    solid = gaussian_filter(a[..., 3], 2)
    rim = np.clip(solid - np.roll(solid, 9, 0), 0, 1)
    mask = step(-.02, .38, up * .8 + (light - soft) * 2.2 + rim * .9)
    mask[-256:, -256:] = step(.0, .34, .3 + (light - soft)[-256:, -256:] * 3)  # canopy seen from above
    trunk = np.zeros((h, w), np.float32)
    trunk[int(h * .86):, :-256] = 1
    mask *= 1 - gaussian_filter(trunk, 12) * .8
    save(f'{name}.webp', np.dstack([cover(rgb, mask * .93, np.clip(light * 1.6 + .25, 0, 1)), a[..., 3]]))
    Image.open(SRC / f'{name}-normal.webp').save(OUT / f'{name}-normal.webp', quality=78, method=6)


def rock(name, amount):
    a = load(f'{name}.webp')
    rgb, light = a[..., :3], a[..., :3].mean(-1)
    pad = lambda v, s: gaussian_filter(v, s, mode='wrap')
    top = pad(light, 2) - np.roll(pad(light, 2), -7, 0)
    mask = step(.02, .16, top + (pad(light, 3) - pad(light, 30)) * .5 + amount)
    grey = (rgb * .45 + light[..., None] * .55) * np.array([.92, .97, 1.06])
    save(f'{name}.webp', cover(grey, mask, np.clip(light + .35, 0, 1)), 78)


def panorama(name):
    a = load(f'{name}.webp')
    rgb, al = a[..., :3], a[..., 3]
    light = rgb.mean(-1)
    top = np.argmax(al > .5, 0)
    depth = np.clip((np.arange(a.shape[0])[:, None] - top[None]) / a.shape[0], 0, 1)
    relief = light - gaussian_filter(light, 12)
    mask = step(.1, .75, .85 - depth * .9 + relief * 5)
    base = (rgb * .3 + light[..., None] * .7) * np.array([.78, .90, 1.12])
    save(f'{name}.webp', np.dstack([cover(base, mask, np.clip(light * 1.3 + .1, 0, 1)), al]))


def timbered():
    """Snow on the roofs only. Corners are pixels of the texture, which starts at (30, 136) of the raw picture."""
    a = load('timbered.webp')
    rgb, light = a[..., :3], a[..., :3].mean(-1)
    roofs = [[(358, 330), (627, 330), (624, 160), (364, 160)], [(614, 438), (907, 438), (881, 246), (628, 246)],
             [(902, 322), (1206, 322), (1068, 182), (886, 182)], [(960, 200), (1100, 200), (1100, 300), (960, 300)]]
    im = Image.new('L', (a.shape[1], a.shape[0]), 0)
    d = ImageDraw.Draw(im)
    for r in roofs:
        d.polygon([(x - 30, y - 136) for x, y in r], fill=255)
    for x0, y0, x1, y1 in [(415, 257, 458, 302), (537, 257, 580, 302), (668, 354, 742, 404), (804, 354, 858, 404)]:
        d.rectangle([x0 - 30, y0 - 136, x1 - 30, y1 - 136], fill=0)  # dormer windows
    # Roof tiles are red; this keeps windows and beams at the edges free.
    red = step(.03, .10, rgb[..., 0] - rgb[..., 2])
    area = gaussian_filter(np.asarray(im).astype(np.float32) / 255, 1.2)
    uneven = gaussian_filter(np.random.default_rng(7).random(light.shape), 9)
    uneven = (uneven - uneven.mean()) / uneven.std()
    mask = area * np.clip(.80 + uneven * .14 + (light - gaussian_filter(light, 5)) * 2 + red * .1, 0, .96)
    save('timbered.webp', cover(rgb, mask, np.clip(light + .45, 0, 1)), 84)
    Image.open(SRC / 'timbered-glow.webp').save(OUT / 'timbered-glow.webp', quality=80, method=6)


for p in ('cedar', 'pine'):
    plant(p)
rock('cliff', .03)
panorama('range')
timbered()
# The sky in its full size, fading to black at the edges so that it melts into the dome.
sky = np.asarray(Image.open(SKY).convert('RGB')).astype(np.float32) / 255
h, w = sky.shape[:2]
y, x = np.mgrid[0:h, 0:w]
edge = np.minimum(step(0, .16, np.minimum(x, w - 1 - x) / w), step(0, .2, np.minimum(y, h - 1 - y) / h))
save('sky-milkyway.webp', sky * edge[..., None], 84)
# Wood for the market stalls, from Ashfall.
save('planks.webp', np.asarray(Image.open(ASHFALL / 'planks.webp').convert('RGB')).astype(np.float32) / 255, 80, (512, 512))
things = np.asarray(Image.open(ASHFALL / 'things.webp').convert('RGBA'))
marks, _ = label(things[..., 3] > 128)
barrel = [o for o in find_objects(marks) if 300 < o[1].start < 420 and o[0].stop - o[0].start > 200][0]
wood = things[barrel][..., :3]
inset = int(wood.shape[1] * .14)  # the round edges are too dark for a texture
save('barrel.webp', wood[:, inset:-inset].astype(np.float32) / 255, 82, (256, 256))
