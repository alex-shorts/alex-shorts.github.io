"""Measurements taken from the exported meshes (and the face heightfields for the air-trap check)."""
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, trimesh
from _out import OUT
rep = json.load(open(f'{OUT}/report.json')); P = rep['params']; L, W, H = rep['L'], rep['W'], rep['H']
m = trimesh.load(f'{OUT}/stl/master.stl')
V = m.vertices
res = {}
# --- relief + margins per face, from the master mesh
cuts = [-L / 2 + P['pitch'] * k for k in range(P['n_per_side'] + 1)]
faces = {}
for pl in rep['placements']:
    s = 1 if pl['side'] == '+Y' else -1
    xc = pl['x_center']
    sel = (np.abs(V[:, 0] - xc) < P['pitch'] / 2) & (s * V[:, 1] > W / 2 + 0.05)   # vertices standing proud of the wall
    pts = V[sel]
    relief = float((s * pts[:, 1]).max() - W / 2)
    x0, x1 = pts[:, 0].min(), pts[:, 0].max(); z0, z1 = pts[:, 2].min(), pts[:, 2].max()
    lo = max(c for c in cuts if c <= xc); hi = min(c for c in cuts if c >= xc)
    faces[pl['name']] = dict(side=pl['side'], x_center=xc, relief_mm=round(relief, 2),
                             feature_x=[round(x0, 2), round(x1, 2)], feature_z=[round(z0, 2), round(z1, 2)],
                             margin_to_cut_left=round(x0 - lo, 2), margin_to_cut_right=round(hi - x1, 2),
                             margin_bottom=round(z0, 2), margin_top=round(H - z1, 2))
res['faces'] = faces
res['relief_range_mm'] = [min(f['relief_mm'] for f in faces.values()), max(f['relief_mm'] for f in faces.values())]
res['min_margin_mm'] = min(min(f['margin_to_cut_left'], f['margin_to_cut_right'], f['margin_bottom'], f['margin_top']) for f in faces.values())
# --- print overhang check, master printed soap-bottom down (as modelled)
n = m.face_normals; a = m.area_faces; c = m.triangles_center
down = (n[:, 2] < -1e-6) & (c[:, 2] > 0.01)
ang = np.degrees(np.arcsin(np.clip(-n[:, 2], 0, 1)))   # 0 = vertical wall, 90 = flat ceiling
res['master_print_overhang'] = {f'area_mm2_over_{t}deg': round(float(a[down & (ang > t)].sum()), 1) for t in (45, 50, 55, 60)}
res['master_print_overhang']['max_deg_excluding_bed'] = round(float(ang[down].max()), 1)
# --- air-trap check in casting orientation (master upside down) on each face heightfield
from faces import make_faces
U = rep['face_zone']['U']; Vv = rep['face_zone']['V']; st = P['hf_step']
F = make_faces(U, Vv, st)
traps = {}; roof = {}
for k, h in F.items():
    hc = h[::-1, :]                         # casting: soap-up becomes down  (rows now ordered by casting height)
    nw = int(np.ceil(h.max() / st)) + 3
    w = (np.arange(nw) + 0.5) * st
    void = w[None, None, :] > hc[:, :, None]   # [z, u, w]
    # bubble rule (strict, no level sliding): each voxel of rise may shift sideways by <= n voxels,
    # i.e. a bubble escapes only along roofs steeper than atan(1/n) from horizontal.
    from scipy.ndimage import grey_dilation as _gd
    out = {}
    for nlat in (1, 2):
        esc = np.zeros_like(void); esc[-1] = void[-1]
        fp = np.ones((1, 2 * nlat + 1, 2 * nlat + 1), bool)
        for _ in range(20000):
            reach = _gd(esc.astype(np.uint8), footprint=fp).astype(bool)
            up = np.zeros_like(void); up[:-1] = reach[1:]
            e = void & (up | esc)
            if (e == esc).all(): break
            esc = e
        out[f'roof_lt_{np.degrees(np.arctan(1/nlat)):.1f}deg'] = round(float((void & ~esc).sum() * st ** 3), 1)
    traps[k] = out
    gy = np.gradient(h, st, axis=0)
    roof[k] = round(float(np.degrees(np.arctan(1 / max(-gy.min(), 1e-9)))), 1)  # flattest casting roof, deg from horizontal
res['casting_trapped_air_mm3'] = traps
res['casting_flattest_roof_deg_from_horizontal'] = roof
# --- silicone thickness from geometry
bd = rep['box']
cm = trimesh.load(f'{OUT}/stl/assembly_master_in_casting_position.stl')
cv = cm.vertices
res['silicone_thickness_mm'] = dict(
    sides_min=round(float(min(bd['Win'] / 2 - cv[:, 1].max(), bd['Win'] / 2 + cv[:, 1].min())), 2),
    sides_at_flat_wall=round(float(bd['Win'] / 2 - W / 2), 2),
    ends_min=round(float(min(bd['Lin'] / 2 - cv[:, 0].max(), bd['Lin'] / 2 + cv[:, 0].min())), 2),
    over_soap_bottom=round(float(bd['fill_z'] - cv[:, 2].max()), 2))
json.dump(res, open(f'{OUT}/verify.json', 'w'), indent=1)
print(json.dumps(res, indent=1))
