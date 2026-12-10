"""Silly-face soap loaf: printable MASTER + one-piece-footprint mold box + wire-cut jig.
Engine: build123d (block, box, jig) + manifold3d (face heightfield union, notches, booleans).
All sizes mm. Soap orientation: X = loaf length, Y = width (faces on +/-Y walls), Z up, soap bottom at Z=0.
"""
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, trimesh, manifold3d as m3
from build123d import Box, Cylinder, Align, Axis, chamfer, fillet, export_stl, Pos, Rot, Plane, Location
from faces import make_faces
from _out import OUT, ensure_dirs

IN = 25.4
PARAMS = dict(
    n_per_side=4,            # faces per long wall (bars = 2*n)
    pitch=2.1 * IN,          # bar width along the loaf = face pitch (53.34)
    width=64.0,              # rev2: loaf width 64 (2.52 in) -> each bar 32 mm (1.26 in) deep
    height=3.5 * IN,         # rev2: loaf height 88.9 (the bar's tall face side)
    margin=4.5,              # face keep-out from cut lines / top / bottom
    hf_step=0.25,            # heightfield resolution
    bottom_chamfer=0.8,      # 45 deg on bed-facing soap-bottom edges
    notch_r=4.0,             # cut-guide pyramid notch: depth & half-width
    pin_d=8.0, pin_h=6.0, pin_clear=0.3, hole_depth=8.0, pin_x=70.0,
    screw_pilot_d=3.2, screw_pilot_depth=14.0,   # M4 x 25 screw from under the base into the master (stops it floating)
    screw_clear_d=4.5, csk_d=9.0,
    # mold box
    sil_side=11.0,           # silicone beyond face tips / end walls
    sil_top=11.0,            # silicone over the soap bottom (mold floor)
    box_wall=5.0, base_t=4.0, spigot_h=5.0, spigot_clear=0.3,
    freeboard=5.0,
    rib_t=5.0, rib_d=6.0, rib_x=(-90.0, -30.0, 30.0, 90.0), rim_h=6.0,   # stiffeners on the tall long walls
    seal_rib_w=1.4, seal_rib_h=1.2, seal_groove_w=2.0, seal_groove_d=1.6,
    fill_groove=0.6,
    # jig
    jig_floor_t=4.0, jig_end_t=8.0, jig_end_clear=0.5, jig_width=64.0 + 2 * 0.5 + 2 * 3.0, jig_lip_h=4.0, jig_lip_t=3.0,   # low side lips steady the tall halves (faces start 4.75 mm up)
    jig_post_h=94.0, jig_slot_w=1.6, jig_groove_d=2.0,
    plate=256.0,
)
P = PARAMS
L = P['n_per_side'] * P['pitch']; W = P['width']; H = P['height']
FACE_ORDER_PLUS_Y = ['puffed_cheeks', 'tongue_out', 'googly_eyes', 'buck_teeth']
FACE_ORDER_MINUS_Y = ['cross_eyed', 'fish_lips', 'winking', 'surprised_o']

def tm_to_m(t):
    return m3.Manifold(m3.Mesh(vert_properties=np.asarray(t.vertices, np.float32),
                               tri_verts=np.asarray(t.faces, np.uint32)))

def m_to_tm(m):
    me = m.to_mesh()
    return trimesh.Trimesh(np.asarray(me.vert_properties)[:, :3], np.asarray(me.tri_verts), process=True)

def b3d_to_m(part, name):
    p = f'/tmp/_soap_{name}.stl'
    export_stl(part, p, tolerance=0.01, angular_tolerance=0.1)
    t = trimesh.load(p, force='mesh', process=True)
    t.merge_vertices()
    return tm_to_m(t)

def heightfield_solid(h, u, v, back=-1.5, sink=0.02):
    """closed triangle solid in local (u, v, w) frame: top = relief, bottom = flat at w=back."""
    nv, nu = h.shape
    UU, VV = np.meshgrid(u, v)
    top = np.c_[UU.ravel(), VV.ravel(), (h - sink).ravel()]
    bot = np.c_[UU.ravel(), VV.ravel(), np.full(h.size, back)]
    verts = np.vstack([top, bot]); N = h.size
    idx = np.arange(N).reshape(nv, nu)
    a = idx[:-1, :-1].ravel(); b = idx[:-1, 1:].ravel(); c = idx[1:, 1:].ravel(); d = idx[1:, :-1].ravel()
    tris = [np.c_[a, b, c], np.c_[a, c, d], np.c_[a + N, c + N, b + N], np.c_[a + N, d + N, c + N]]
    ring = np.r_[idx[0, :], idx[1:, -1], idx[-1, -2::-1], idx[-2:0:-1, 0]]  # CCW boundary
    r2 = np.roll(ring, -1)
    tris += [np.c_[ring, ring + N, r2], np.c_[r2, ring + N, r2 + N]]
    t = trimesh.Trimesh(verts, np.vstack(tris), process=False)
    if t.volume < 0: t.invert()
    return t

