"""Cuts plants off a magenta background and writes <name>.webp (colour + alpha) and <name>-normal.webp.
The right-hand square of each picture holds a round canopy, used when the plant is seen from above.
Usage: cut-plant.py <source> <name> <height px> <out dir> cone|dome [green|straw|amber|pink]"""
import sys, cv2, numpy as np
src, name, height, out, kind = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
im = cv2.imread(src, cv2.IMREAD_UNCHANGED).astype(np.float32)
if im.shape[2] == 4:
    alpha = im[..., 3] / 255; rgb = im[..., :3]
else:
    B, G, R = im[..., 0], im[..., 1], im[..., 2]
    key = np.minimum(R, B) - G
    alpha = 1 - np.clip((key - 28) / 150, 0, 1)
    rgb = im[..., :3].copy()
    a = np.maximum(alpha, .15)[..., None]
    rgb = (rgb - (1 - alpha)[..., None] * np.array([255, 0, 255])) / a      # undo the blend with magenta
    spill = np.clip(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1] * .92, 0, None)
    if 'pink' in sys.argv:      # petals are pink themselves: only the shine of the backdrop goes
        spill = np.clip(spill - rgb[..., 1] * .16, 0, None)
    rgb[..., 0] -= spill; rgb[..., 2] -= spill
    rgb = np.clip(rgb, 0, 255)
ys, xs = np.nonzero(alpha > .5)
y0, y1, x0, x1 = max(ys.min() - 3, 0), ys.max() + 1, max(xs.min() - 3, 0), min(xs.max() + 4, im.shape[1])
alpha, rgb = alpha[y0:y1, x0:x1], rgb[y0:y1, x0:x1]
w = int(round((x1 - x0) * height / (y1 - y0) / 4)) * 4
alpha = np.clip(cv2.resize(alpha, (w, height), interpolation=cv2.INTER_AREA), 0, 1); rgb = np.clip(cv2.resize(rgb, (w, height), interpolation=cv2.INTER_AREA), 0, 255)

def bleed(rgb, solid):
    _, idx = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    yy, xx = np.nonzero(solid); lut = np.zeros((idx.max() + 1, 2), np.int32); lut[idx[yy, xx]] = np.stack([yy, xx], 1)
    n = lut[idx]; full = rgb[n[..., 0], n[..., 1]]
    return np.where(solid[..., None], rgb, cv2.GaussianBlur(full, (0, 0), 3))
rgb = bleed(rgb, alpha > .55)
if 'green' in sys.argv:         # leaves picked up a pink cast from the magenta studio
    g = rgb[..., 1]; leafy = np.clip((yy_ := np.arange(height)[::-1, None] / height) * 6 - .5, 0, 1)
    rgb[..., 2] = np.where(leafy > 0, np.minimum(rgb[..., 2], g * (1.04 + .5 * (1 - leafy))), rgb[..., 2]); rgb[..., 0] = np.minimum(rgb[..., 0], g * .84)
if 'straw' in sys.argv:         # the same cast on pale plumes
    rgb[..., 2] = np.minimum(rgb[..., 2], rgb[..., 1] * 1.13); rgb[..., 0] = np.minimum(rgb[..., 0], rgb[..., 1] * .84)

if 'amber' in sys.argv:         # the same cast on yellow and orange leaves, bark left alone
    leafy = np.clip((np.arange(height)[::-1, None] / height - .3) * 8, 0, 1); g = rgb[..., 1]
    rgb[..., 2] = np.where(leafy > 0, np.minimum(rgb[..., 2], g * (1.3 + .5 * (1 - leafy))), rgb[..., 2]); rgb[..., 0] = np.where(leafy > 0, np.minimum(rgb[..., 0], g * (.72 + .4 * (1 - leafy))), rgb[..., 0])

# Normals: the plant as a rounded body, with leaf relief from brightness.
yy, xx = np.mgrid[0:height, 0:w].astype(np.float32)
solid = (alpha > .5).astype(np.float32)
rowsum = np.maximum(solid.sum(1), 1)
centre = cv2.GaussianBlur(((solid * xx).sum(1) / rowsum).reshape(-1, 1), (1, 0), 0, sigmaY=30)
half = cv2.GaussianBlur(np.array([np.ptp(np.nonzero(r)[0]) / 2 + 2 if r.any() else 2 for r in solid], np.float32).reshape(-1, 1), (1, 0), 0, sigmaY=25)
nx = np.clip((xx - centre) / np.maximum(half, 6), -1, 1) * .88
v = 1 - yy / height
ny = np.full_like(nx, .3) if kind == 'cone' else np.clip((v - .35) * 1.35, -.35, .85)
lum = cv2.GaussianBlur(rgb.mean(2).astype(np.float32), (0, 0), 1.6)
gx, gy = cv2.Sobel(lum, cv2.CV_32F, 1, 0, ksize=3) / 90, cv2.Sobel(lum, cv2.CV_32F, 0, 1, ksize=3) / 90
nx = nx - np.clip(gx, -.6, .6); ny = ny + np.clip(gy, -.6, .6)
nz = np.sqrt(np.clip(1 - np.minimum(nx ** 2 + ny ** 2, .94), .06, 1))
normal = np.stack([nx, ny, nz], 2); normal /= np.linalg.norm(normal, axis=2, keepdims=True)

# Canopy from above: densest square of foliage under a ragged round mask.
c = 256
dens = cv2.blur(solid, (w // 2, w // 2)); dens[: w // 4] = 0; dens[height - w // 4:] = 0
cy, cx = np.unravel_index(np.argmax(dens * (np.abs(xx - w / 2) < w * .12)), dens.shape); q = w // 4
patch = cv2.resize(rgb[max(cy - q, 0):cy + q, max(cx - q, 0):cx + q], (c // 2, c // 2), interpolation=cv2.INTER_AREA)
patch = np.vstack([np.hstack([patch, patch[:, ::-1]]), np.hstack([patch[::-1], patch[::-1, ::-1]])])
rng = np.random.default_rng(7)
ang = np.arctan2(*np.mgrid[-1:1:c * 1j, -1:1:c * 1j]); rad = np.hypot(*np.mgrid[-1:1:c * 1j, -1:1:c * 1j])
edge = .82 + .1 * np.sin(ang * 9 + 1) + .06 * np.sin(ang * 17 + 2) + cv2.GaussianBlur(rng.normal(0, 1, (c, c)).astype(np.float32), (0, 0), 3) * .5
ca = np.clip((edge - rad) * 12, 0, 1); shade = (1.12 - .5 * rad)[..., None]
patch = np.clip(patch * shade, 0, 255)
cn = np.stack([np.mgrid[-1:1:c * 1j, -1:1:c * 1j][1] * .6, -np.mgrid[-1:1:c * 1j, -1:1:c * 1j][0] * .6, np.ones((c, c)) * .8], 2); cn /= np.linalg.norm(cn, axis=2, keepdims=True)
H = height
color = np.zeros((H, w + c, 4), np.float32); nrm = np.full((H, w + c, 3), (.5, .65, .9), np.float32)
color[:, :w, :3] = rgb; color[:, :w, 3] = alpha * 255; color[:, w:, :3] = patch.mean((0, 1)); color[H - c:, w:, :3] = patch; color[H - c:, w:, 3] = ca * 255
nrm[:, :w] = normal * .5 + .5; nrm[H - c:, w:] = cn * .5 + .5
cv2.imwrite(f'{out}/{name}.webp', np.clip(color, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
cv2.imwrite(f'{out}/{name}-normal.webp', (nrm[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
print(name, w, H, 'canopy at', w)
