"""Cuts the pictures of village, stalls, presents, mountains and trees out of their magenta background.

Usage: python3 tools/make-scenery.py
Needs: numpy scipy pillow opencv-python-headless
"""
import os
import subprocess
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd


def load(name):
    """Colour without magenta at the edges, and alpha. Purple inside an object stays purple."""
    a = np.asarray(Image.open(f'raw/{name}.jpg').convert('RGB')).astype(np.float32)
    key = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    alpha = 1 - np.clip((key - 75) / 110, 0, 1)
    edge = nd.distance_transform_edt(alpha > .5) < 5
    over = np.where(edge, np.clip(key - 4, 0, None), 0)
    a[..., 0] -= over
    a[..., 2] -= over
    core = nd.binary_erosion(alpha > .9, iterations=2)
    at = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    return np.where((alpha > .9)[..., None], a, a[at[0], at[1]]), alpha


def save(name, a, alpha, box, width, quality=84):
    """`box` in pixels of the picture when it is 2576 wide: x, y, width, height."""
    k = a.shape[1] / 2576
    x, y, w, h = (round(v * k) for v in box)
    out = a if alpha is None else np.dstack([a, alpha * 255])
    im = Image.fromarray(np.clip(out[y:y + h, x:x + w], 0, 255).astype('uint8'))
    im.resize((width, round(width * h / w)), Image.LANCZOS).save(f'assets/{name}.webp', quality=quality, method=6, exact=True)


def glow(a, alpha, boxes):
    """Keeps only what shines: warm and bright pixels inside the given windows."""
    k = a.shape[1] / 2576
    where = np.zeros(alpha.shape, np.float32)
    for x0, y0, x1, y1 in boxes:
        where[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)] = 1
    warm = np.clip((a[..., 0] - a[..., 2] - 45) / 50, 0, 1) * np.clip((a[..., 0] - 105) / 60, 0, 1)
    return a * (nd.gaussian_filter(warm, 1.5) * where * (alpha > .5))[..., None]


VILLAGE = (30, 195, 2520, 1075)
a, alpha = load('village')
save('village', a, alpha, VILLAGE, 2048)
windows = [(155, 1000, 215, 1130), (440, 1000, 500, 1130), (290, 1005, 365, 1045), (785, 1070, 860, 1160), (1065, 1070, 1140, 1160), (1440, 830, 1512, 912), (1580, 830, 1650, 912), (1720, 830, 1790, 912),
           (1440, 1065, 1510, 1155), (1717, 1065, 1790, 1155), (2125, 830, 2200, 925), (2300, 830, 2375, 925), (2095, 1055, 2268, 1192), (2318, 1060, 2388, 1172)]
save('village-glow', glow(a, alpha, windows), None, VILLAGE, 1024, 78)

STALLS = (40, 355, 2510, 745)
a, alpha = load('stalls')
save('stalls', a, alpha, STALLS, 2048)
inside = [(190, 600, 715, 872), (1025, 600, 1552, 872), (1862, 600, 2388, 872)]
lamps = [(55, 380, 860, 600), (895, 380, 1690, 600), (1735, 380, 2535, 600)]
bright = glow(a, alpha, lamps) * (a.mean(-1, keepdims=True) > 170)
k = a.shape[1] / 2576
for x0, y0, x1, y1 in inside:
    s = np.s_[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)]
    bright[s] = a[s] * .8
save('stalls-glow', bright, None, STALLS, 1024, 78)

a, alpha = load('gifts')
save('gifts', a, alpha, (150, 85, 2280, 1300), 1280)

# Mountains: the wood in front is hidden behind the hills of the valley anyway.
a, alpha = load('mountains')
sky = nd.binary_fill_holes(alpha > .5)
save('mountains', a, sky.astype(np.float32), (0, 95, 2576, 800), 2560, 82)

# Trees. The star on the tip of the big tree is a model of its own.
tree = np.asarray(Image.open('raw/christmas-tree.jpg').convert('RGB')).copy()
tree[:int(222 * tree.shape[1] / 1449)] = (255, 0, 255)
Image.fromarray(tree).save('raw/tree-without-star.png')
for src, name, height in (('raw/spruce.jpg', 'spruce', 1100), ('raw/tree-without-star.png', 'christmas-tree', 1500)):
    subprocess.run([sys.executable, 'tools/cut-plant.py', src, name, str(height), 'assets', 'cone'], check=True)
os.remove('raw/tree-without-star.png')
