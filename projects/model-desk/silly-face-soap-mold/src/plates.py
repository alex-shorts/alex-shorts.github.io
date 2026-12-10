import os, json, numpy as np, trimesh, shutil
os.environ['PYOPENGL_PLATFORM'] = 'egl'
import sys; sys.path.insert(0, os.path.dirname(__file__))
from render import render, save, SOAP, GREY, BLUE
from _out import OUT, ensure_dirs
import matplotlib.pyplot as plt
PL = 256.0
ensure_dirs()
parts = {
    'plate1_master': ('master', np.eye(4), SOAP, 'soap-bottom face down; 0.12-0.16 mm layers', 'plate 1 - master.3mf'),
    'plate2_mold_base': ('mold_base', np.eye(4), GREY, 'flat side down, spigot + pins up', 'plate 2 - mold base.3mf'),
    'plate3_mold_frame': ('mold_frame', trimesh.transformations.rotation_matrix(np.pi, [1, 0, 0]), BLUE, 'printed upside-down: rim on bed, seal rib up', 'plate 3 - mold frame.3mf'),
    'plate4_wire_jig': ('wire_jig', np.eye(4), GREY, 'floor down', 'plate 4 - wire jig.3mf'),
}
info = {}
fig, ax = plt.subplots(1, 4, figsize=(22, 6.2))
for a, (plate, (nm, M, col, note, desk_name)) in zip(ax, parts.items()):
    t = trimesh.load(f'{OUT}/stl/{nm}.stl'); t.apply_transform(M)
    b = t.bounds; t.apply_translation([PL / 2 - (b[0][0] + b[1][0]) / 2, PL / 2 - (b[0][1] + b[1][1]) / 2, -b[0][2]])
    b = t.bounds
    t.export(f'{OUT}/stl/print/{plate}.stl')
    trimesh.Scene({nm: t}).export(f'{OUT}/3mf/{plate}.3mf')
    shutil.copy2(f'{OUT}/3mf/{plate}.3mf', f'{OUT}/plates/{desk_name}')
    chk = trimesh.load(f'{OUT}/3mf/{plate}.3mf', force='mesh')
    info[plate] = dict(part=nm, footprint_mm=[round(b[1][0] - b[0][0], 2), round(b[1][1] - b[0][1], 2)], height_mm=round(b[1][2], 2),
                       zmin=round(b[0][2], 4), min_edge_clearance_mm=round(float(min(b[0][0], b[0][1], PL - b[1][0], PL - b[1][1])), 2),
                       edge_margins_mm=dict(
                           left=round(float(b[0][0]), 2),
                           front=round(float(b[0][1]), 2),
                           right=round(float(PL - b[1][0]), 2),
                           back=round(float(PL - b[1][1]), 2),
                       ),
                       watertight=bool(t.is_watertight), roundtrip_3mf_faces=len(chk.faces), note=note, desk_plate=desk_name)
    img = render([(t, col, nm == 'master')], (PL / 2, PL / 2, b[1][2] / 2), (0.0001, -0.0001, 1), PL / 2 * 1.04, (800, 800))
    a.imshow(img, extent=[-PL * 0.02, PL * 1.02, -PL * 0.02, PL * 1.02])
    a.add_patch(plt.Rectangle((0, 0), PL, PL, fill=False, ec='r', lw=1.5))
    a.set_xlim(-8, PL + 8); a.set_ylim(-8, PL + 8); a.set_aspect('equal')
    a.set_title(f"{plate}\n{info[plate]['footprint_mm'][0]} x {info[plate]['footprint_mm'][1]} x {info[plate]['height_mm']} mm, edge gap {info[plate]['min_edge_clearance_mm']} mm", fontsize=10)
plt.suptitle('X2D plate layouts (red = 256 x 256 mm bed), top view', fontsize=13); plt.tight_layout()
fig.savefig(f'{OUT}/renders/09_plate_layouts.png', dpi=80); plt.close(fig)
json.dump(info, open(f'{OUT}/plates.json', 'w'), indent=1); print(json.dumps(info, indent=1))
