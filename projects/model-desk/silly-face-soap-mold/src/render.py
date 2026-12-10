import os, sys, json; os.environ['PYOPENGL_PLATFORM'] = 'egl'
import numpy as np, trimesh, pyrender, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
sys.path.insert(0, os.path.dirname(__file__))
from _out import OUT, ensure_dirs
S = 900
R = None
def lookat(eye, t, up=(0, 0, 1)):
    eye = np.array(eye, float); t = np.array(t, float); f = t - eye; f /= np.linalg.norm(f)
    u = np.array(up, float)
    if abs(f @ u) > 0.99: u = np.array([0, 1.0, 0])
    r = np.cross(f, u); r /= np.linalg.norm(r); u2 = np.cross(r, f)
    P = np.eye(4); P[:3, 0] = r; P[:3, 1] = u2; P[:3, 2] = -f; P[:3, 3] = eye; return P
def render(meshes, target, direction, mag, size=(S, S), up=(0, 0, 1)):
    global R
    if R is None:
        R = pyrender.OffscreenRenderer(*size)
    R.viewport_width, R.viewport_height = size
    sc = pyrender.Scene(bg_color=(1, 1, 1, 1), ambient_light=(0.25, 0.25, 0.25))
    for m, col, smooth in meshes:
        smooth = False  # flat shading: honest facets; the 0.25 mm heightfield grid is fine enough to read smooth
        mat = pyrender.MetallicRoughnessMaterial(baseColorFactor=col, metallicFactor=0.0, roughnessFactor=0.75,
                                                 alphaMode='BLEND' if col[3] < 1 else 'OPAQUE', doubleSided=True)
        sc.add(pyrender.Mesh.from_trimesh(m, smooth=smooth, material=mat))
    d = np.array(direction, float); d /= np.linalg.norm(d); t = np.array(target, float)
    cam = pyrender.OrthographicCamera(xmag=mag * size[0] / size[1], ymag=mag, znear=1, zfar=3000)
    sc.add(cam, pose=lookat(t + d * 800, t, up))
    sc.add(pyrender.DirectionalLight(color=np.ones(3), intensity=2.2), pose=lookat(t + d * 800 + np.array([-300, 200, 500]), t))
    sc.add(pyrender.DirectionalLight(color=np.ones(3), intensity=0.6), pose=lookat(t + d * 800 + np.array([300, -200, -100]), t))
    img, dep = R.render(sc); img = img.copy(); img[dep == 0] = 255
    return img
def save(img, path, title):
    fig = plt.figure(figsize=(img.shape[1] / 100, img.shape[0] / 100 + 0.4))
    plt.imshow(img); plt.axis('off'); plt.title(title, fontsize=11); plt.tight_layout()
    fig.savefig(path, dpi=100); plt.close(fig); print('wrote', path)
def smooth_copy(t):
    t = t.copy(); return t
