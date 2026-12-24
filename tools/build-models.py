"""Turns the four-view pictures of the reindeer, the sleigh and the driver into 3D models.

Usage: python3 tools/build-models.py [reindeer|sleigh|driver ...]
Needs: numpy scipy pillow scikit-image fast-simplification

Limbs and bodies are smooth tubes whose width and height are read from two views; the sleigh is a solid
cut out by its side outline and hollowed. Then the photographs are projected back onto the shapes.
The four views are packed close together, so the picture files stay small.

Model space: +Z forward, +X left, +Y up, metres. Numbers in tables are pixels of the picture when it is
1932 wide, the size it was measured in.
"""
import base64
import json
import sys
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.measure import marching_cubes

RAW, OUT = Path('raw'), Path('assets')
K = 2048 / 1932


class View:
    """Pixel = centre + axis * scale; `u` and `v` name the axes that run right and down, with their sign."""

    def __init__(self, cx, cy, u, v, su, sv, box):
        self.cx, self.cy, self.u, self.v, self.su, self.sv, self.box = cx, cy, u, v, su, sv, box

    def px(self, p):
        i, j = 'xyz'.index(self.u[1]), 'xyz'.index(self.v[1])
        return (self.cx + (1 if self.u[0] == '+' else -1) * p[..., i] * self.su,
                self.cy + (1 if self.v[0] == '+' else -1) * p[..., j] * self.sv)


class Sheet:
    def __init__(self, name, views):
        self.name, self.views = name, views
        a = np.asarray(Image.open(RAW / f'{name}.jpg').convert('RGB')).astype(np.float32)
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        self.solid = nd.binary_opening(np.clip((np.minimum(r, b) - g - 30) / 90, 0, 1) < .5, iterations=1)
        # Magenta light on the edges and behind glass is taken out.
        over = np.clip(np.minimum(r, b) - g - 6, 0, None)
        a[..., 0] -= over
        a[..., 2] -= over
        core = nd.binary_erosion(self.solid, iterations=3)
        near = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
        self.image = a[near[0], near[1]]
        self.mask = np.zeros_like(a)  # red: takes the colour of the player, green: shines
        self.places, x, y, wide = {}, 0, 0, 0
        # Side above top; front above rear beside them.
        pad = 6
        boxes = {k: [int(c * K) for c in v.box] for k, v in views.items()}
        size = {k: (b[2] - b[0] + pad, b[3] - b[1] + pad) for k, b in boxes.items()}
        first = max(size['side'][0], size['top'][0])
        self.places = {'side': (0, 0), 'top': (0, size['side'][1]), 'front': (first, 0), 'rear': (first, size['front'][1])}
        self.boxes = boxes
        self.size = (first + max(size['front'][0], size['rear'][0]), max(size['side'][1] + size['top'][1], size['front'][1] + size['rear'][1]))

    def uv(self, name, x, y):
        box, at = self.boxes[name], self.places[name]
        x = np.clip(np.asarray(x) * K, box[0] + 1, box[2] - 1) - box[0] + at[0]
        y = np.clip(np.asarray(y) * K, box[1] + 1, box[3] - 1) - box[1] + at[1]
        return np.stack([x / self.size[0], 1 - y / self.size[1]], -1)

    def save(self, width):
        def pack(a):
            out = np.zeros((self.size[1], self.size[0], 3), np.float32)
            for k, (x0, y0, x1, y1) in self.boxes.items():
                part = a[y0:y1, x0:x1]
                x, y = self.places[k]
                out[y:y + part.shape[0], x:x + part.shape[1]] = part
            return Image.fromarray(np.clip(out, 0, 255).astype('uint8'))
        height = round(self.size[1] * width / self.size[0])
        pack(self.image).resize((width, height), Image.LANCZOS).save(OUT / f'{self.name}.webp', quality=84, method=6)
        if self.mask.any():
            pack(self.mask).resize((width // 2, height // 2), Image.LANCZOS).save(OUT / f'{self.name}-mask.webp', quality=70, method=6)


def smax(a, b, k):
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.maximum(a, b) + h * h * k * .25


def table(rows):
    rows = np.array(sorted(rows), float)
    return lambda t, i: np.interp(t, rows[:, 0], rows[:, i])


def tube(p, axis, along, u, v, power=2.2, ends=None):
    """Solid along an axis. `u`, `v`: (axis, centre function, half width function) of the cross-section."""
    t = p[..., axis]
    ru, rv = np.maximum(u[2](t), .004), np.maximum(v[2](t), .004)
    q = (np.abs((p[..., u[0]] - u[1](t)) / ru) ** power + np.abs((p[..., v[0]] - v[1](t)) / rv) ** power) ** (1 / power)
    f = (1 - q) * np.minimum(ru, rv)
    lo, hi = along
    return np.minimum(f, np.minimum(t - lo, hi - t))


def carve(fn, lo, hi, step):
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    grid = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * step for i in range(3)], indexing='ij'), -1)
    f = np.pad(fn(grid), 1, constant_values=-step)
    v, t, _, _ = marching_cubes(f, 0)
    v = (v - 1) * step + lo
    a, b, c = (v[t[:, k]] for k in range(3))
    if np.einsum('ij,ij->i', a - v.mean(0), np.cross(b - v.mean(0), c - v.mean(0))).sum() < 0:
        t = t[:, ::-1]
    return v.astype(np.float32), t


