"""Basalt columns for the cliffs and boulders, with snow on every ledge.

Usage: python3 tools/make-rock.py
Needs: numpy scipy pillow

The picture repeats without a seam, so every filter here wraps around too.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SNOW = np.array([.90, .94, 1.0])


def soft(v, size):
    return gaussian_filter(v, size, mode='wrap')


def step(lo, hi, v):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


a = np.asarray(Image.open('raw/basalt.jpg').convert('RGB')).astype(np.float32) / 255
light = a.mean(-1)
# At night the dark stone would be a black hole in the snow: lifted, a little colder, rust and lichen stay.
stone = np.clip(a, 0, 1) ** .78 * 1.28 * np.array([.94, .98, 1.08])
# The top of a block is brighter than the front below it. Broad, so that whole ledges are covered and not single grains.
ledge = soft(light, 5) - np.roll(soft(light, 5), -20, 0)
bright = soft(light, 5) - soft(light, 40)
mask = step(.045, .15, ledge + bright * .55)
# Thin dust caught on the rough fronts.
grain = soft(np.random.default_rng(5).random(light.shape), 2.5)
dust = step(.6, 2.2, (grain - grain.mean()) / grain.std() + bright * 5) * .28
mask = np.clip(np.maximum(mask * .95, dust), 0, 1)[..., None]
shade = np.clip(light * 1.3 + .45, 0, 1)[..., None]
out = stone * (1 - mask) + SNOW * (.72 + .28 * shade) * mask
im = Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype('uint8'))
im.save('assets/cliff.webp', quality=80, method=6)
print('cliff.webp', im.size, 'mean', out.mean((0, 1)).round(2), 'snow', mask.mean().round(2))