def octa(c, r):
    pts = [np.add(c, d) for d in [(r,0,0),(-r,0,0),(0,r,0),(0,-r,0),(0,0,r),(0,0,-r)]]
    return m3.Manifold.hull_points(np.array(pts, float))

def build_master(F, U, V):
    blk = Box(L, W, H, align=(Align.CENTER, Align.CENTER, Align.MIN))
    blk = chamfer(blk.edges().group_by(Axis.Z)[0], P['bottom_chamfer'])
    for x in (-P['pin_x'], P['pin_x']):           # locating sockets in the soap-TOP face (sits on box base, never sees silicone)
        blk -= Pos(x, 0, H - P['hole_depth']) * Cylinder((P['pin_d'] + 2 * P['pin_clear']) / 2, P['hole_depth'] + 1,
                                                         align=(Align.CENTER, Align.CENTER, Align.MIN))
        blk -= Pos(x, 0, H - P['hole_depth'] - P['screw_pilot_depth']) * Cylinder(P['screw_pilot_d'] / 2, P['screw_pilot_depth'] + 0.5,
                                                         align=(Align.CENTER, Align.CENTER, Align.MIN))
    master = b3d_to_m(blk, 'block')
    face_solids = []; placements = []
    for side, names in ((+1, FACE_ORDER_PLUS_Y), (-1, FACE_ORDER_MINUS_Y)):
        for i, nm in enumerate(names):
            xc = -L / 2 + P['pitch'] * (i + 0.5)
            if side < 0: xc = -xc   # keep reading order left->right when looking at each wall
            h = F[nm]; f = make_faces.U_V
            t = heightfield_solid(h, f[0], f[1])
            # local (u,v,w) -> world.  +Y wall: u->-X, w->+Y.  -Y wall: u->+X, w->-Y.  v->Z
            M = np.eye(4)
            if side > 0: M[:3, :3] = [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]
            else:        M[:3, :3] = [[1, 0, 0], [0, 0, -1], [0, 1, 0]]
            M[:3, 3] = [xc, side * W / 2, H / 2]
            t.apply_transform(M)
            face_solids.append(tm_to_m(t)); placements.append(dict(name=nm, side='+Y' if side > 0 else '-Y', x_center=round(xc, 2)))
    master = m3.Manifold.batch_boolean([master] + face_solids, m3.OpType.Add)
    r = P['notch_r']; cuts = []
    for k in range(1, P['n_per_side']):
        x = -L / 2 + P['pitch'] * k
        for y in (W / 2, -W / 2):
            for z in (0.0, H): cuts.append(octa((x, y, z), r))
    for x in (L / 2, -L / 2):
        for z in (0.0, H): cuts.append(octa((x, 0, z), r))
    master = m3.Manifold.batch_boolean([master] + cuts, m3.OpType.Subtract)
    master = master.simplify(0.02)   # collapse the boolean slivers where the relief fades into the wall (<=20 micron change)
    return master, placements