def simplify(v, t, target):
    if len(t) > target:
        v, t = fast_simplification.simplify(v, t.astype(np.int32), target_count=target, agg=8)
    a, b, c = (v[t[:, k]] for k in range(3))
    return v, t[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-7]


def paint(sheet, v, t, choose, crease=45, extra=None):
    """Splits the mesh where two photographs meet. `choose(centres, normals)` names the view of every face."""
    a, b, c = (v[t[:, k]] for k in range(3))
    n = np.cross(b - a, c - a)
    area = np.linalg.norm(n, axis=1)
    unit = n / area[:, None]
    names = choose((a + b + c) / 3, unit)
    # Single faces that disagree with all their neighbours would show as specks.
    ring = [[] for _ in range(len(v))]
    for f, i in zip(np.repeat(np.arange(len(t)), 3), t.ravel()):
        ring[i].append(f)
    for _ in range(2):
        new = names.copy()
        for f in range(len(t)):
            around = [names[g] for i in t[f] for g in ring[i] if g != f]
            best = max(set(around), key=around.count)
            if around.count(best) > .72 * len(around):
                new[f] = best
        names = new
    limit = np.cos(np.radians(crease))
    pos, nor, uv, index, seen = [], [], [], [], {}
    for f in range(len(t)):
        view = sheet.views[names[f]]
        for i in t[f]:
            near = [g for g in ring[i] if unit[g] @ unit[f] > limit]
            m = (unit[near] * area[near][:, None]).sum(0)
            m /= np.linalg.norm(m) + 1e-9
            key = (int(i), names[f], *np.round(m * 10).astype(int))
            if key not in seen:
                seen[key] = len(pos)
                pos.append(v[i])
                nor.append(m)
                uv.append(sheet.uv(names[f], *view.px(v[i])))
            index.append(seen[key])
    return {'pos': np.array(pos), 'nor': np.array(nor), 'uv': np.array(uv), 'index': np.array(index), 'leg': np.tile(extra if extra is not None else [0, 0, 0, 0], (len(pos), 1)).astype(float)}


def by_facing(allowed, bias=None):
    bias = bias or {}
    def choose(centre, n):
        facing = {'side': np.abs(n[:, 0]) * 1.1 + .02, 'front': n[:, 2], 'rear': -n[:, 2], 'top': n[:, 1]}
        score = np.stack([facing[k] + bias.get(k, 0) for k in allowed])
        return np.array(allowed, object)[score.argmax(0)]
    return choose


def mirror(part):
    p = {k: v.copy() for k, v in part.items()}
    p['pos'][:, 0] *= -1
    p['nor'][:, 0] *= -1
    p['index'] = p['index'].reshape(-1, 3)[:, ::-1].ravel()
    return p


def join(parts):
    out, at = {k: [] for k in ('pos', 'nor', 'uv', 'leg', 'index')}, 0
    for p in parts:
        for k in ('pos', 'nor', 'uv', 'leg'):
            out[k].append(p[k])
        out['index'].append(p['index'] + at)
        at += len(p['pos'])
    return {k: np.concatenate(v) for k, v in out.items()}


