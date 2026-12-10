"""Silly-face relief heightfields for the soap loaf master.
Each face is a heightfield h(u,v) >= 0 (mm of relief out of the side wall),
u = right as seen looking AT the wall from outside, v = up (soap orientation).
After design, every column is cone-dilated so |dh/dv| <= 1 (45 deg): this makes the
relief printable with no supports in EITHER orientation, and in the flipped casting
orientation no face area is flatter than 45 deg, so silicone does not trap air.
Being a heightfield, there are no undercuts along the wall normal -> silicone peels off.
"""
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, grey_dilation

def smax(a, b, k=1.2):
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.maximum(a, b) + h * h * k / 4

def smin(a, b, k=1.2):
    return -smax(-a, -b, k)

class Face:
    s_down = 1.43   # 55 deg from vertical: max print overhang under features
    s_up = 2.0      # 63 deg: roofs in casting position stay >= 27 deg from flat
    def __init__(self, U, V, step):
        self.step = step
        self.u = np.arange(-U, U + 1e-9, step)
        self.v = np.arange(-V, V + 1e-9, step)
        self.UU, self.VV = np.meshgrid(self.u, self.v)  # rows = v
        self.U, self.V = U, V
        # rev2: no face disc -- features sit straight on the flat bar side
        self.mound = np.zeros_like(self.UU)
        self.h = self.mound.copy()

    # --- primitive bumps (relative heights) ---
    def dome(self, u0, v0, a, b, h, p=2.0, q=0.75):
        # q=0.5 hemispherical (steep rim), q=1 parabolic blister (gentle rim)
        r = (np.abs((self.UU - u0) / a) ** p + np.abs((self.VV - v0) / b) ** p)
        return h * np.clip(1 - r, 0, None) ** q

    def _dist_poly(self, pts):
        pts = np.asarray(pts, float)
        dense = []
        for p, q in zip(pts[:-1], pts[1:]):
            n = max(2, int(np.linalg.norm(q - p) / (self.step * 0.3)))
            t = np.linspace(0, 1, n)[:, None]
            dense.append(p + (q - p) * t)
        dense = np.vstack(dense)
        d, _ = cKDTree(dense).query(np.c_[self.UU.ravel(), self.VV.ravel()])
        return d.reshape(self.UU.shape)

    def ridge(self, pts, r, h):
        d = self._dist_poly(pts)
        return h * np.sqrt(np.clip(1 - (d / r) ** 2, 0, None))

    def arc(self, u0, v0, R, a0, a1, n=40):
        t = np.radians(np.linspace(a0, a1, n))
        return np.c_[u0 + R * np.cos(t), v0 + R * np.sin(t)]

    def ring(self, u0, v0, R, r, h):
        return self.ridge(self.arc(u0, v0, R, 0, 360, 90), r, h)

    # --- combine ---
    def add(self, rel, base=None, k=1.0):
        base = self.mound if base is None else base
        # plain max (a smooth-max would add k/4 everywhere rel==0 and lift the whole plate);
        # the junction rounding comes from the gaussian blur in finish()
        self.h = np.maximum(self.h, base + rel)
        return base + rel

    def carve(self, rel_depth_mask, k=0.8):
        self.h = self.h - rel_depth_mask

    def finish(self, blur=0.7, vslope=1.0, edge_slope_u=2.0):
        h = np.clip(self.h, 0, None)
        # 1-D cone dilation per column (adds material only):
        #  below a feature (downward-facing when the master prints soap-bottom-down): dh/dv <= s_down
        #  above a feature (downward-facing in the flipped casting position):        -dh/dv <= s_up
        for i in range(h.shape[0] - 2, -1, -1):
            h[i] = np.maximum(h[i], h[i + 1] - self.step * self.s_down)
        for i in range(1, h.shape[0]):
            h[i] = np.maximum(h[i], h[i - 1] - self.step * self.s_up)
        h = gaussian_filter(h, blur / self.step, mode='nearest')
        # hard zero at the margin boundary, 45 deg in v, steeper allowed in u
        dvb = np.where(self.VV < 0, self.s_down, self.s_up) * (self.V - np.abs(self.VV))
        dub = (self.U - np.abs(self.UU)) * edge_slope_u
        h = np.minimum(h, np.minimum(dvb, dub))
        return np.clip(h, 0, None)


