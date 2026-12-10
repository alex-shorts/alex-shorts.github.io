import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.colors import LightSource
from faces import make_faces
from _out import OUT, ensure_dirs
ensure_dirs()
U, V = 22.17, (88.9 - 9) / 2
F = make_faces(U, V)
fig, ax = plt.subplots(2, 4, figsize=(12, 11))
ls = LightSource(azdeg=315, altdeg=40)
for a, (k, h) in zip(ax.ravel(), F.items()):
    a.imshow(ls.shade(h[::-1], cmap=plt.cm.copper, vert_exag=1.0, dx=0.25, dy=0.25, blend_mode='soft'), extent=[-U, U, -V, V])
    gy, gx = np.gradient(h, 0.25)
    a.set_title(f"{k}  max {h.max():.1f} mm  dh/dv {gy.max():.2f} {gy.min():.2f}"); a.axis('off')
plt.tight_layout(); plt.savefig(f'{OUT}/renders/00_faces_heightmap_hillshade.png', dpi=80)
print('wrote heightmap')