def write(name, m):
    assert len(m['pos']) < 65536
    reach = float(np.abs(m['pos']).max()) * 1.0001
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    data = {'reach': round(reach, 5), 'pos': b64((m['pos'] / reach * 32767).astype('<i2')), 'nor': b64((m['nor'] * 127).astype('i1')),
            'uv': b64((np.clip(m['uv'], 0, 1) * 65535).astype('<u2')), 'index': b64(m['index'].astype('<u2'))}
    if m['leg'].any():
        data['leg'] = b64(m['leg'].astype('<f4'))
    (OUT / f'{name}.json').write_text(json.dumps(data))
    print(name, len(m['pos']), 'points', len(m['index']) // 3, 'faces', (OUT / f'{name}.json').stat().st_size // 1024, 'kB +', (OUT / f'{name}.webp').stat().st_size // 1024, 'kB')


def sweep(points, half, sides=8, square=False, up=None):
    """Tube through `points` (n, 3); `half` radius per point."""
    p = np.array(points, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    half = np.broadcast_to(np.array(half, float), (len(p),))
    d_ = np.gradient(p, d, axis=0)
    d_ /= np.linalg.norm(d_, axis=1)[:, None]
    ref = np.array(up if up is not None else [1., 0, 0])
    v, t = [], []
    for i in range(len(p)):
        s = np.cross(d_[i], ref)
        s /= np.linalg.norm(s) + 1e-9
        r = np.cross(s, d_[i])
        for k in range(sides):
            a = (k + .5) / sides * 2 * np.pi
            c, q = np.cos(a), np.sin(a)
            if square:
                m = max(abs(c), abs(q))
                c, q = c / m, q / m
            v.append(p[i] + (r * c + s * q) * half[i])
    for i in range(len(p) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            t += [[a, a + sides, b], [b, a + sides, b + sides]]
    for end, flip in ((0, 0), (len(p) - 1, 1)):
        v.append(p[end])
        c = len(v) - 1
        for k in range(sides):
            a, b = end * sides + k, end * sides + (k + 1) % sides
            t.append([c, b, a] if flip else [c, a, b])
    v, t = np.array(v), np.array(t)
    a, b, c = (v[t[:, k]] for k in range(3))
    mid = v.mean(0)
    # Outward faces: compare with the nearest point of the middle line.
    centre = (a + b + c) / 3
    line = p[np.argmin(np.linalg.norm(centre[:, None] - p[None], axis=2), axis=1)]
    if np.einsum('ij,ij->i', np.cross(b - a, c - a), centre - line).sum() < 0:
        t = t[:, ::-1]
    return v, t


def smooth_line(points, n):
    from scipy.interpolate import splev, splprep
    p = np.array(points, float)
    tck, _ = splprep(p.T, s=0, k=min(3, len(p) - 1))
    return np.array(splev(np.linspace(0, 1, n), tck)).T


# ---------------------------------------------------------------- reindeer

def reindeer():
    s = 370.
    views = {'side': View(1000, 772, '-z', '-y', s, s, (540, 30, 1355, 780)), 'top': View(1007, 966, '-z', '+x', 374, 374, (540, 800, 1365, 1130)),
             'front': View(482, 1893, '+x', '-y', 389, 389, (325, 1112, 640, 1900)), 'rear': View(1449, 1893, '-x', '-y', 386, 386, (1296, 1120, 1602, 1900))}
    sheet = Sheet('reindeer', views)
    Z = lambda px: (1000 - px) / s
    Y = lambda px: (772 - px) / s

    # Rows: picture column, upper and lower edge in the side view, half width in metres.
    body = table([(Z(x), (Y(a) + Y(b)) / 2, (Y(a) - Y(b)) / 2, w) for x, a, b, w in [
        (770, 330, 470, .13), (800, 300, 500, .20), (850, 291, 520, .245), (900, 285, 534, .262), (960, 297, 540, .272), (1020, 304, 543, .285), (1080, 302, 543, .292),
        (1140, 298, 530, .275), (1200, 295, 540, .270), (1250, 304, 552, .262), (1290, 325, 540, .215), (1315, 345, 500, .15), (1328, 365, 460, .08)]])
    head = table([(Z(x), (Y(a) + Y(b)) / 2, (Y(a) - Y(b)) / 2, w) for x, a, b, w in [
        (546, 358, 390, .030), (552, 347, 401, .055), (570, 340, 406, .068), (600, 318, 407, .072), (630, 292, 407, .092), (655, 276, 404, .118), (690, 270, 408, .128),
        (712, 278, 455, .132), (740, 283, 496, .145), (775, 288, 505, .168), (810, 292, 500, .195), (850, 296, 480, .20)]])
    tail = table([(Z(x), (Y(a) + Y(b)) / 2, (Y(a) - Y(b)) / 2, w) for x, a, b, w in [(1275, 330, 380, .07), (1310, 326, 390, .075), (1335, 340, 392, .05), (1349, 365, 390, .02)]])

    def part(rows, p, lo, hi, power):
        return tube(p, 2, (lo, hi), (1, lambda t: rows(t, 1), lambda t: rows(t, 2)), (0, lambda t: t * 0, lambda t: rows(t, 3)), power)

    def trunk(p):
        f = smax(part(body, p, Z(1330), Z(768), 2.3), part(head, p, Z(855), Z(545), 2.2), .07)
        return smax(f, part(tail, p, Z(1350), Z(1270), 2), .03)

    v, t = carve(trunk, (-.36, .5, -1.0), (.36, 1.5, 1.28), .0135)
    v, t = simplify(v, t, 2300)
    parts = [paint(sheet, v, t, by_facing(['side', 'top', 'front', 'rear'], {'top': -.12, 'front': -.05}))]

    # Legs: height, middle and half width in the side view, middle and half width across.
    fore = [(505, 905, 40, .120, .085), (545, 907, 33, .128, .070), (590, 908, 25, .130, .055), (630, 909, 21, .130, .047), (655, 909, 19, .130, .043), (700, 906, 16, .130, .036), (728, 906, 18, .130, .040), (748, 899, 27, .130, .052), (771, 891, 34, .130, .060)]
    hind = [(430, 1235, 74, .125, .115), (480, 1246, 66, .130, .108), (520, 1258, 52, .132, .088), (555, 1285, 38, .132, .062), (580, 1304, 29, .130, .050), (610, 1315, 21, .128, .042), (660, 1318, 17, .126, .036), (715, 1316, 18, .126, .038), (745, 1308, 27, .126, .050), (771, 1300, 34, .126, .058)]
    for rows, hip, knee, phase, kind, allowed in ((fore, 500, 645, .35, 1, ['side', 'front']), (hind, 440, 580, 0, 2, ['side', 'rear'])):
        limb = table([(Y(y), Z(x), r / s, cx, rx) for y, x, r, cx, rx in rows])
        lo, hi = Y(771), Y(rows[0][0])
        f = lambda p: tube(p, 1, (lo, hi), (2, lambda t: limb(t, 1), lambda t: limb(t, 2)), (0, lambda t: limb(t, 3), lambda t: limb(t, 4)), 2.2)
        zs = [Z(x) for _, x, *_ in rows]
        v, t = carve(f, (-.01, lo - .02, min(zs) - .24), (.28, hi + .02, max(zs) + .24), .0095)
        v, t = simplify(v, t, 420)
        for side in (1, -1):
            leg = paint(sheet, v, t, by_facing(allowed, {'side': .25}), 60)
            y = leg['pos'][:, 1]
            # Hip and knee turn softly: 0 above the joint, 1 below it.
            swing = np.clip((Y(hip) - y) / .16 + .35, 0, 1)
            fold = np.clip((Y(knee) - y) / .09 + .5, 0, 1)
            diagonal = (0 if (side > 0) == (kind == 1) else np.pi) + phase
            leg['leg'] = np.stack([swing * swing * (3 - 2 * swing), fold * fold * (3 - 2 * fold), np.full_like(y, diagonal), np.full_like(y, kind)], 1)
            parts.append(leg if side > 0 else mirror(leg))

    # Antlers follow the picture from the side; how far they stand out comes from the front.
    out = lambda y: np.interp(y, [Y(252), Y(225), Y(190), Y(150), Y(110), Y(70), Y(38)], [.07, .14, .24, .33, .37, .375, .35])
    def horn(points, r0, r1, wide=1.0, n=None):
        line = smooth_line([[0, Y(y), Z(x)] for x, y in points], n or 2 * len(points) - 1)
        line[:, 0] = out(line[:, 1]) * wide
        v, t = sweep(line, np.linspace(r0, r1, len(line)), 5)
        return paint(sheet, v, t, lambda c, m: np.full(len(c), 'side', object), 80)
    horns = [horn([(690, 258), (715, 236), (748, 205), (768, 172), (772, 135), (765, 95), (765, 42)], .024, .007, n=11),
             horn([(770, 140), (788, 118), (803, 72)], .013, .005), horn([(772, 146), (805, 128), (840, 98)], .014, .005),
             horn([(766, 100), (745, 80), (722, 55)], .012, .004), horn([(752, 200), (778, 210), (803, 196)], .012, .004),
             horn([(700, 252), (665, 240), (630, 222), (600, 208), (575, 202)], .019, .006, .62), horn([(640, 228), (635, 205), (628, 178)], .011, .004, .62),
             horn([(612, 213), (604, 200), (603, 182)], .010, .004, .62), horn([(690, 256), (650, 260), (610, 266), (575, 268)], .015, .005, .5), horn([(612, 266), (598, 278), (586, 288)], .010, .004, .5)]
    # Ears.
    a = np.linspace(0, 1, 7)
    ear = np.stack([.105 + a * .135, 1.375 + a * .035 - (a - .5) ** 2 * .05, np.full(7, Z(712)) - a * .015], 1)
    v, t = sweep(ear, [.022, .038, .044, .042, .034, .020, .004], 7, up=[0, 0, 1])
    v[:, 2] = Z(712) + (v[:, 2] - Z(712)) * .55
    horns.append(paint(sheet, v, t, by_facing(['front', 'rear']), 80))
    parts += horns + [mirror(h) for h in horns]
    m = join(parts)
    # The nose of the first animal shines: marked with kind 3.
    nose = np.linalg.norm((m['pos'] - [0, Y(366), Z(552)]) * [1, 1.1, .8], axis=1) < .05
    m['leg'][nose, 3] = 3
    sheet.save(1100)
    write('reindeer', m)


# ---------------------------------------------------------------- driver

def driver():
    s = 540.
    views = {'side': View(600, 672, '-z', '-y', s, s, (218, 44, 750, 924)), 'top': View(1450, 647, '-x', '-z', 547, 612, (1206, 214, 1692, 790)),
             'front': View(483, 1638, '+x', '-y', 541, 541, (242, 1010, 724, 1892)), 'rear': View(1450, 1636, '-x', '-y', 540, 540, (1212, 1010, 1686, 1882))}
    sheet = Sheet('driver', views)
    # Wool is a neutral grey, fur is lighter and warmer. Blurred, so that single threads do not count.
    soft = nd.gaussian_filter(sheet.image, (4, 4, 0))
    lum, warm = soft.mean(-1), soft[..., 0] - soft[..., 2]
    cloth = np.clip(((203 - lum) / 45 + (10 - warm) / 5) * 1.6 + .5, 0, 1) * np.clip((lum - 60) / 22, 0, 1) * np.clip((26 - warm) / 6, 0, 1)
    # Hair and beard are grey in places too, but they keep their colour.
    for x0, y0, x1, y1 in [(500, 135, 662, 300), (410, 1095, 560, 1262), (1372, 1150, 1520, 1170)]:
        cloth[int(y0 * K):int(y1 * K), int(x0 * K):int(x1 * K)] = 0
    sheet.mask[..., 0] = nd.gaussian_filter(nd.median_filter(cloth, 7), 1.2) * 255
    Z = lambda px: (600 - px) / s
    Y = lambda px: (672 - px) / s

    torso = table([(Y(y), (Z(a) + Z(b)) / 2, (Z(a) - Z(b)) / 2, w) for y, a, b, w in [
        (198, 610, 690, .09), (215, 575, 704, .17), (240, 548, 706, .215), (290, 512, 712, .25), (350, 492, 717, .262), (420, 474, 719, .255), (490, 468, 712, .245), (520, 466, 712, .25), (560, 440, 714, .28), (610, 452, 719, .325), (645, 500, 720, .335), (672, 545, 712, .30)]])
    skull = table([(Y(y), (Z(a) + Z(b)) / 2, (Z(a) - Z(b)) / 2, w) for y, a, b, w in [
        (52, 612, 640, .02), (62, 585, 662, .055), (85, 556, 680, .092), (100, 530, 688, .125), (125, 520, 692, .140), (150, 522, 690, .135), (170, 528, 672, .112), (200, 520, 662, .115), (230, 512, 645, .118), (262, 510, 610, .085), (284, 520, 570, .035)]])
    def core(p):
        ring = lambda f, lo, hi: tube(p, 1, (Y(hi), Y(lo)), (2, lambda t: f(t, 1), lambda t: f(t, 2)), (0, lambda t: t * 0, lambda t: f(t, 3)), 2.35)
        return smax(ring(torso, 196, 674), ring(skull, 50, 286), .012)
    v, t = carve(core, (-.37, -.03, -.27), (.37, 1.18, .34), .0125)
    v, t = simplify(v, t, 1700)
    parts = [paint(sheet, v, t, by_facing(['side', 'front', 'rear', 'top'], {'top': -.15, 'front': .05, 'rear': .05}))]

    arm = table([(Z(x), Y(y), r / s, cx, rx) for x, y, r, cx, rx in [
        (665, 318, 50, .17, .075), (640, 325, 62, .20, .095), (560, 355, 64, .30, .098), (480, 376, 52, .345, .090), (396, 373, 51, .338, .084), (386, 370, 61, .335, .096), (350, 370, 63, .335, .098), (316, 370, 61, .332, .094), (306, 354, 40, .305, .064), (270, 353, 41, .296, .066), (240, 352, 37, .292, .062), (226, 352, 16, .29, .03)]])
    thigh = table([(Z(x), Y(y), r / s, cx, rx) for x, y, r, cx, rx in [
        (620, 612, 56, .13, .11), (500, 604, 64, .165, .115), (420, 610, 65, .19, .112), (360, 624, 62, .205, .108), (328, 636, 48, .21, .095), (314, 645, 24, .21, .06)]])
    shin = table([(Y(y), Z(x), r / s, cx, rx) for y, x, r, cx, rx in [
        (600, 375, 40, .208, .07), (640, 374, 60, .208, .104), (698, 373, 57, .210, .103), (706, 375, 65, .211, .110), (760, 374, 64, .211, .110), (770, 372, 46, .211, .078), (840, 372, 45, .212, .074), (866, 352, 66, .212, .076), (885, 328, 90, .212, .082), (914, 326, 93, .212, .084)]])
    along_z = lambda rows, a, b: lambda p: tube(p, 2, (Z(a), Z(b)), (1, lambda t: rows(t, 1), lambda t: rows(t, 2)), (0, lambda t: rows(t, 3), lambda t: rows(t, 4)), 2.2)
    along_y = lambda rows, a, b: lambda p: tube(p, 1, (Y(b), Y(a)), (2, lambda t: rows(t, 1), lambda t: rows(t, 2)), (0, lambda t: rows(t, 3), lambda t: rows(t, 4)), 2.3)
    limbs = []
    for fn, lo, hi, views_, n in ((along_z(arm, 667, 225), (.05, .4, -.14), (.46, .82, .72), ['side', 'front', 'top'], 460),
                                  (along_z(thigh, 622, 313), (.0, -.12, -.06), (.34, .28, .56), ['side', 'front', 'top'], 200), (along_y(shin, 600, 914), (.08, -.47, .2), (.34, .16, .68), ['side', 'front', 'rear'], 380)):
        v, t = carve(fn, lo, hi, .0105)
        v, t = simplify(v, t, n)
        limbs.append(paint(sheet, v, t, by_facing(views_, {'side': .1}), 60))
    parts += limbs + [mirror(q) for q in limbs]
    # Tip of the cap with its pompom, hanging over the left shoulder.
    line = smooth_line([[.03, Y(82), Z(640)], [.085, Y(84), Z(672)], [.135, Y(120), Z(695)], [.17, Y(165), Z(706)], [.187, Y(195), Z(714)]], 10)
    v, t = sweep(line, np.linspace(.062, .018, 10), 8)
    parts.append(paint(sheet, v, t, lambda c, m: np.full(len(c), 'side', object), 80))
    a = np.linspace(0, np.pi, 7)
    v, t = sweep(np.stack([np.full(7, .19), Y(207) - np.cos(a) * -.047, np.full(7, Z(717))], 1) + 0., np.maximum(np.sin(a) * .047, .002), 9)
    parts.append(paint(sheet, v, t, lambda c, m: np.full(len(c), 'side', object), 80))
    sheet.save(1150)
    write('driver', join(parts))


# ---------------------------------------------------------------- sleigh

def sleigh():
    s = 351.
    views = {'side': View(1000, 640, '-z', '-y', s, s, (344, 60, 1590, 648)), 'top': View(1000, 975, '-z', '+x', 347, 347, (350, 678, 1582, 1272)),
             'front': View(553, 1893, '+x', '-y', 331, 358, (240, 1300, 868, 1900)), 'rear': View(1380, 1893, '-x', '-y', 386, 364, (1090, 1290, 1670, 1900))}
    sheet = Sheet('sleigh', views)
    Z = lambda px: (1000 - np.asarray(px, float)) / s
    Y = lambda px: (640 - np.asarray(px, float)) / s
    yy, xx = np.mgrid[0:2048, 0:2048] / K
    im = sheet.image
    red = np.clip((im[..., 0] - np.maximum(im[..., 1], im[..., 2]) - 22) / 26, 0, 1) * np.clip((38 - (im[..., 1] - im[..., 2])) / 16, 0, 1)
    red[(np.hypot(xx - 1380, yy - 1505) < 142)] = 0  # berries of the wreath
    red[(xx > 1455) & (xx < 1530) & (yy > 160) & (yy < 385)] = 0
    # Glass of the lanterns: warm light.
    glass = np.zeros((2048, 2048), np.float32)
    for poly in ([(578, 212), (636, 212), (627, 272), (586, 272)], [(253, 1455), (317, 1455), (306, 1516), (263, 1516)], [(792, 1455), (856, 1455), (846, 1516), (802, 1516)]):
        d = Image.new('L', (2048, 2048))
        ImageDraw.Draw(d).polygon([(x * K, y * K) for x, y in poly], fill=255)
        glass = np.maximum(glass, np.asarray(d) / 255.)
    metal = (im[..., 0] - im[..., 2] > 34)
    glass = nd.gaussian_filter(glass * ~metal, 1.5)
    light = np.array([255, 205, 120], np.float32) * np.clip(im.mean(-1, keepdims=True) / 175, .6, 1)
    sheet.image = im * (1 - glass[..., None]) + light * glass[..., None]
    sheet.mask[..., 0] = nd.gaussian_filter(red, 1) * 255
    sheet.mask[..., 1] = glass * 255

    step = .006
    def outline(points, n=240, smooth=True):
        """Signed distance to a closed outline in (z, y), positive inside."""
        p = np.array([(Z(x), Y(y)) for x, y in points])
        w, h = int(3.2 / step), int(2.2 / step)
        at = lambda q: ((q[:, 0] + 1.6) / step, (q[:, 1] + .2) / step)
        d = Image.new('1', (w, h))
        ImageDraw.Draw(d).polygon(list(zip(*at(p))), fill=1)
        m = np.asarray(d)
        f = nd.gaussian_filter((nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)).astype(np.float32), 1.6) * step
        return lambda q: nd.map_coordinates(f, [((q[..., 1] + .2) / step).ravel(), ((q[..., 2] + 1.6) / step).ravel()], order=1, mode='nearest').reshape(q.shape[:-1])

    rim = [(556, 178), (566, 156), (600, 143), (650, 145), (680, 162), (694, 195), (690, 235), (672, 262), (664, 300), (676, 340), (706, 372), (770, 402), (880, 409), (985, 398), (1050, 362), (1090, 305), (1098, 282), (1072, 272), (1064, 248), (1080, 230), (1120, 222), (1240, 217), (1340, 203), (1400, 175), (1440, 130), (1470, 105), (1498, 100), (1513, 122), (1502, 142), (1484, 150)]
    keel = [(1474, 220), (1455, 330), (1430, 410), (1390, 462), (1330, 490), (690, 492), (630, 478), (592, 445), (574, 400), (572, 350), (586, 305), (612, 262), (628, 225), (622, 205), (590, 205), (566, 197)]
    hull = outline(rim + keel)
    # The room inside: above the floor boards, the bench and in front of the back cushion.
    room = outline([(700, -20), (706, 215), (690, 262), (682, 300), (692, 345), (716, 400), (748, 446), (1022, 446), (1030, 318), (1048, 300), (1278, 306), (1296, 270), (1312, 190), (1345, 110), (1390, 80), (1400, -20)])
    back = outline([(1262, 330), (1290, 300), (1306, 200), (1338, 115), (1378, 84), (1430, 66), (1470, 92), (1482, 150), (1468, 260), (1448, 360), (1400, 420), (1300, 420)])
    wide = lambda p: np.interp(p[..., 2], Z([1500, 1060, 1000, 670, 555]), [.683, .683, .655, .605, .600]) * (.885 + .115 * np.clip((p[..., 1] - .42) / .9, 0, 1.1))
    crown = lambda p: Y(66) - .16 * np.clip(np.abs(p[..., 0]) / .66, 0, 1) ** 2.2 - p[..., 1]
    def shell(p):
        w = wide(p) - np.abs(p[..., 0])
        f = np.minimum(np.minimum(hull(p), w), -np.minimum(room(p), w - .05))
        return np.maximum(f, np.minimum(np.minimum(back(p), w - .04), crown(p)))
    v, t = carve(shell, (-.76, .36, -1.52), (.76, 1.7, 1.32), .0135)
    v, t = simplify(v, t, 3600)

    def choose(c, n):
        names = by_facing(['side', 'front', 'rear', 'top'], {'side': .06, 'top': -.1})(c, n)
        inside = (room(c) > -.035) & (wide(c) - np.abs(c[:, 0]) > .022)
        names[inside] = 'top'
        names[(n[:, 1] < -.8)] = 'rear'
        return names
    parts = [paint(sheet, v, t, choose, 40)]

    only = lambda name: lambda c, n: np.full(len(c), name, object)
    X = .615
    line = lambda pts, n: np.insert(smooth_line([(Y(y), Z(x)) for x, y in pts], n), 0, X, axis=1)
    twin = []
    v, t = sweep(line([(1574, 594), (1535, 612), (1480, 624), (1400, 627), (1000, 627), (640, 627), (560, 622), (480, 600), (418, 556), (378, 495), (366, 430), (382, 378), (420, 351), (458, 350), (484, 370), (480, 396), (460, 400)], 46), .036, 4, True)
    twin.append(paint(sheet, v, t, only('side'), 50))
    for (x0, y0), (x1, y1) in (((702, 486), (688, 618)), ((1004, 486), (1007, 618)), ((1302, 486), (1328, 618))):
        v, t = sweep(np.array([[.50, Y(y0), Z(x0)], [.57, Y((y0 + y1) / 2), Z((x0 + x1) / 2)], [X, Y(y1), Z(x1)]]), .034, 4, True)
        twin.append(paint(sheet, v, t, only('side'), 50))
    for pts in ([(678, 552), (650, 590), (590, 608)], [(706, 560), (716, 596), (742, 610)], [(1312, 560), (1300, 594), (1272, 608)], [(1336, 556), (1362, 592), (1430, 608)]):
        v, t = sweep(line(pts, 6), .010, 4)
        twin.append(paint(sheet, v, t, only('side'), 80))
    # Lantern: six sides, each with the middle of the photographed lantern.
    rows = [(140, 5), (158, 7), (176, 18), (198, 38), (206, 37), (274, 27), (284, 19), (304, 3)]
    pos, uv, idx = [], [], []
    for k in range(6):
        for (y0, r0), (y1, r1) in zip(rows, rows[1:]):
            at = len(pos)
            for y, r, e in ((y0, r0, 0), (y0, r0, 1), (y1, r1, 1), (y1, r1, 0)):
                a = (k + e) / 6 * 2 * np.pi
                pos.append([.775 + np.sin(a) * r / s, Y(y), Z(607) + np.cos(a) * r / s])
                uv.append(sheet.uv('side', 607 + (e - .5) * r * 1.5, y))
            idx += [at, at + 3, at + 1, at + 1, at + 3, at + 2]
    pos, idx = np.array(pos), np.array(idx)
    tri = pos[idx.reshape(-1, 3)]
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if np.einsum('ij,ij->i', n, tri.mean(1) - [.775, 0, Z(607)] * np.array([1, 0, 1]) - np.array([0, 1, 0]) * tri.mean(1)).sum() < 0:
        idx = idx.reshape(-1, 3)[:, ::-1].ravel()
        n = -n
    nor = np.zeros_like(pos)
    for f, q in enumerate(idx.reshape(-1, 3)):
        nor[q] += n[f]
    nor /= np.linalg.norm(nor, axis=1)[:, None] + 1e-9
    twin.append({'pos': pos, 'nor': nor, 'uv': np.array(uv), 'index': idx, 'leg': np.zeros((len(pos), 4))})
    v, t = sweep(np.array([[.58, Y(168), Z(612)], [.70, Y(160), Z(609)], [.775, Y(150), Z(607)]]), .011, 5, up=[0, 0, 1])
    twin.append(paint(sheet, v, t, only('side'), 80))
    parts += twin + [mirror(q) for q in twin]
    v, t = sweep(np.array([[-X, Y(442), Z(388)], [0, Y(442), Z(388)], [X, Y(442), Z(388)]]), .013, 6, up=[0, 1, 0])
    parts.append(paint(sheet, v, t, only('side'), 80))
    # Wreath: a flat ring on the back, with the photograph from behind.
    a = np.linspace(0, 2 * np.pi, 25)
    lean = lambda y: np.interp(y, [Y(420), Y(150)], [Z(1428), Z(1484)])
    ring = np.stack([np.sin(a) * .275, (1893 - 1505) / 364 + np.cos(a) * .29, a * 0], 1)
    ring[:, 2] = lean(ring[:, 1]) - .035
    v, t = sweep(ring, .075, 7, up=[0, 0, 1])
    parts.append(paint(sheet, v, t, only('rear'), 80))
    sheet.save(1700)
    write('sleigh', join(parts))


for name in sys.argv[1:] or ('reindeer', 'driver', 'sleigh'):
    {'reindeer': reindeer, 'driver': driver, 'sleigh': sleigh}[name]()