def make_faces(U, V, step=0.25):
    """rev2 full-bar faces. Zone ~44 x 80 mm (u +-22.2, v +-40). Heights are mm above the flat bar side."""
    F = {}
    E = 22.0   # eye line height (v)

    # 1 Puffed cheeks (holding breath)
    f = Face(U, V, step)
    for s_ in (-1, 1):
        f.add(f.dome(s_ * 11.0, -8.0, 10.8, 14.0, 11.0, q=0.8))                      # huge cheeks
        f.add(f.ridge([(s_ * 18.5, E + 6.0), (s_ * 5.0, E - 1.0), (s_ * 18.5, E - 7.0)], 2.4, 5.5))  # squeezed eyes > <
        f.add(f.ridge([(s_ * 18.0, 36.5), (s_ * 6.5, 34.5)], 2.0, 4.0))             # strained brows
    f.add(f.dome(0, 7.0, 5.0, 7.0, 7.5, q=1))                                       # nose
    f.add(f.ring(0, -29.0, 4.4, 2.7, 7.0))                                          # pursed lips
    f.add(f.dome(0, -29.0, 2.2, 2.2, 3.0, q=1))
    F['puffed_cheeks'] = f.finish()

    # 2 Tongue out
    f = Face(U, V, step)
    for s_ in (-1, 1):
        e = f.add(f.dome(s_ * 10.5, E, 8.8, 11.0, 8.0, q=1))
        f.add(f.dome(s_ * 10.5 + 2.6, E + 1.0, 3.8, 3.8, 3.0, q=1), base=e)          # pupils glancing right
        f.add(f.ridge(f.arc(s_ * 10.5, E + 3.0, 12.0, 60, 120), 2.0, 4.0))           # brows
    f.add(f.dome(0, 4.0, 4.6, 6.5, 6.5, q=1))                                       # nose
    f.add(f.ridge(f.arc(0, 0.0, 17.5, 200, 340), 2.6, 5.5))                         # big smile
    f.add(f.dome(4.0, -26.5, 8.5, 11.5, 11.0, q=1))                                 # tongue
    f.carve(2.2 * np.sqrt(np.clip(1 - ((f.UU - 4.0) / 1.3) ** 2, 0, None)) * np.clip(1 - np.abs(f.VV + 27.5) / 7.0, 0, 1))
    F['tongue_out'] = f.finish()

    # 3 Googly eyes
    f = Face(U, V, step)
    e1 = f.add(f.dome(-10.8, 17.0, 10.6, 14.5, 11.5, q=1))
    e2 = f.add(f.dome(10.8, 17.0, 10.6, 14.5, 11.5, q=1))
    f.add(f.dome(-15.0, 11.0, 4.6, 4.6, 3.2, q=1), base=e1)                         # pupil looking down-left
    f.add(f.dome(13.0, 23.5, 4.6, 4.6, 3.2, q=1), base=e2)                          # pupil looking up
    f.add(f.dome(0, -6.0, 4.2, 5.5, 6.0, q=1))                                      # little nose
    wav = np.c_[np.linspace(-16, 16, 80), -27.0 + 3.0 * np.sin(np.linspace(0, 3 * np.pi, 80))]
    f.add(f.ridge(wav, 2.6, 5.5))                                                   # wobbly mouth
    F['googly_eyes'] = f.finish()

    # 4 Buck-teeth grin
    f = Face(U, V, step)
    for s_ in (-1, 1):
        f.add(f.ridge(f.arc(s_ * 10.5, E + 1.0, 6.5, 15, 165), 2.4, 5.5))           # happy closed eyes ^^
        f.add(f.ridge([(s_ * 18.5, 34.0), (s_ * 5.0, 35.5)], 2.0, 4.0))            # brows
        f.add(f.dome(s_ * 16.0, 1.0, 5.0, 5.0, 4.5, q=1))                           # apple cheeks
    f.add(f.dome(0, 8.0, 5.0, 6.5, 7.0, q=1))                                       # nose
    f.add(f.ridge(f.arc(0, 8.0, 19.5, 207, 333), 2.8, 6.0))                         # wide grin
    for s_ in (-1, 1):
        f.add(f.dome(s_ * 4.7, -18.5, 4.2, 7.0, 8.5, p=4, q=0.6))                   # two chunky buck teeth
    F['buck_teeth'] = f.finish()

    # 5 Cross-eyed
    f = Face(U, V, step)
    for s_ in (-1, 1):
        e = f.add(f.dome(s_ * 10.5, 20.0, 9.0, 11.0, 8.5, q=1))
        f.add(f.dome(s_ * 5.6, 18.5, 3.8, 3.8, 3.0, q=1), base=e)                   # pupils jammed toward the nose
        f.add(f.ridge([(s_ * 19.5, 33.0), (s_ * 12.0, 36.0), (s_ * 4.0, 32.0)], 2.0, 4.0))
    f.add(f.dome(0, 2.0, 5.0, 7.0, 7.5, q=1))                                       # nose
    zig = np.c_[np.linspace(-16, 16, 80), -18.0 + 3.2 * np.sin(np.linspace(0, 4 * np.pi, 80))]
    f.add(f.ridge(zig, 2.5, 5.5))                                                   # wobbly zig-zag mouth
    f.add(f.dome(3.0, -30.0, 6.0, 7.0, 8.0, q=1))                                   # raspberry tongue
    F['cross_eyed'] = f.finish()

    # 6 Fish lips
    f = Face(U, V, step)
    for s_ in (-1, 1):
        e = f.add(f.dome(s_ * 10.5, E + 2.0, 6.0, 7.5, 6.0, q=1))
        f.add(f.dome(s_ * 10.0, E + 1.0, 2.8, 2.8, 2.4, q=1), base=e)
        f.add(f.ridge(f.arc(s_ * 10.5, E + 6.0, 10.0, 55, 125), 2.0, 4.0))          # sky-high brows
    f.add(f.dome(0, 4.0, 4.0, 5.5, 5.5, q=1))                                       # nose
    up = f.add(f.dome(0, -14.0, 13.5, 6.5, 11.0, q=0.6))                            # big pouty upper lip
    f.add(f.dome(-5.0, -11.5, 5.0, 3.6, 1.2, q=1), base=up)                         # cupid's bow
    f.add(f.dome(5.0, -11.5, 5.0, 3.6, 1.2, q=1), base=up)
    f.add(f.dome(0, -28.0, 12.5, 7.5, 11.5, q=0.6))                                 # big pouty lower lip
    f.carve(3.5 * np.clip(1 - (np.abs(f.UU) / 9.5) ** 2, 0, 1) * np.clip(1 - np.abs(f.VV + 20.9) / 1.6, 0, 1))  # mouth slit
    F['fish_lips'] = f.finish()

    # 7 Winking
    f = Face(U, V, step)
    e = f.add(f.dome(-10.5, E, 8.8, 11.0, 8.0, q=1))
    f.add(f.dome(-9.0, E, 3.8, 3.8, 3.0, q=1), base=e)
    f.add(f.ridge(f.arc(-10.5, E + 3.0, 12.5, 58, 122), 2.0, 4.0))                  # raised brow over open eye
    f.add(f.ridge(f.arc(10.5, E + 4.0, 7.0, 200, 340), 2.4, 5.5))                  # squeezed wink
    f.add(f.ridge([(4.0, 31.0), (19.0, 28.5)], 2.0, 4.0))                          # lowered brow
    f.add(f.dome(0, 4.0, 4.8, 6.5, 7.0, q=1))
    x = np.linspace(-15, 16, 70)
    f.add(f.ridge(np.c_[x, -24.0 + 0.03 * (x + 4) ** 2], 2.6, 5.5))                # lopsided smirk
    f.add(f.dome(14.5, -9.0, 6.5, 7.0, 7.0, q=1))                                   # bunched smirk cheek
    F['winking'] = f.finish()

    # 8 Surprised O
    f = Face(U, V, step)
    for s_ in (-1, 1):
        f.add(f.ring(s_ * 10.5, 20.0, 7.0, 2.4, 6.0))                               # wide-open eye rims
        f.add(f.dome(s_ * 10.5, 20.0, 3.4, 3.4, 6.0, q=1))                          # pupils
        f.add(f.ridge(f.arc(s_ * 10.5, 22.0, 13.0, 58, 122), 2.2, 4.5))             # brows shot up
    f.add(f.dome(0, 3.0, 4.2, 6.0, 6.0, q=1))
    f.add(f.ring(0, -20.0, 8.5, 3.6, 10.5))                                         # big O lips
    d = np.hypot(f.UU, f.VV + 20.0)
    f.carve(np.clip(6.0 - d, 0, None) * 0.6)                                        # open-mouth hollow
    F['surprised_o'] = f.finish()
    return F