def build_box(relief):
    Lin = L + 2 * P['sil_side']; Win = W + 2 * relief + 2 * P['sil_side']
    Lo = Lin + 2 * P['box_wall']; Wo = Win + 2 * P['box_wall']
    z0 = P['base_t'] + P['spigot_h']                       # casting floor
    fill_z = z0 + H + P['sil_top']
    frame_h = P['spigot_h'] + H + P['sil_top'] + P['freeboard']
    # base plate + spigot + pins + seal groove
    base = Box(Lo, Wo, P['base_t'], align=(Align.CENTER, Align.CENTER, Align.MIN))
    base = chamfer(base.edges().group_by(Axis.Z)[0], 0.6)
    sp = Pos(0, 0, P['base_t']) * Box(Lin - 2 * P['spigot_clear'], Win - 2 * P['spigot_clear'], P['spigot_h'],
                                     align=(Align.CENTER, Align.CENTER, Align.MIN))
    sp = chamfer(sp.edges().group_by(Axis.Z)[-1], 0.6)
    base = base + sp
    gw = P['seal_groove_w']; cm = Lin + P['box_wall']; cw = Win + P['box_wall']   # groove centreline
    ring = Box(cm + gw, cw + gw, P['seal_groove_d'] + 1) - Box(cm - gw, cw - gw, P['seal_groove_d'] + 2)
    base -= Pos(0, 0, P['base_t'] - P['seal_groove_d'] + (P['seal_groove_d'] + 1) / 2) * ring
    for x in (-P['pin_x'], P['pin_x']):
        pin = Pos(x, 0, z0) * Cylinder(P['pin_d'] / 2, P['pin_h'], align=(Align.CENTER, Align.CENTER, Align.MIN))
        pin = chamfer(pin.edges().group_by(Axis.Z)[-1], 0.8)
        base += pin
    from build123d import Cone
    for x in (-P['pin_x'], P['pin_x']):   # screw clearance through base + pin, 90-deg countersink on the underside
        base -= Pos(x, 0, -1) * Cylinder(P['screw_clear_d'] / 2, z0 + P['pin_h'] + 2, align=(Align.CENTER, Align.CENTER, Align.MIN))
        base -= Pos(x, 0, -0.01) * Cone(P['csk_d'] / 2, P['screw_clear_d'] / 2 - 0.2, (P['csk_d'] - P['screw_clear_d']) / 2 + 0.2,
                                         align=(Align.CENTER, Align.CENTER, Align.MIN))
    # frame (one-piece ring) with seal rib on its bottom and a fill-line groove inside
    fr = Pos(0, 0, P['base_t']) * Box(Lo, Wo, frame_h, align=(Align.CENTER, Align.CENTER, Align.MIN))
    fr = fillet(fr.edges().filter_by(Axis.Z), 3.0)
    for sy in (-1, 1):   # outside stiffeners on the long walls: vertical ribs + a rim band at the open top
        for x in P['rib_x']:
            fr += Pos(x, sy * (Wo / 2 + P['rib_d'] / 2 - 0.5), P['base_t']) * Box(P['rib_t'], P['rib_d'] + 1, frame_h,
                                                                                 align=(Align.CENTER, Align.CENTER, Align.MIN))
        fr += Pos(0, sy * (Wo / 2 + P['rib_d'] / 2 - 0.5), P['base_t'] + frame_h - P['rim_h']) * Box(Lo - 6, P['rib_d'] + 1, P['rim_h'],
                                                                                 align=(Align.CENTER, Align.CENTER, Align.MIN))
    fr -= Pos(0, 0, P['base_t'] - 1) * Box(Lin, Win, frame_h + 2, align=(Align.CENTER, Align.CENTER, Align.MIN))
    rw = P['seal_rib_w']
    rib = Box(cm + rw, cw + rw, P['seal_rib_h']) - Box(cm - rw, cw - rw, P['seal_rib_h'] + 1)
    fr += Pos(0, 0, P['base_t'] - P['seal_rib_h'] / 2) * rib
    g = P['fill_groove']
    fl = Pos(0, 0, fill_z) * (Box(Lin + 2 * g, Win + 2 * g, 2 * g) - Box(Lin, Win, 4 * g))
    fr -= fl  # rectangular groove 0.6 x 1.2 at the fill line (marks where to stop pouring)
    dims = dict(Lin=Lin, Win=Win, Lo=Lo, Wo=Wo, Wo_with_ribs=Wo + 2 * P['rib_d'], z0=z0, fill_z=fill_z, frame_h=frame_h,
                assembled_h=P['base_t'] + frame_h)
    return b3d_to_m(base, 'base'), b3d_to_m(fr, 'frame'), dims

def build_jig():
    inner = L + 2 * P['jig_end_clear']; Lj = inner + 2 * P['jig_end_t']; Wj = P['jig_width']
    fl = Box(Lj, Wj, P['jig_floor_t'], align=(Align.CENTER, Align.CENTER, Align.MIN))
    fl = chamfer(fl.edges().group_by(Axis.Z)[0], 0.6)
    for s in (-1, 1):
        post = Pos(s * (inner / 2 + P['jig_end_t'] / 2), 0, 0) * Box(P['jig_end_t'], Wj, P['jig_floor_t'] + P['jig_post_h'],
                                                                     align=(Align.CENTER, Align.CENTER, Align.MIN))
        post = fillet(post.edges().filter_by(Axis.X).group_by(Axis.Z)[-1], 3.0)
        fl += post
    for sy in (-1, 1):
        fl += Pos(0, sy * (Wj / 2 - P['jig_lip_t'] / 2), P['jig_floor_t']) * Box(inner, P['jig_lip_t'], P['jig_lip_h'],
                                                                              align=(Align.CENTER, Align.CENTER, Align.MIN))
    zt = P['jig_floor_t'] + P['jig_post_h']
    sw = P['jig_slot_w']; gd = P['jig_groove_d']
    fl -= Pos(0, 0, P['jig_floor_t'] - gd) * Box(Lj + 2, sw, zt + 5, align=(Align.CENTER, Align.CENTER, Align.MIN))
    # 45-deg lead-in V at the top of each slot
    for s in (-1, 1):
        v = Pos(s * (inner / 2 + P['jig_end_t'] / 2), 0, zt) * Rot(45, 0, 0) * Box(P['jig_end_t'] + 2, 6, 6)
        fl -= v
    return b3d_to_m(fl, 'jig'), dict(Lj=Lj, Wj=Wj, Hj=zt, inner=inner)