SOAP = (0.95, 0.72, 0.55, 1); GREY = (0.6, 0.65, 0.72, 1); SIL = (0.35, 0.75, 0.55, 1); BLUE = (0.45, 0.6, 0.85, 1)
if __name__ == '__main__':
    ensure_dirs()
    rep = json.load(open(f'{OUT}/report.json'))
    L, W, H = rep['L'], rep['W'], rep['H']; P = rep['params']
    m = trimesh.load(f'{OUT}/stl/master.stl', process=True)
    tag = sys.argv[1] if len(sys.argv) > 1 else ''
    save(render([(m, SOAP, True)], (0, 0, H / 2), (0.9, -1.3, 0.8), 105, (1400, 1000)),
         f'{OUT}/renders/01_master_iso{tag}.png', f'Master (soap shape) iso — {L:.1f} x {W:.1f} x {H:.1f} mm block, faces protrude to {m.extents[1]:.1f} mm')
    for side, d in (('plusY', (0, 1, 0.0001)), ('minusY', (0, -1, 0.0001))):
        save(render([(m, SOAP, True)], (0, 0, H / 2), d, 52, (1600, 820)),
             f'{OUT}/renders/02_master_side_{side}{tag}.png', f'Long side {side} straight on (cut-guide notches at top/bottom edge between faces)')
    # close-up 3 faces, oblique
    save(render([(m, SOAP, True)], (-L / 4, W / 2, H / 2), (-0.35, 1, 0.45), 50, (1400, 1000)),
         f'{OUT}/renders/03_closeup_3faces{tag}.png', 'Close-up, +Y wall, oblique light')
    # each face straight-ish
    fig, ax = plt.subplots(2, 4, figsize=(20, 16))
    for a, pl in zip(ax.ravel(), rep['placements']):
        s = 1 if pl['side'] == '+Y' else -1
        img = render([(m, SOAP, True)], (pl['x_center'], s * W / 2, H / 2), (0.25 * s, s, 0.3), 50, (650, 900))
        a.imshow(img); a.axis('off'); a.set_title(f"{pl['name']} ({pl['side']}, x={pl['x_center']})  relief {rep['face_relief'][pl['name']]} mm")
    plt.tight_layout(); fig.savefig(f'{OUT}/renders/04_all_faces{tag}.png', dpi=80); plt.close(fig); print('faces grid')
    # casting assembly cutaway at x through a face column
    base = trimesh.load(f'{OUT}/stl/mold_base.stl'); fr = trimesh.load(f'{OUT}/stl/mold_frame.stl')
    cm = trimesh.load(f'{OUT}/stl/assembly_master_in_casting_position.stl'); sil = trimesh.load(f'{OUT}/stl/silicone_estimate.stl')
    xc = rep['placements'][1]['x_center']
    def cut(t): return t.slice_plane([xc, 0, 0], [-1, 0, 0], cap=True)
    save(render([(cut(base), GREY, False), (cut(fr), BLUE, False), (cut(cm), SOAP, True), (cut(sil), SIL, True)],
                (xc - 60, 0, 60), (1.0, -0.75, 0.55), 125, (1500, 1100)),
         f'{OUT}/renders/05_mold_cutaway{tag}.png', 'Casting assembly, cut through the tongue-out / winking face column: base (grey), frame (blue), master upside-down (tan), silicone (green)')
    # exploded (no silicone)
    def mv(t, dz): t = t.copy(); t.apply_translation([0, 0, dz]); return t
    save(render([(base, GREY, False), (mv(cm, 40), SOAP, True), (mv(fr, 170), BLUE, False)], (0, 0, 160), (0.9, -1.2, 0.75), 200, (1200, 1500)),
         f'{OUT}/renders/07_mold_exploded{tag}.png', 'Exploded: base with pins + seal groove, master (soap-top down), one-piece frame with seal rib')
    jig = trimesh.load(f'{OUT}/stl/wire_jig.stl')
    soap = m.copy(); soap.apply_translation([0, 0, P['jig_floor_t']])
    fig, ax = plt.subplots(1, 2, figsize=(20, 8))
    ax[0].imshow(render([(jig, GREY, False)], (0, 0, 40), (1.0, -1.1, 0.9), 130, (1100, 900))); ax[0].set_title('jig alone: centre wire slots, floor groove, side lips')
    ax[1].imshow(render([(jig, GREY, False), (soap, SOAP, False)], (0, 0, 50), (1.0, -1.1, 0.9), 130, (1100, 900))); ax[1].set_title('with the block (master used as a stand-in for the soap)')
    for a_ in ax: a_.axis('off')
    plt.tight_layout(); fig.savefig(f'{OUT}/renders/08_wire_jig{tag}.png', dpi=80); plt.close(fig); print('wrote jig')
    save(render([(cut(base), GREY, False), (cut(fr), BLUE, False), (cut(cm), SOAP, True), (cut(sil), SIL, True)],
                (xc, 0, 60), (1, 0, 0.0001), 70, (1300, 1000)),
         f'{OUT}/renders/06_mold_section{tag}.png', f'Straight-on section at x={xc} mm: silicone thickness around faces')
    # Desk cover thumb: master iso
    import shutil
    shutil.copy2(f'{OUT}/renders/01_master_iso{tag}.png', f'{OUT}/renders/assembled.png')