def check(name, m, plate=None):
    t = m_to_tm(m)
    b = t.bounds; ext = b[1] - b[0]
    tiny = int((t.area_faces < 1e-4).sum())
    r = dict(name=name, watertight=bool(t.is_watertight), winding=bool(t.is_winding_consistent),
             bodies=len(t.split(only_watertight=False)), volume_cm3=round(t.volume / 1000, 2),
             extents_mm=[round(e, 2) for e in ext], zmin=round(b[0][2], 3), tris=len(t.faces), tiny_tris=tiny,
             fits_plate=bool(ext[0] <= P['plate'] and ext[1] <= P['plate']))
    return t, r

if __name__ == '__main__':
    ensure_dirs()
    U = (P['pitch'] - 2 * P['margin']) / 2; V = (H - 2 * P['margin']) / 2
    F = make_faces(U, V, P['hf_step'])
    fx = Face_u = np.arange(-U, U + 1e-9, P['hf_step']); fy = np.arange(-V, V + 1e-9, P['hf_step'])
    make_faces.U_V = (fx, fy)
    relief = max(float(h.max()) for h in F.values())
    master, placements = build_master(F, U, V)
    base, frame, bd = build_box(relief)
    jig, jd = build_jig()
    report = dict(params=P, L=L, W=W, H=H, face_zone=dict(U=U, V=V), relief_max=relief,
                  face_relief={k: round(float(h.max()), 2) for k, h in F.items()}, placements=placements, box=bd, jig=jd)
    # casting assembly: master flipped (soap-top down) onto the spigot
    flip = np.eye(4); flip[1, 1] = -1; flip[2, 2] = -1; flip[2, 3] = bd['z0'] + H
    tmM = m_to_tm(master); cast_master = tmM.copy(); cast_master.apply_transform(flip)
    cav = m3.Manifold.cube([bd['Lin'], bd['Win'], bd['fill_z'] - bd['z0']], center=False).translate(
        [-bd['Lin'] / 2, -bd['Win'] / 2, bd['z0']])
    # silicone = cavity up to the fill line minus the master envelope (sockets are plugged by pins, so fill them)
    plug = m3.Manifold.batch_boolean([m3.Manifold.cylinder(P['hole_depth'] + P['screw_pilot_depth'] + 1.0, (P['pin_d'] + 2 * P['pin_clear']) / 2 + 0.01, -1.0, 96)
                                      .translate([x, 0, bd['z0'] - 0.25]) for x in (-P['pin_x'], P['pin_x'])], m3.OpType.Add)
    sil = (cav - tm_to_m(cast_master) - plug).simplify(0.02)
    parts = sorted(sil.decompose(), key=lambda q: -q.volume())
    report_specks = [round(q.volume(), 3) for q in parts[1:]]   # tessellation specks between socket and plug, not silicone
    sil = parts[0]
    results = []
    for nm, m in [('master', master), ('mold_base', base), ('mold_frame', frame), ('wire_jig', jig), ('silicone_estimate', sil)]:
        t, r = check(nm, m); results.append(r)
        t.export(f'{OUT}/stl/{nm}.stl')
    cast_master.export(f'{OUT}/stl/assembly_master_in_casting_position.stl')
    sv = results[-1]['volume_cm3']
    report['silicone'] = dict(volume_mL=sv, grams_at_1p1=round(sv * 1.1, 0), grams_plus_10pct=round(sv * 1.1 * 1.1, 0))
    report['checks'] = results
    report['silicone']['discarded_specks_mm3'] = report_specks
    json.dump(report, open(f'{OUT}/report.json', 'w'), indent=1, default=float)
    print(json.dumps(results, indent=1)); print(report['silicone'], 'relief', report['face_relief'], bd, jd)
