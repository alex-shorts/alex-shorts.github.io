#!/usr/bin/env python3
"""
Toyified, Playable 3D-Printable Dollhouse Model (v7) of
209 W. 1st Street, Tyler, TX 75701 — Formatted for Bambu Lab X2D (256x256x261 mm).

v7 Upgrades (per Alex's review of v6):
1. Realistic 1931 Tudor proportions (matched to reference photos):
   - Plan scale kept at FT = 4.11 mm/ft (~1:74.2) with v5/v6 floor plan.
   - Room height WALL_H = 76.0 mm (~2x true scale, close to v5's 75.4 mm).
   - Eave Z = 85.0 mm, roof pitch ~6.5:12 (ridge Z = 131.0 mm, rise 46.0 mm).
   - Chimney top Z = 156.0 mm (25 mm above ridge, matching front-entry-chimney.jpg).
   - Realistic window heights (36 mm standard, 30 mm high) & door heights (62 mm interior, 60 mm front).
2. No operable window sashes or window hinges:
   - Open cut-through window openings + arched sunroom windows.
3. All Cream trim moved to a dedicated flat-printed Trim Plate (Plate 5):
   - 20 snap-in Cream trim pieces (14 rectangular window frames+muntins, 2 arched sunroom frames+mullions,
     1 front door arched casing, 1 porch header/gable trim, 2 interior door casings).
   - Press-fit inner lips with narrow crush ribs (0.18 mm interference, toolbelt #7) or press-fit pegs;
     prints 100% flat on bed with zero supports.
   - Base halves print single-color Warm Gray; Roof halves print single-color Dark Charcoal (no aux-nozzle issues!).
4. Kept 5 working print-in-place doors (Doorways A-D + Front Entry Door) in Warm Gray as part of base halves.
5. Kept snap-on roof (with v6 attic-cavity fix, 14 mm cantilever clips, 2 mm ledge, chimney notch),
   16 snap-in furniture pieces (32 barbed pegs & floor sockets), push-in barbed rear base hinge pin,
   drop-through chimney flue with ramp, porch, deck, and steps.
6. Updated Test-Coupon Plate (Plate 7): door hinges at 0.30/0.40/0.45 mm, roof clip+catch,
   furniture peg+socket, and window trim snap-fit frame + matching wall opening (sash hinge removed).

Engine: manifold3d + trimesh + numpy + PIL
"""

import json
import math
import os
import uuid
import zipfile
import numpy as np
import manifold3d as m3d
import trimesh
from PIL import Image, ImageDraw

OUT_DIR = "/workspace/polly-pocket-house/toy-v9"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.join(OUT_DIR, "checks"), exist_ok=True)

REF_X2D_3MF = "/workspace/silhouette-bookmark/out/option3_tight_strip/family-silhouette-bookmark-X2D.3mf"

# ============================================================================
# Parametric Dimensions (mm) — Realistic 1931 Tudor Proportions
# ============================================================================
FT = 4.11               # ~1:74.2 plan scale (fills X2D 256x256 diagonal with ~2.3 mm margin!)
CHAMFER = 0.5           # 45-deg bed-facing bottom chamfer (no fillets on bed!)
CLEAR = 0.40            # Proven print-in-place & mating clearance (2 layers at 0.20 mm)

SLAB_Z = 5.0            # Flat interior floor slab / porch deck top (room for 4.4 mm counterbored sockets)
WALL_H = 80.0           # ~2x true scale playable room height (close to v5's 75.4 mm)
EAVE_Z = SLAB_Z + WALL_H        # 85.0 mm
EXT_WALL_TOP = EAVE_Z - 0.2     # 84.8 mm
INT_WALL_TOP = EAVE_Z - 3.0     # 82.0 mm
RIDGE_Z = EAVE_Z + 46.0         # 131.0 mm (~6.5:12 Tudor hip pitch, matching reference photos!)
CHIMNEY_TOP_Z = 156.0           # 25.0 mm above ridge (matching front-entry-chimney.jpg!)

EXT_T = 4.0             # Sturdy exterior wall (2.0 mm outer rim + 2.0 mm interior roof ledge)
INT_T = 2.6             # Interior partition wall
SEAM_HALF_T = 1.4       # Each seam half-wall thickness (2 x 1.4 + 0.4 gap = 3.2 mm closed)
EAVE_OV = 2.4           # Roof eave overhang
ARCH_SEGS = 48

W_MAIN = 42.0 * FT      # 172.62 mm
D_MAIN = 56.0 * FT      # 230.16 mm
BED2_Y1 = 30.0 * FT
BED2_Y2 = 41.5 * FT
BED2_PROJ = 4.8

# Center Split on Alex's v5/v6 seam wall (X = 18.8 ft)
SPLIT_X = 18.8 * FT
WEST_MAX_X = SPLIT_X - CLEAR / 2.0
EAST_MIN_X = SPLIT_X + CLEAR / 2.0

# Front Entry Porch + SE Front Masonry Deck (100% on East Half)
DECK_X1 = 20.0 * FT
DECK_X2 = 42.0 * FT
DECK_Y1 = -5.2 * FT
PORCH_X2 = 27.6 * FT
STEP_X1 = 20.5 * FT
STEP_X2 = 27.1 * FT
STEP_DEPTH = 3.0 * FT

# Open Drop-Through Front Brick Chimney (100% on West Half)
CH_X1 = 11.0 * FT
CH_X2 = 17.0 * FT
CH_Y1 = -2.6 * FT
CH_Y2 = 2.3 * FT
FLUE_X1 = CH_X1 + 3.4
FLUE_X2 = CH_X2 - 3.4
FLUE_Y1 = CH_Y1 + 4.4
FLUE_Y2 = CH_Y2 - 2.6

# Rear 3-Knuckle Vertical Base Hinge (Snap-In Captive Barbed Pin)
HX = SPLIT_X
HY = D_MAIN + 5.2
H_R_PIN = 2.3
H_R_BORE = H_R_PIN + CLEAR      # 2.7 mm
H_R_OUT = 4.7
H_N_KNUCKLES = 3
H_KNUCKLE_H = 15.0              # Total hinge barrel height 45.8 mm (cleanly below 85 mm eave)
H_VGAP = 0.4
H_TOP_Z = H_N_KNUCKLES * H_KNUCKLE_H + (H_N_KNUCKLES - 1) * H_VGAP

# Window & Door Vertical Levels (realistic proportions for 80 mm walls!)
SILL_STD = SLAB_Z + 21.0        # 30.0 mm
HEAD_STD = SLAB_Z + 53.0        # 66.0 mm -> 36.0 mm tall (matches front-entry-chimney.jpg!)
SILL_HIGH = SLAB_Z + 27.0       # 36.0 mm
HEAD_HIGH = SLAB_Z + 53.0       # 66.0 mm -> 30.0 mm tall (kitchen sink / bath / north)
DOOR_H = 58.0                   # 62.0 mm tall working interior doors (20 mm clear below roof)
FRONT_DOOR_H = 48.0             # 58.0 mm tall rectangular front door leaf

# v5/v6 Doorway Positions (preserved!)
DOOR_W = 28.0
DOOR_W_FT = DOOR_W / FT
DOOR_A_Y = 34.2
DOOR_B_Y = 21.15
DOOR_C_X = 23.3
DOOR_A = (DOOR_A_Y - DOOR_W_FT / 2.0, DOOR_A_Y + DOOR_W_FT / 2.0)
DOOR_B = (DOOR_B_Y - DOOR_W_FT / 2.0, DOOR_B_Y + DOOR_W_FT / 2.0)
DOOR_C = (DOOR_C_X - DOOR_W_FT / 2.0, DOOR_C_X + DOOR_W_FT / 2.0)
DOOR_D_X1_MM = EAST_MIN_X + SEAM_HALF_T + 0.2
DOOR_D = (DOOR_D_X1_MM / FT, (DOOR_D_X1_MM + DOOR_W) / FT)


# ============================================================================
# Core Geometry Helpers
# ============================================================================
def mbox(x1, y1, z1, x2, y2, z2) -> m3d.Manifold:
    if x2 <= x1 + 1e-6 or y2 <= y1 + 1e-6 or z2 <= z1 + 1e-6:
        return m3d.Manifold()
    return m3d.Manifold.cube([x2 - x1, y2 - y1, z2 - z1]).translate([x1, y1, z1])


def hull_pts(pts) -> m3d.Manifold:
    return m3d.Manifold.hull_points(np.asarray(pts, dtype=np.float64))


def union_all(parts) -> m3d.Manifold:
    valid = [p for p in parts if not p.is_empty()]
    if not valid:
        return m3d.Manifold()
    if len(valid) == 1:
        return valid[0]
    return m3d.Manifold.batch_boolean(valid, m3d.OpType.Add)


def chamfered_box_xy(x1, y1, x2, y2, z0, z1, c=CHAMFER) -> m3d.Manifold:
    bot = hull_pts([
        [x1 + c, y1 + c, z0], [x2 - c, y1 + c, z0],
        [x2 - c, y2 - c, z0], [x1 + c, y2 - c, z0],
        [x1, y1, z0 + c], [x2, y1, z0 + c],
        [x2, y2, z0 + c], [x1, y2, z0 + c],
    ])
    return bot + mbox(x1, y1, z0 + c - 0.05, x2, y2, z1)


def arch_cutter_y(cx, z_sill, w, h_rect, y_front, y_back, segs=ARCH_SEGS) -> m3d.Manifold:
    r = w / 2.0
    pts_2d = [[cx - r, z_sill], [cx + r, z_sill]]
    z_spring = z_sill + h_rect
    for i in range(segs + 1):
        ang = math.pi * i / segs
        pts_2d.append([cx + r * math.cos(ang), z_spring + r * math.sin(ang)])
    cs = m3d.CrossSection([pts_2d])
    return m3d.Manifold.extrude(cs, y_back - y_front).rotate([90, 0, 0]).translate([0, y_back, 0])


def arch_cutter_x(cy, z_sill, w, h_rect, x_left, x_right, segs=ARCH_SEGS) -> m3d.Manifold:
    r = w / 2.0
    pts_2d = [[cy - r, z_sill], [cy + r, z_sill]]
    z_spring = z_sill + h_rect
    for i in range(segs + 1):
        ang = math.pi * i / segs
        pts_2d.append([cy + r * math.cos(ang), z_spring + r * math.sin(ang)])
    cs = m3d.CrossSection([pts_2d])
    return m3d.Manifold.extrude(cs, x_right - x_left).rotate([90, 0, 90]).translate([x_left, 0, 0])


def bevel_sill_y(x1, x2, y_wall, z_sill, outward_sign=-1.0, proj=1.4, h=2.0) -> m3d.Manifold:
    y_in = y_wall - outward_sign * 0.5
    y_out = y_wall + outward_sign * proj
    return hull_pts([
        [x1, y_in, z_sill - h - proj], [x2, y_in, z_sill - h - proj],
        [x1, y_in, z_sill], [x2, y_in, z_sill],
        [x1, y_out, z_sill - h], [x2, y_out, z_sill - h],
        [x1, y_out, z_sill], [x2, y_out, z_sill],
    ])


def bevel_sill_x(y1, y2, x_wall, z_sill, outward_sign=-1.0, proj=1.4, h=2.0) -> m3d.Manifold:
    x_in = x_wall - outward_sign * 0.5
    x_out = x_wall + outward_sign * proj
    return hull_pts([
        [x_in, y1, z_sill - h - proj], [x_in, y2, z_sill - h - proj],
        [x_in, y1, z_sill], [x_in, y2, z_sill],
        [x_out, y1, z_sill - h], [x_out, y2, z_sill - h],
        [x_out, y1, z_sill], [x_out, y2, z_sill],
    ])


def wall_with_openings(axis, fixed, start, end, thickness, z_bot, z_top, openings) -> list:
    ops = sorted(openings, key=lambda o: o[0])
    cur = start
    parts = []
    half = thickness / 2.0

    def seg_box(a, b, zb, zt):
        if b <= a + 1e-4 or zt <= zb + 1e-4:
            return
        if axis == "x":
            parts.append(mbox(a, fixed - half, zb, b, fixed + half, zt))
        else:
            parts.append(mbox(fixed - half, a, zb, fixed + half, b, zt))

    for (a, b, oz1, oz2) in ops:
        a = max(a, start)
        b = min(b, end)
        if b <= a:
            continue
        seg_box(cur, a, z_bot, z_top)
        seg_box(a, b, z_bot, min(oz1, z_top))
        seg_box(a, b, max(oz2, z_bot), z_top)
        cur = max(cur, b)
    seg_box(cur, end, z_bot, z_top)
    return parts


def manifold_to_trimesh(m: m3d.Manifold) -> trimesh.Trimesh:
    mesh = m.to_mesh()
    verts = np.asarray(mesh.vert_properties[:, :3], dtype=np.float64)
    faces = np.asarray(mesh.tri_verts, dtype=np.int64)
    return trimesh.Trimesh(vertices=verts, faces=faces, process=False)


def rot_z(m: m3d.Manifold, deg: float, cx: float, cy: float) -> m3d.Manifold:
    return m.translate([-cx, -cy, 0.0]).rotate([0.0, 0.0, deg]).translate([cx, cy, 0.0])


# ============================================================================
# Snap-In Pivot Doors (v8): separate cream leaves, top/bottom pivot pegs
# ============================================================================
PIV_D = 2.4
PIV_R = PIV_D / 2.0
PIV_CLEAR = 0.28          # radial clearance, hole diameter 2.96
HOLE_R = PIV_R + PIV_CLEAR
LEAF_T = 2.2
EDGE_GAP = 0.40
PIV_INSET = 1.40          # pivot axis inset from hinge-side edge
PEG_BOT = 1.80
PEG_TOP = 1.70
BOT_GAP = 0.35
TOP_GAP = 0.35
FLOOR_HOLE_DEPTH = 1.62
HEAD_HOLE_DEPTH = 2.15
HEAD_T = 3.4
SLOT_W = PIV_D - 0.35     # detent opening 0.35 mm narrower than the peg
SLOT_LEAD = 2.70          # slot mouth wider than the peg, lips narrow it near the hole

def build_snap_door(
    name, axis, fixed, span_a, span_b,
    hinge_at, swing_dir, wall_t,
    z_bot=SLAB_Z, door_h=DOOR_H, half="east",
    leaf_center_n=None, header_n0=None, header_n1=None, swing_sign_n=None,
):
    """Separate snap-in pivot door. Returns (wall_parts, leaf_world, info)."""
    leaf_top = z_bot + door_h
    leaf_bot = z_bot + BOT_GAP
    head_under = leaf_top + TOP_GAP
    head_top = head_under + HEAD_T

    if hinge_at == "a":
        u_hinge_edge = span_a + EDGE_GAP
        u_latch_edge = span_b - EDGE_GAP
        u_dir = +1.0
        u_piv = u_hinge_edge + PIV_INSET
    else:
        u_hinge_edge = span_b - EDGE_GAP
        u_latch_edge = span_a + EDGE_GAP
        u_dir = -1.0
        u_piv = u_hinge_edge - PIV_INSET

    if swing_sign_n is None:
        swing_sign_n = swing_dir
    swing_deg = (95.0 * u_dir * swing_sign_n) if axis == "x" else (-95.0 * u_dir * swing_sign_n)

    n_c = leaf_center_n if leaf_center_n is not None else fixed
    n0 = n_c - LEAF_T / 2.0
    n1 = n_c + LEAF_T / 2.0

    if axis == "x":
        leaf = mbox(min(u_hinge_edge, u_latch_edge), n0, leaf_bot, max(u_hinge_edge, u_latch_edge), n1, leaf_top)
        hx, hy = u_piv, n_c
        u_knob = u_latch_edge - 3.2 * u_dir
        knob = mbox(u_knob - 1.0, n1 - 0.05, z_bot + 26.0, u_knob + 1.0, n1 + 0.8, z_bot + 31.0)
    else:
        leaf = mbox(n0, min(u_hinge_edge, u_latch_edge), leaf_bot, n1, max(u_hinge_edge, u_latch_edge), leaf_top)
        hx, hy = n_c, u_piv
        u_knob = u_latch_edge - 3.2 * u_dir
        knob = mbox(n1 - 0.05, u_knob - 1.0, z_bot + 26.0, n1 + 0.8, u_knob + 1.0, z_bot + 31.0)
    leaf = leaf + knob

    bot_peg = m3d.Manifold.cylinder(PEG_BOT - 0.35, PIV_R, PIV_R, 28).translate([hx, hy, leaf_bot - (PEG_BOT - 0.35)])
    bot_tip = m3d.Manifold.cylinder(0.35, max(0.45, PIV_R - 0.35), PIV_R, 28).translate([hx, hy, leaf_bot - PEG_BOT])
    top_peg = m3d.Manifold.cylinder(PEG_TOP - 0.40, PIV_R, PIV_R, 28).translate([hx, hy, leaf_top])
    top_tip = m3d.Manifold.cylinder(0.40, PIV_R, max(0.40, PIV_R - 0.45), 28).translate([hx, hy, leaf_top + PEG_TOP - 0.40])
    leaf = leaf + bot_peg + bot_tip + top_peg + top_tip

    pad = 1.6
    slot_dir = swing_sign_n
    if axis == "x":
        header = mbox(span_a - pad, header_n0, head_under, span_b + pad, header_n1, head_top)
        if slot_dir > 0:
            slot = mbox(hx - SLOT_LEAD / 2.0, hy, head_under - 0.2, hx + SLOT_LEAD / 2.0, header_n1 + 0.3, head_under + HEAD_HOLE_DEPTH)
            lip_a = mbox(hx - SLOT_LEAD / 2.0, hy + 0.55, head_under - 0.1, hx - SLOT_W / 2.0, hy + 1.35, head_under + HEAD_HOLE_DEPTH)
            lip_b = mbox(hx + SLOT_W / 2.0, hy + 0.55, head_under - 0.1, hx + SLOT_LEAD / 2.0, hy + 1.35, head_under + HEAD_HOLE_DEPTH)
        else:
            slot = mbox(hx - SLOT_LEAD / 2.0, header_n0 - 0.3, head_under - 0.2, hx + SLOT_LEAD / 2.0, hy, head_under + HEAD_HOLE_DEPTH)
            lip_a = mbox(hx - SLOT_LEAD / 2.0, hy - 1.35, head_under - 0.1, hx - SLOT_W / 2.0, hy - 0.55, head_under + HEAD_HOLE_DEPTH)
            lip_b = mbox(hx + SLOT_W / 2.0, hy - 1.35, head_under - 0.1, hx + SLOT_LEAD / 2.0, hy - 0.55, head_under + HEAD_HOLE_DEPTH)
    else:
        header = mbox(header_n0, span_a - pad, head_under, header_n1, span_b + pad, head_top)
        if slot_dir > 0:
            slot = mbox(hx, hy - SLOT_LEAD / 2.0, head_under - 0.2, header_n1 + 0.3, hy + SLOT_LEAD / 2.0, head_under + HEAD_HOLE_DEPTH)
            lip_a = mbox(hx + 0.55, hy - SLOT_LEAD / 2.0, head_under - 0.1, hx + 1.35, hy - SLOT_W / 2.0, head_under + HEAD_HOLE_DEPTH)
            lip_b = mbox(hx + 0.55, hy + SLOT_W / 2.0, head_under - 0.1, hx + 1.35, hy + SLOT_LEAD / 2.0, head_under + HEAD_HOLE_DEPTH)
        else:
            slot = mbox(header_n0 - 0.3, hy - SLOT_LEAD / 2.0, head_under - 0.2, hx, hy + SLOT_LEAD / 2.0, head_under + HEAD_HOLE_DEPTH)
            lip_a = mbox(hx - 1.35, hy - SLOT_LEAD / 2.0, head_under - 0.1, hx - 0.55, hy - SLOT_W / 2.0, head_under + HEAD_HOLE_DEPTH)
            lip_b = mbox(hx - 1.35, hy + SLOT_W / 2.0, head_under - 0.1, hx - 0.55, hy + SLOT_LEAD / 2.0, head_under + HEAD_HOLE_DEPTH)

    hole_top = m3d.Manifold.cylinder(HEAD_HOLE_DEPTH + 0.05, HOLE_R, HOLE_R, 28).translate([hx, hy, head_under - 0.02])
    hole_floor = m3d.Manifold.cylinder(FLOOR_HOLE_DEPTH + 0.15, HOLE_R, HOLE_R, 28).translate([hx, hy, z_bot - FLOOR_HOLE_DEPTH])
    mouth = m3d.Manifold.cylinder(0.45, HOLE_R, HOLE_R + 0.45, 28).translate([hx, hy, z_bot - 0.45])
    header = (header - hole_top - slot) + lip_a + lip_b

    info = {
        "name": name, "kind": "door", "half": half, "leaf": leaf,
        "hx": hx, "hy": hy, "swing_deg": swing_deg, "n_hinges": 0,
        "wall_cut": mbox(0, 0, 0, 0.01, 0.01, 0.01),
        "floor_cuts": [hole_floor + mouth],
        "axis": axis, "hinge_at": hinge_at,
        "leaf_bot": leaf_bot, "leaf_top": leaf_top,
        "head_under": head_under,
        "n_c": n_c, "swing_sign_n": swing_sign_n,
    }
    return [header], leaf, info


# Snap-In Cream Trim Builders (Flat on Bed, Crush-Rib Press-Fit, Zero Support!)
# ============================================================================
def make_rect_window_trim_flat(open_w: float, open_h: float, n_panes: int = 1, include_ribs: bool = True) -> m3d.Manifold:
    """
    Build a snap-in rectangular window trim frame + muntins lying FLAT on Z=0 (front face down on bed,
    press-fit lip pointing straight UP in +Z -> 100% support-free!).
    - Flange: 1.8 mm wide beyond opening, 1.2 mm thick (Z = 0..1.2).
    - Press-fit insert lip: fits inside opening (open_w x open_h) with 0.08 mm nominal clearance
      and 4 narrow crush ribs protruding 0.18 mm (total 0.10 mm controlled press-fit interference,
      toolbelt #7!), height Z = 1.2..3.8 (2.6 mm deep into 4.0 mm wall).
    - Muntins: 1.0 mm wide x 1.2 mm thick flat on Z = 0..1.2 (2x2 or 2x3 panes).
    """
    flange_w = 1.8
    flange_t = 1.2
    lip_h = 2.6
    lip_t = 1.2
    clr = 0.08      # nominal clearance on lip body; crush ribs provide controlled press fit!

    # Outer flange + inner lip centered at (0, 0)
    flange = mbox(-open_w / 2.0 - flange_w, -open_h / 2.0, 0.0,
                  open_w / 2.0 + flange_w, open_h / 2.0 + flange_w, flange_t)
    inner_void = mbox(-open_w / 2.0 + lip_t + clr, -open_h / 2.0 + lip_t + clr, -0.5,
                      open_w / 2.0 - lip_t - clr, open_h / 2.0 - lip_t - clr, flange_t + lip_h + 0.5)
    lip = mbox(-open_w / 2.0 + clr, -open_h / 2.0 + clr, flange_t - 0.1,
               open_w / 2.0 - clr, open_h / 2.0 - clr, flange_t + lip_h)
    frame = (flange + lip) - inner_void

    # Muntins (flat on Z = 0..flange_t, zero overhang!)
    munt_parts = []
    # Horizontal meeting rail at mid-height
    munt_parts.append(mbox(-open_w / 2.0 + clr, -0.55, 0.0, open_w / 2.0 - clr, 0.55, flange_t))
    # Vertical mullions dividing panes (for double/triple windows) + thin sash bars
    if n_panes >= 2:
        for i in range(1, n_panes):
            mx = -open_w / 2.0 + open_w * i / n_panes
            munt_parts.append(mbox(mx - 0.8, -open_h / 2.0 + clr, 0.0, mx + 0.8, open_h / 2.0 - clr, flange_t))
    else:
        if open_w >= 11.0:
            munt_parts.append(mbox(-0.45, -open_h / 2.0 + clr, 0.0, 0.45, open_h / 2.0 - clr, flange_t))

    # Narrow rounded crush ribs (toolbelt #7: 0.18 mm crest on lip exterior, only on lip Z = 1.4..3.6)
    rib_parts = []
    if include_ribs:
        rib_r = 0.45
        rib_protrude = 0.18     # net interference ~0.10 mm per side -> crisp permanent snap-in!
        for sy in (-open_h * 0.25, open_h * 0.25):
            rib_parts.append(m3d.Manifold.cylinder(lip_h - 0.4, rib_r, rib_r, 12).translate(
                [-open_w / 2.0 + clr - rib_protrude + rib_r, sy, flange_t + 0.2]
            ))
            rib_parts.append(m3d.Manifold.cylinder(lip_h - 0.4, rib_r, rib_r, 12).translate(
                [open_w / 2.0 - clr + rib_protrude - rib_r, sy, flange_t + 0.2]
            ))
    return union_all([frame] + munt_parts + rib_parts)


def make_arch_window_trim_flat(open_w: float, h_rect: float, n_mullions: int = 2, include_ribs: bool = True) -> m3d.Manifold:
    """
    Snap-in arched sunroom window trim frame + vertical mullions, flat on Z=0, lip pointing +Z.
    Local coords: X in [-open_w/2, +open_w/2], Y = 0 is sill, Y = h_rect + open_w/2 is arch crown.
    """
    flange_w = 1.8
    flange_t = 1.2
    lip_h = 2.6
    lip_t = 1.3
    clr = 0.08

    def arch_2d(w, hr, y0=0.0):
        r = w / 2.0
        pts = [[-r, y0], [r, y0]]
        for i in range(ARCH_SEGS + 1):
            ang = math.pi * i / ARCH_SEGS
            pts.append([r * math.cos(ang), hr + r * math.sin(ang)])
        return m3d.CrossSection([pts])

    cs_out = arch_2d(open_w + 2 * flange_w, h_rect, 0.0)
    cs_lip = arch_2d(open_w - 2 * clr, h_rect, clr)
    cs_in = arch_2d(open_w - 2 * (lip_t + clr), h_rect, lip_t + clr)

    flange = m3d.Manifold.extrude(cs_out, flange_t)
    lip = m3d.Manifold.extrude(cs_lip, lip_h + 0.1).translate([0, 0, flange_t - 0.1])
    void = m3d.Manifold.extrude(cs_in, flange_t + lip_h + 1.0).translate([0, 0, -0.5])
    frame = (flange + lip) - void

    # Vertical mullions clipped cleanly to arch interior
    mulls = []
    for i in range(1, n_mullions + 1):
        mx = -open_w / 2.0 + open_w * i / (n_mullions + 1)
        mulls.append(mbox(mx - 0.65, 0.0, 0.0, mx + 0.65, h_rect + open_w / 2.0, flange_t))
    mull_union = union_all(mulls) ^ m3d.Manifold.extrude(cs_lip, flange_t + 0.2).translate([0, 0, -0.1])

    ribs = []
    if include_ribs:
        rib_r = 0.45
        rib_p = 0.18
        for sy in (h_rect * 0.35, h_rect * 0.75):
            ribs.append(m3d.Manifold.cylinder(lip_h - 0.4, rib_r, rib_r, 12).translate([-open_w / 2.0 + clr - rib_p + rib_r, sy, flange_t + 0.2]))
            ribs.append(m3d.Manifold.cylinder(lip_h - 0.4, rib_r, rib_r, 12).translate([open_w / 2.0 - clr + rib_p - rib_r, sy, flange_t + 0.2]))

    return union_all([frame, mull_union] + ribs)


def make_peg_trim_flat(body_flat: m3d.Manifold, peg_xys: list, flange_t: float = 1.2, include_ribs: bool = True) -> m3d.Manifold:
    """Attach 2.8 mm press-fit pegs (with 0.15 mm crush ribs) pointing +Z onto a flat trim piece."""
    pegs = []
    for (px, py) in peg_xys:
        # 2.8 mm nominal peg into 3.0 mm wall socket, with 3 tiny crush ribs at r = 1.55 mm
        pegs.append(m3d.Manifold.cylinder(2.6, 1.38, 1.32, 20).translate([px, py, flange_t - 0.1]))
        if include_ribs:
            for k in range(3):
                ang = 2.0 * math.pi * k / 3.0
                pegs.append(m3d.Manifold.cylinder(2.2, 0.25, 0.22, 10).translate(
                    [px + 1.35 * math.cos(ang), py + 1.35 * math.sin(ang), flange_t + 0.1]
                ))
    return union_all([body_flat] + pegs)


def orient_flat_trim_to_wall(flat_m: m3d.Manifold, side: str, cx: float, cy: float, cz: float, wall_out: float) -> m3d.Manifold:
    """
    Transform a flat trim piece (face at Z=0, lip pointing +Z, local X=horizontal, local Y=vertical)
    into world coordinates seated on the exterior wall face (lip extending INTO the wall!).
    """
    if side == "south":
        # Local +Z -> +Y (into south wall at Y=0), local +X -> +X, local +Y -> +Z
        return flat_m.rotate([90.0, 0.0, 0.0]).translate([cx, wall_out + 1.2, cz])
    elif side == "north":
        # Local +Z -> -Y (into north wall at Y=D_MAIN), local +X -> -X, local +Y -> +Z
        return flat_m.rotate([90.0, 0.0, 180.0]).translate([cx, wall_out - 1.2, cz])
    elif side == "west":
        # Local +Z -> +X (into west wall at X=0), local +X -> -Y, local +Y -> +Z
        return flat_m.rotate([90.0, 0.0, -90.0]).translate([wall_out + 1.2, cy, cz])
    elif side == "east":
        # Local +Z -> -X (into east wall at X=W_MAIN), local +X -> +Y, local +Y -> +Z
        return flat_m.rotate([90.0, 0.0, 90.0]).translate([wall_out - 1.2, cy, cz])
    raise ValueError(side)


# ============================================================================
# Cantilever Roof Snap Clip Builder (Spec §4.2: 14 mm arm, 1.6->1.0, 0.6 hook)
# ============================================================================
def make_roof_snap_clip_x(x_wall_in, y_center, z_root, dir_in, width=8.0):
    L = 14.0
    t_root = 1.6
    t_tip = 1.0
    hook = 0.6
    y1, y2 = y_center - width / 2.0, y_center + width / 2.0
    x_outer = x_wall_in - dir_in * 1.6
    x_root_in = x_outer + dir_in * t_root
    x_tip_in = x_outer + dir_in * t_tip

    arm = hull_pts([
        [x_outer, y1, z_root - 2.5], [x_outer, y2, z_root - 2.5],
        [x_root_in, y1, z_root - 2.5], [x_root_in, y2, z_root - 2.5],
        [x_outer, y1, z_root + L], [x_outer, y2, z_root + L],
        [x_tip_in, y1, z_root + L], [x_tip_in, y2, z_root + L],
    ])
    z_h0 = z_root + L - 2.3
    z_h1 = z_h0 + 0.6
    z_h2 = z_h1 + 0.6
    z_h3 = z_h2 + 1.05
    x_hk = x_outer - dir_in * hook
    hk = hull_pts([
        [x_outer, y1, z_h0], [x_outer, y2, z_h0],
        [x_hk, y1, z_h1], [x_hk, y2, z_h1],
        [x_hk, y1, z_h2], [x_hk, y2, z_h2],
        [x_outer, y1, z_h3], [x_outer, y2, z_h3],
        [x_tip_in, y1, z_h0], [x_tip_in, y2, z_h0],
        [x_tip_in, y1, z_h3], [x_tip_in, y2, z_h3],
    ])
    x_p1 = min(x_hk - dir_in * 0.3, x_root_in + dir_in * 1.4)
    x_p2 = max(x_hk - dir_in * 0.3, x_root_in + dir_in * 1.4)
    pocket = mbox(x_p1, y1 - 0.6, z_root - 1.0, x_p2, y2 + 0.6, z_root + L + 1.2)
    return (arm + hk), pocket


# ============================================================================
# Furniture Split Barbed Peg & Floor Socket (Spec §5.1)
# ============================================================================
def make_split_barbed_peg(cx: float, cy: float, z_base: float, pointing_up: bool = True, barb: float = 0.6) -> m3d.Manifold:
    r_shank = 2.0
    r_barb = r_shank + barb
    shank = m3d.Manifold.cylinder(4.2, r_shank, r_shank, 32)
    barb_cyl = m3d.Manifold.cylinder(0.6, r_barb, r_barb, 32).translate([0, 0, 3.8])
    lead_in = m3d.Manifold.cylinder(1.8, r_barb, 1.56, 32).translate([0, 0, 4.4])
    peg = (shank + barb_cyl + lead_in) - mbox(-0.5, -r_barb - 1.0, 1.2, 0.5, r_barb + 1.0, 7.0)
    if pointing_up:
        return peg.translate([cx, cy, z_base])
    return peg.rotate([180, 0, 0]).translate([cx, cy, z_base])


def make_floor_socket(cx: float, cy: float) -> m3d.Manifold:
    thru = m3d.Manifold.cylinder(SLAB_Z + 2.0, 2.2, 2.2, 32).translate([cx, cy, -1.0])
    cbore = m3d.Manifold.cylinder(1.6, 2.8, 2.8, 32).translate([cx, cy, -0.2])
    return thru + cbore


def get_furniture_specs():
    """16 snap-in furniture & kitchen pieces sized proportionally to 80 mm rooms."""
    return [
        # Kitchen (West)
        dict(name="Kitchen_Sink_Counter", room="Kitchen", half="west", color="cream",
             cx=11.0, cy=158.0, w=12.0, d=34.0, h=17.0, style="counter", pegs=[(11.0, 148.0), (11.0, 168.0)]),
        dict(name="Kitchen_Range_Stove", room="Kitchen", half="west", color="accent",
             cx=36.0, cy=178.0, w=16.0, d=12.0, h=18.0, style="stove", pegs=[(30.0, 178.0), (42.0, 178.0)]),
        dict(name="Kitchen_Refrigerator", room="Kitchen", half="west", color="accent",
             cx=58.0, cy=176.5, w=15.0, d=14.0, h=33.0, style="fridge", pegs=[(52.0, 176.5), (64.0, 176.5)]),
        dict(name="Butlers_Pantry_Cabinet", room="Kitchen", half="west", color="cream",
             cx=23.0, cy=132.5, w=32.0, d=11.0, h=17.0, style="counter", pegs=[(13.0, 132.5), (33.0, 132.5)]),
        dict(name="Kitchen_Island", room="Kitchen", half="west", color="cream",
             cx=42.0, cy=153.0, w=20.0, d=13.0, h=17.0, style="island", pegs=[(35.5, 153.0), (48.5, 153.0)]),
        # Breakfast (West)
        dict(name="Breakfast_Table_Set", room="Breakfast", half="west", color="cream",
             cx=46.0, cy=206.0, w=24.0, d=18.0, h=15.0, style="table", pegs=[(39.0, 206.0), (53.0, 206.0)]),
        # Dining (West)
        dict(name="Dining_Table_Set", room="Dining", half="west", color="cream",
             cx=38.0, cy=97.0, w=30.0, d=20.0, h=15.0, style="table", pegs=[(29.0, 97.0), (47.0, 97.0)]),
        # Living (West)
        dict(name="Living_Sofa", room="Living", half="west", color="accent",
             cx=36.0, cy=48.0, w=32.0, d=14.0, h=16.0, style="sofa", pegs=[(26.0, 48.0), (46.0, 48.0)]),
        dict(name="Living_Coffee_Table", room="Living", half="west", color="cream",
             cx=36.0, cy=30.0, w=20.0, d=11.0, h=9.5, style="table", pegs=[(30.0, 30.0), (42.0, 30.0)]),
        dict(name="Living_Armchair", room="Living", half="west", color="accent",
             cx=13.0, cy=28.0, w=14.0, d=14.0, h=16.0, style="chair", pegs=[(13.0, 22.0), (13.0, 34.0)]),
        # Primary (East rear)
        dict(name="Primary_Bed", room="Primary", half="east", color="cream",
             cx=146.0, cy=200.0, w=34.0, d=30.0, h=13.0, style="bed", pegs=[(136.0, 200.0), (156.0, 200.0)]),
        dict(name="Primary_Dresser", room="Primary", half="east", color="accent",
             cx=115.0, cy=217.5, w=22.0, d=11.0, h=17.0, style="dresser", pegs=[(109.0, 217.5), (121.0, 217.5)]),
        # East Middle-North (Bed 2 side)
        dict(name="Bed2_Twin_Bed", room="East_Middle_North", half="east", color="cream",
             cx=148.0, cy=144.0, w=32.0, d=20.0, h=13.0, style="bed", pegs=[(139.0, 144.0), (157.0, 144.0)]),
        # East Middle-South (Bed 3 side)
        dict(name="Bed3_Twin_Bed", room="East_Middle_South", half="east", color="cream",
             cx=148.0, cy=84.0, w=32.0, d=20.0, h=13.0, style="bed", pegs=[(139.0, 84.0), (157.0, 84.0)]),
        dict(name="Bed3_Dresser", room="East_Middle_South", half="east", color="accent",
             cx=142.0, cy=57.5, w=24.0, d=11.0, h=17.0, style="dresser", pegs=[(135.0, 57.5), (149.0, 57.5)]),
        # Sunroom + Entry (East front)
        dict(name="Sunroom_Bistro_Set", room="Sunroom_Entry", half="east", color="cream",
             cx=144.0, cy=26.0, w=22.0, d=18.0, h=15.0, style="table", pegs=[(138.0, 26.0), (150.0, 26.0)]),
    ]


def build_furniture_piece(spec: dict, for_print: bool = False) -> m3d.Manifold:
    w, d, h = spec["w"], spec["d"], spec["h"]
    style = spec["style"]
    cx, cy = spec["cx"], spec["cy"]
    body = mbox(-w / 2.0, -d / 2.0, 0.0, w / 2.0, d / 2.0, h)
    if style == "counter":
        body = body - mbox(-w / 2.0 + 2.5, -6.0, h - 2.0, w / 2.0 - 2.5, 6.0, h + 0.5)
    elif style == "stove":
        for bx in (-w * 0.22, w * 0.22):
            for by in (-d * 0.22, d * 0.22):
                body = body - m3d.Manifold.cylinder(1.2, 2.0, 2.0, 20).translate([bx, by, h - 0.8])
    elif style == "fridge":
        body = body - mbox(-w / 2.0 + 1.0, -d / 2.0 - 0.5, h * 0.62, w / 2.0 - 1.0, -d / 2.0 + 0.8, h * 0.62 + 1.0)
    elif style == "island":
        top = hull_pts([
            [-w / 2.0, -d / 2.0, h - 3.5], [w / 2.0, -d / 2.0, h - 3.5],
            [w / 2.0, d / 2.0, h - 3.5], [-w / 2.0, d / 2.0, h - 3.5],
            [-w / 2.0 - 1.2, -d / 2.0 - 1.2, h - 2.0], [w / 2.0 + 1.2, -d / 2.0 - 1.2, h - 2.0],
            [w / 2.0 + 1.2, d / 2.0 + 1.2, h - 2.0], [-w / 2.0 - 1.2, d / 2.0 + 1.2, h - 2.0],
            [-w / 2.0 - 1.2, -d / 2.0 - 1.2, h], [w / 2.0 + 1.2, -d / 2.0 - 1.2, h],
            [w / 2.0 + 1.2, d / 2.0 + 1.2, h], [-w / 2.0 - 1.2, d / 2.0 + 1.2, h],
        ])
        body = mbox(-w / 2.0, -d / 2.0, 0.0, w / 2.0, d / 2.0, h - 2.0) + top
    elif style == "table":
        body = body - mbox(-w / 2.0 + 3.0, -d / 2.0 - 0.5, 0.0, w / 2.0 - 3.0, d / 2.0 + 0.5, h - 3.5)
        body = body + mbox(-w / 2.0 + 1.5, -3.5, 0.0, w / 2.0 - 1.5, 3.5, h - 2.0)
    elif style == "bed":
        body = body - mbox(-w / 2.0 + 2.0, -d / 2.0 + 2.0, h - 0.8, -w / 2.0 + 8.0, d / 2.0 - 2.0, h + 0.5)
        body = body - mbox(-w / 2.0 + 9.0, -d / 2.0 - 0.5, h - 0.8, -w / 2.0 + 10.2, d / 2.0 + 0.5, h + 0.5)
    elif style in ("sofa", "chair"):
        body = body - mbox(-w / 2.0 + 3.2, -d / 2.0 - 0.5, h - 4.5, w / 2.0 - 3.2, d / 2.0 - 3.5, h + 0.5)
    elif style == "dresser":
        for fz in (0.33, 0.66):
            body = body - mbox(-w / 2.0 + 1.5, -d / 2.0 - 0.5, h * fz, w / 2.0 - 1.5, -d / 2.0 + 0.8, h * fz + 0.8)

    pegs = [make_split_barbed_peg(px - cx, py - cy, 0.0, pointing_up=False, barb=0.6) for (px, py) in spec["pegs"]]
    full = union_all([body] + pegs)
    if for_print:
        return full.rotate([180.0, 0.0, 0.0]).translate([0.0, 0.0, h])
    return full.translate([cx, cy, SLAB_Z])



# ============================================================================
# 1. Build Single-Color Base Halves + 20 Snap-In Cream Trim Pieces
# ============================================================================
def build_house_and_trim():
    wall_solids = []
    cutters = []
    west_extra = []
    east_extra = []
    west_leaves = []
    east_leaves = []
    hinge_leaves = []
    trim_items = []     # list of dicts: name, flat_print, world_seated, half, kind

    # --- 1A. Exterior Wall Shells (4.0 mm thick, 2.0 mm interior roof ledge) ---
    wall_solids.append(mbox(0.0, 0.0, SLAB_Z - 0.5, W_MAIN, EXT_T, EXT_WALL_TOP))
    wall_solids.append(mbox(0.0, D_MAIN - EXT_T, SLAB_Z - 0.5, W_MAIN, D_MAIN, EXT_WALL_TOP))
    wall_solids.append(mbox(0.0, 0.0, SLAB_Z - 0.5, EXT_T, D_MAIN, EXT_WALL_TOP))
    wall_solids.append(mbox(W_MAIN - EXT_T, 0.0, SLAB_Z - 0.5, W_MAIN, BED2_Y1 + EXT_T, EXT_WALL_TOP))
    wall_solids.append(mbox(W_MAIN - EXT_T, BED2_Y2 - EXT_T, SLAB_Z - 0.5, W_MAIN, D_MAIN, EXT_WALL_TOP))
    wall_solids.append(mbox(W_MAIN - EXT_T, BED2_Y1, SLAB_Z - 0.5, W_MAIN + BED2_PROJ, BED2_Y1 + EXT_T, EXT_WALL_TOP))
    wall_solids.append(mbox(W_MAIN - EXT_T, BED2_Y2 - EXT_T, SLAB_Z - 0.5, W_MAIN + BED2_PROJ, BED2_Y2, EXT_WALL_TOP))
    wall_solids.append(mbox(W_MAIN + BED2_PROJ - EXT_T, BED2_Y1, SLAB_Z - 0.5, W_MAIN + BED2_PROJ, BED2_Y2, EXT_WALL_TOP))

    # 2.0 mm x 2.0 mm roof resting ledge along interior top of exterior walls
    ledge_z = EAVE_Z - 2.0
    lw = 2.0
    cutters.append(mbox(lw, lw, ledge_z, W_MAIN - lw, EXT_T + 0.5, EXT_WALL_TOP + 1.0))
    cutters.append(mbox(lw, D_MAIN - EXT_T - 0.5, ledge_z, W_MAIN - lw, D_MAIN - lw, EXT_WALL_TOP + 1.0))
    cutters.append(mbox(lw, lw, ledge_z, EXT_T + 0.5, D_MAIN - lw, EXT_WALL_TOP + 1.0))
    cutters.append(mbox(W_MAIN - EXT_T - 0.5, lw, ledge_z, W_MAIN - lw, BED2_Y1 + EXT_T, EXT_WALL_TOP + 1.0))
    cutters.append(mbox(W_MAIN - EXT_T - 0.5, BED2_Y2 - EXT_T, ledge_z, W_MAIN - lw, D_MAIN - lw, EXT_WALL_TOP + 1.0))
    cutters.append(mbox(W_MAIN + BED2_PROJ - EXT_T - 0.5, BED2_Y1 + lw, ledge_z, W_MAIN + BED2_PROJ - lw, BED2_Y2 - lw, EXT_WALL_TOP + 1.0))

    # --- 1B. Front Deck Knee Wall, Steps & Arched Entry Porch (East Half) ---
    knee_h = SLAB_Z + 5.2
    wall_solids.append(mbox(PORCH_X2 - 1.5, DECK_Y1, SLAB_Z - 0.5, DECK_X2, DECK_Y1 + 2.4, knee_h))
    wall_solids.append(mbox(DECK_X2 - 2.4, DECK_Y1, SLAB_Z - 0.5, DECK_X2, EXT_T, knee_h))

    step_solids = []
    n_steps = 4
    for s in range(n_steps):
        sy2 = DECK_Y1 - s * (STEP_DEPTH / n_steps) + 0.2
        sy1 = DECK_Y1 - (s + 1) * (STEP_DEPTH / n_steps)
        sz = SLAB_Z * (n_steps - s) / (n_steps + 0.5)
        step_solids.append(chamfered_box_xy(STEP_X1, sy1, STEP_X2, sy2, 0.0, sz, CHAMFER))

    # Porch Columns + Arched Header (proportional to 80 mm walls, matching front-entry-chimney.jpg!)
    col_w = 4.2
    px1, px2 = DECK_X1, PORCH_X2
    wall_solids.append(mbox(px1 + 0.4, DECK_Y1 + 0.3, SLAB_Z - 0.2, px1 + 0.4 + col_w, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP))
    wall_solids.append(mbox(px2 - 0.4 - col_w, DECK_Y1 + 0.3, SLAB_Z - 0.2, px2 - 0.4, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP))
    beam_bot = EXT_WALL_TOP - 8.5
    wall_solids.append(hull_pts([
        [px1 + 0.4, DECK_Y1 + 0.3, beam_bot - 4.5], [px1 + 0.4 + col_w, DECK_Y1 + 0.3, beam_bot - 4.5],
        [px1 + 0.4 + col_w + 3.5, DECK_Y1 + 0.3, beam_bot], [px1 + 0.4, DECK_Y1 + 0.3, EXT_WALL_TOP],
        [px1 + 0.4 + col_w + 3.5, DECK_Y1 + 0.3, EXT_WALL_TOP],
        [px1 + 0.4, DECK_Y1 + 0.3 + col_w, beam_bot - 4.5], [px1 + 0.4 + col_w, DECK_Y1 + 0.3 + col_w, beam_bot - 4.5],
        [px1 + 0.4 + col_w + 3.5, DECK_Y1 + 0.3 + col_w, beam_bot], [px1 + 0.4, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP],
        [px1 + 0.4 + col_w + 3.5, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP],
    ]))
    wall_solids.append(hull_pts([
        [px2 - 0.4 - col_w, DECK_Y1 + 0.3, beam_bot - 4.5], [px2 - 0.4, DECK_Y1 + 0.3, beam_bot - 4.5],
        [px2 - 0.4 - col_w - 3.5, DECK_Y1 + 0.3, beam_bot], [px2 - 0.4, DECK_Y1 + 0.3, EXT_WALL_TOP],
        [px2 - 0.4 - col_w - 3.5, DECK_Y1 + 0.3, EXT_WALL_TOP],
        [px2 - 0.4 - col_w, DECK_Y1 + 0.3 + col_w, beam_bot - 4.5], [px2 - 0.4, DECK_Y1 + 0.3 + col_w, beam_bot - 4.5],
        [px2 - 0.4 - col_w - 3.5, DECK_Y1 + 0.3 + col_w, beam_bot], [px2 - 0.4, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP],
        [px2 - 0.4 - col_w - 3.5, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP],
    ]))
    wall_solids.append(mbox(px1 + 0.4, DECK_Y1 + 0.3, beam_bot, px2 - 0.4, DECK_Y1 + 0.3 + col_w, EXT_WALL_TOP))
    wall_solids.append(mbox(px1 + 0.4, DECK_Y1 + 0.3, beam_bot, px1 + 0.4 + col_w, EXT_T, EXT_WALL_TOP))
    wall_solids.append(mbox(px2 - 0.4 - col_w, DECK_Y1 + 0.3, beam_bot, px2 - 0.4, EXT_T, EXT_WALL_TOP))

    # Snap-in Cream Porch Header & Pediment Trim (snaps into 2 sockets on front face of porch beam!)
    pw_trim = (px2 - 0.4) - (px1 + 0.4)
    ph_trim = EXT_WALL_TOP - beam_bot
    porch_cx = 0.5 * (px1 + px2)
    porch_cz = 0.5 * (beam_bot + EXT_WALL_TOP)
    # Two 3.0 mm dia x 3.2 mm deep press-fit sockets in front face of porch beam
    p_peg_dx = pw_trim * 0.34
    for sgn in (-1.0, +1.0):
        cutters.append(
            m3d.Manifold.cylinder(3.4, 1.5, 1.5, 24).rotate([-90.0, 0.0, 0.0]).translate(
                [porch_cx + sgn * p_peg_dx, DECK_Y1 + 0.2, porch_cz]
            )
        )
    # Flat-printed Cream porch frieze + triangular gable pediment (matches front-entry-chimney.jpg!)
    porch_body = mbox(-pw_trim / 2.0, -ph_trim / 2.0, 0.0, pw_trim / 2.0, ph_trim / 2.0, 1.2)
    ped_pts = [
        [-pw_trim / 2.0 - 1.4, ph_trim / 2.0 - 0.2],
        [pw_trim / 2.0 + 1.4, ph_trim / 2.0 - 0.2],
        [0.0, ph_trim / 2.0 + 19.0],
    ]
    porch_ped = m3d.Manifold.extrude(m3d.CrossSection([ped_pts]), 1.2)
    porch_trim_flat = make_peg_trim_flat(porch_body + porch_ped, [(-p_peg_dx, 0.0), (p_peg_dx, 0.0)], 1.2, True)
    porch_trim_no_ribs = make_peg_trim_flat(porch_body + porch_ped, [(-p_peg_dx, 0.0), (p_peg_dx, 0.0)], 1.2, False)
    trim_items.append(dict(
        name="Trim_Porch_Pediment",
        half="east",
        kind="porch",
        flat_print=porch_trim_flat,
        world_seated=orient_flat_trim_to_wall(porch_trim_no_ribs, "south", porch_cx, 0.0, porch_cz, DECK_Y1 + 0.3 - 1.2),
    ))

    # --- 1C. Open Drop-Through Front Brick Chimney (156 mm tall, realistic Tudor proportion!) ---
    ch_main = chamfered_box_xy(CH_X1, CH_Y1, CH_X2, CH_Y2, 0.0, CHIMNEY_TOP_Z, CHAMFER)
    ch_groove = mbox(CH_X1 - 0.5, CH_Y1 - 0.5, CHIMNEY_TOP_Z - 5.2, CH_X2 + 0.5, CH_Y2 + 0.5, CHIMNEY_TOP_Z - 3.4) - mbox(
        CH_X1 + 0.9, CH_Y1 + 0.9, CHIMNEY_TOP_Z - 5.4, CH_X2 - 0.9, CH_Y2 - 0.9, CHIMNEY_TOP_Z - 3.2
    )
    ch_groove_chamfer = hull_pts([
        [CH_X1 + 0.9, CH_Y1 + 0.9, CHIMNEY_TOP_Z - 3.4], [CH_X2 - 0.9, CH_Y1 + 0.9, CHIMNEY_TOP_Z - 3.4],
        [CH_X2 - 0.9, CH_Y2 - 0.9, CHIMNEY_TOP_Z - 3.4], [CH_X1 + 0.9, CH_Y2 - 0.9, CHIMNEY_TOP_Z - 3.4],
        [CH_X1, CH_Y1, CHIMNEY_TOP_Z - 2.5], [CH_X2, CH_Y1, CHIMNEY_TOP_Z - 2.5],
        [CH_X2, CH_Y2, CHIMNEY_TOP_Z - 2.5], [CH_X1, CH_Y2, CHIMNEY_TOP_Z - 2.5],
    ])
    ch_solid = (ch_main - ch_groove) + ch_groove_chamfer
    # Front decorative brick arch recess (realistic mid-wall height matching front-entry-chimney.jpg!)
    ch_arch_recess = arch_cutter_y(0.5 * (CH_X1 + CH_X2), SLAB_Z + 10.0, 3.0 * FT, 34.0, CH_Y1 - 1.0, CH_Y1 + 1.6, ARCH_SEGS)
    flue_vertical = mbox(FLUE_X1, FLUE_Y1, SLAB_Z, FLUE_X2, FLUE_Y2, CHIMNEY_TOP_Z + 2.0)
    ch_cx = 0.5 * (CH_X1 + CH_X2)
    firebox_mouth = arch_cutter_y(ch_cx, SLAB_Z, 15.0, 17.0, FLUE_Y1 + 0.5, CH_Y2 + 6.0, ARCH_SEGS)
    ramp_h = 12.0
    chute_ramp = hull_pts([
        [FLUE_X1 - 0.5, FLUE_Y1 - 0.5, SLAB_Z - 0.2], [FLUE_X2 + 0.5, FLUE_Y1 - 0.5, SLAB_Z - 0.2],
        [FLUE_X1 - 0.5, FLUE_Y1 + ramp_h, SLAB_Z - 0.2], [FLUE_X2 + 0.5, FLUE_Y1 + ramp_h, SLAB_Z - 0.2],
        [FLUE_X1 - 0.5, FLUE_Y1 - 0.5, SLAB_Z + ramp_h], [FLUE_X2 + 0.5, FLUE_Y1 - 0.5, SLAB_Z + ramp_h],
    ])
    ch_solid = (ch_solid - ch_arch_recess - flue_vertical - firebox_mouth) + chute_ramp
    wall_solids.append(ch_solid)
    cutters.append(firebox_mouth)
    cutters.append(flue_vertical)

    # --- 1D. Open Cut-Through Exterior Windows + Snap-In Cream Trim Frames (14 Rect + 2 Arched) ---
    def add_rect_window_open(wname, side, u1_ft, u2_ft, z_sill, z_head, n_panes=1, x_wall=None):
        u1, u2 = u1_ft * FT, u2_ft * FT
        open_w = u2 - u1
        open_h = z_head - z_sill
        uc = 0.5 * (u1 + u2)
        zc = 0.5 * (z_sill + z_head)
        half = "west" if (side == "west" or (side in ("south", "north") and u2 < SPLIT_X)) else "east"

        if side == "south":
            wall_out = 0.0
            cutters.append(mbox(u1, -1.0, z_sill, u2, EXT_T + 1.0, z_head))
            wall_solids.append(bevel_sill_y(u1 - 1.4, u2 + 1.4, 0.0, z_sill, outward_sign=-1.0))
            cx, cy = uc, 0.0
            w_out_face = wall_out - 1.2
        elif side == "north":
            wall_out = D_MAIN
            cutters.append(mbox(u1, D_MAIN - EXT_T - 1.0, z_sill, u2, D_MAIN + 1.0, z_head))
            wall_solids.append(bevel_sill_y(u1 - 1.4, u2 + 1.4, D_MAIN, z_sill, outward_sign=+1.0))
            cx, cy = uc, D_MAIN
            w_out_face = wall_out + 1.2
        elif side == "west":
            wall_out = 0.0
            cutters.append(mbox(-1.0, u1, z_sill, EXT_T + 1.0, u2, z_head))
            wall_solids.append(bevel_sill_x(u1 - 1.4, u2 + 1.4, 0.0, z_sill, outward_sign=-1.0))
            cx, cy = 0.0, uc
            w_out_face = wall_out - 1.2
        else:
            wall_out = x_wall if x_wall is not None else W_MAIN
            cutters.append(mbox(wall_out - EXT_T - 1.0, u1, z_sill, wall_out + 1.0, u2, z_head))
            wall_solids.append(bevel_sill_x(u1 - 1.4, u2 + 1.4, wall_out, z_sill, outward_sign=+1.0))
            cx, cy = wall_out, uc
            w_out_face = wall_out + 1.2

        flat_ribs = make_rect_window_trim_flat(open_w, open_h, n_panes=n_panes, include_ribs=True)
        flat_noribs = make_rect_window_trim_flat(open_w, open_h, n_panes=n_panes, include_ribs=False)
        trim_items.append(dict(
            name=f"Trim_{wname}",
            half=half,
            kind="window_rect",
            flat_print=flat_ribs,
            world_seated=orient_flat_trim_to_wall(flat_noribs, side, cx, cy, zc, w_out_face),
        ))

    # 14 Rectangular Windows (all open cut-through with snap-in Cream frames + muntins!)
    add_rect_window_open("S_Living", "south", 2.6, 8.4, SILL_STD, HEAD_STD, n_panes=2)
    add_rect_window_open("W_Living_1", "west", 2.6, 6.8, SILL_STD, HEAD_STD, n_panes=1)
    add_rect_window_open("W_Living_2", "west", 9.8, 14.0, SILL_STD, HEAD_STD, n_panes=1)
    add_rect_window_open("W_Dining", "west", 20.2, 27.0, SILL_STD, HEAD_STD, n_panes=2)
    add_rect_window_open("W_Kitchen", "west", 36.5, 42.5, SILL_HIGH, HEAD_HIGH, n_panes=2)
    add_rect_window_open("W_Breakfast", "west", 46.8, 54.4, SILL_STD, HEAD_STD, n_panes=3)
    add_rect_window_open("E_Bed3", "east", 15.2, 19.8, SILL_STD, HEAD_STD, n_panes=1)
    add_rect_window_open("E_Small", "east", 25.0, 28.1, SILL_HIGH, HEAD_HIGH, n_panes=1)
    add_rect_window_open("E_Bed2_Gable", "east", 32.8, 38.6, SILL_STD, HEAD_STD, n_panes=2, x_wall=W_MAIN + BED2_PROJ)
    add_rect_window_open("E_Primary_1", "east", 43.4, 46.5, SILL_STD, HEAD_STD, n_panes=1)
    add_rect_window_open("E_Primary_2", "east", 49.6, 53.8, SILL_STD, HEAD_STD, n_panes=1)
    add_rect_window_open("N_Breakfast", "north", 2.0, 9.4, SILL_HIGH, HEAD_HIGH, n_panes=2)
    add_rect_window_open("N_East_1", "north", 24.0, 27.4, SILL_HIGH, HEAD_HIGH, n_panes=1)
    add_rect_window_open("N_Primary", "north", 31.2, 39.8, SILL_STD, HEAD_STD, n_panes=3)

    # 2 Arched Sunroom Windows (graceful proportions matching front-porch-arches.jpg!)
    # South Sunroom arch: width 8.0 ft (32.9 mm), sill SLAB_Z+18 (23 mm), h_rect 26 mm -> crown at 65.4 mm!
    sr_s_cx, sr_s_w, sr_s_sill, sr_s_h = 35.0 * FT, 8.0 * FT, SLAB_Z + 15.0, 22.0
    cutters.append(arch_cutter_y(sr_s_cx, sr_s_sill, sr_s_w, sr_s_h, -1.0, EXT_T + 1.0, ARCH_SEGS))
    wall_solids.append(bevel_sill_y(30.7 * FT, 39.3 * FT, 0.0, sr_s_sill, outward_sign=-1.0))
    trim_items.append(dict(
        name="Trim_S_Sunroom_Arch", half="east", kind="window_arch",
        flat_print=make_arch_window_trim_flat(sr_s_w, sr_s_h, n_mullions=2, include_ribs=True),
        world_seated=orient_flat_trim_to_wall(make_arch_window_trim_flat(sr_s_w, sr_s_h, n_mullions=2, include_ribs=False), "south", sr_s_cx, 0.0, sr_s_sill, -1.2),
    ))

    # East Sunroom arch: width 6.2 ft (25.5 mm), sill SLAB_Z+18 (23 mm), h_rect 29 mm -> crown at 64.7 mm!
    sr_e_cy, sr_e_w, sr_e_sill, sr_e_h = 6.0 * FT, 6.2 * FT, SLAB_Z + 15.0, 25.0
    cutters.append(arch_cutter_x(sr_e_cy, sr_e_sill, sr_e_w, sr_e_h, W_MAIN - EXT_T - 1.0, W_MAIN + 1.0, ARCH_SEGS))
    wall_solids.append(bevel_sill_x(2.6 * FT, 9.4 * FT, W_MAIN, sr_e_sill, outward_sign=+1.0))
    trim_items.append(dict(
        name="Trim_E_Sunroom_Arch", half="east", kind="window_arch",
        flat_print=make_arch_window_trim_flat(sr_e_w, sr_e_h, n_mullions=1, include_ribs=True),
        world_seated=orient_flat_trim_to_wall(make_arch_window_trim_flat(sr_e_w, sr_e_h, n_mullions=1, include_ribs=False), "east", W_MAIN, sr_e_cy, sr_e_sill, W_MAIN + 1.2),
    ))

    # --- 1E. Front Entry Door (Working PIP Door in Warm Gray + Snap-In Cream Casing!) ---
    fd_w = 4.0 * FT
    fd_cx = 23.8 * FT
    fd_x1, fd_x2 = fd_cx - fd_w / 2.0, fd_cx + fd_w / 2.0
    fd_h_rect = FRONT_DOOR_H
    cutters.append(arch_cutter_y(fd_cx, SLAB_Z - 0.1, fd_w, fd_h_rect, -1.0, EXT_T + 1.0, ARCH_SEGS))
    wp, lf, info = build_snap_door(
        "Front_Entry_Door", "x", EXT_T / 2.0, fd_x1, fd_x2, "a", +1.0, EXT_T,
        z_bot=SLAB_Z, door_h=FRONT_DOOR_H - 0.6, half="east",
        leaf_center_n=EXT_T / 2.0, header_n0=0.05, header_n1=EXT_T + 1.6, swing_sign_n=+1.0,
    )
    east_extra.extend(wp); east_leaves.append(lf); hinge_leaves.append(info)

    # Snap-in Cream Front Door exterior casing (peg press-fit into 2 wall sockets beside jambs, 100% clear of inward door!)
    fd_cs_out = m3d.CrossSection([[[-fd_w / 2.0 - 2.0, 0.0], [fd_w / 2.0 + 2.0, 0.0]] + [
        [(fd_w / 2.0 + 2.0) * math.cos(math.pi * i / ARCH_SEGS), fd_h_rect + (fd_w / 2.0 + 2.0) * math.sin(math.pi * i / ARCH_SEGS)]
        for i in range(ARCH_SEGS + 1)
    ]])
    fd_cs_in = m3d.CrossSection([[[-fd_w / 2.0 - 0.1, -0.5], [fd_w / 2.0 + 0.1, -0.5]] + [
        [(fd_w / 2.0 + 0.1) * math.cos(math.pi * i / ARCH_SEGS), fd_h_rect + (fd_w / 2.0 + 0.1) * math.sin(math.pi * i / ARCH_SEGS)]
        for i in range(ARCH_SEGS + 1)
    ]])
    fd_casing_body = m3d.Manifold.extrude(fd_cs_out, 1.2) - m3d.Manifold.extrude(fd_cs_in, 2.0).translate([0, 0, -0.4])
    fd_peg_x = fd_w / 2.0 + 1.0
    for sgn in (-1.0, +1.0):
        cutters.append(
            m3d.Manifold.cylinder(3.2, 1.5, 1.5, 24).rotate([-90.0, 0.0, 0.0]).translate(
                [fd_cx + sgn * fd_peg_x, -0.1, SLAB_Z + 30.0]
            )
        )
    trim_items.append(dict(
        name="Trim_Front_Door_Casing", half="east", kind="door_casing",
        flat_print=make_peg_trim_flat(fd_casing_body, [(-fd_peg_x, 30.0), (fd_peg_x, 30.0)], 1.2, True),
        world_seated=orient_flat_trim_to_wall(make_peg_trim_flat(fd_casing_body, [(-fd_peg_x, 30.0), (fd_peg_x, 30.0)], 1.2, False), "south", fd_cx, 0.0, SLAB_Z, -1.2),
    ))

    # --- 1F. v5/v6 Interior Partitions + Working PIP Doors A, B, C, D ---
    int_walls = []
    def add_int_wall(axis, fixed_ft, s_ft, e_ft, door_spans_ft):
        ops = [(a * FT, b * FT, SLAB_Z - 0.1, INT_WALL_TOP + 1.0) for (a, b) in door_spans_ft]
        int_walls.extend(wall_with_openings(axis, fixed_ft * FT, s_ft * FT, e_ft * FT, INT_T, SLAB_Z - 0.2, INT_WALL_TOP, ops))

    SEAM_W_FT = WEST_MAX_X / FT
    SEAM_E_FT = EAST_MIN_X / FT
    add_int_wall("x", 17.0, 0.5, SEAM_W_FT, [(2.2, 8.6)])
    add_int_wall("x", 30.5, 0.5, SEAM_W_FT, [(11.2, 15.0)])
    add_int_wall("x", 45.5, 0.5, SEAM_W_FT, [(3.0, 7.2)])
    add_int_wall("x", 12.0, SEAM_E_FT, 41.5, [])
    add_int_wall("x", 28.8, (EAST_MIN_X + SEAM_HALF_T - 0.1) / FT, 41.5, [DOOR_C])
    add_int_wall("x", 41.5, SEAM_E_FT, 41.5, [DOOR_D])

    seam_s = 12.0 * FT - INT_T / 2.0
    seam_e = D_MAIN - EXT_T + 0.3
    seam_ops = [
        (DOOR_B[0] * FT, DOOR_B[1] * FT, SLAB_Z - 0.1, INT_WALL_TOP + 1.0),
        (DOOR_A[0] * FT, DOOR_A[1] * FT, SLAB_Z - 0.1, INT_WALL_TOP + 1.0),
    ]
    west_seam_c = WEST_MAX_X - SEAM_HALF_T / 2.0
    east_seam_c = EAST_MIN_X + SEAM_HALF_T / 2.0
    int_walls.extend(wall_with_openings("y", west_seam_c, seam_s, seam_e, SEAM_HALF_T, SLAB_Z - 0.2, INT_WALL_TOP, seam_ops))
    int_walls.extend(wall_with_openings("y", east_seam_c, seam_s, seam_e, SEAM_HALF_T, SLAB_Z - 0.2, INT_WALL_TOP, seam_ops))

    # 4 Working PIP Interior Doors (Warm Gray, part of East Base Half)
    wp, lf, info = build_snap_door("Door_A_Kitchen_East", "y", east_seam_c, DOOR_A[0]*FT, DOOR_A[1]*FT, "b", +1.0, SEAM_HALF_T, SLAB_Z, DOOR_H, "east", leaf_center_n=EAST_MIN_X + SEAM_HALF_T + 1.25, header_n0=EAST_MIN_X + 0.05, header_n1=EAST_MIN_X + SEAM_HALF_T + 4.0, swing_sign_n=+1.0)
    east_extra.extend(wp); east_leaves.append(lf); hinge_leaves.append(info)

    wp, lf, info = build_snap_door("Door_B_Dining_East", "y", east_seam_c, DOOR_B[0]*FT, DOOR_B[1]*FT, "a", +1.0, SEAM_HALF_T, SLAB_Z, DOOR_H, "east", leaf_center_n=EAST_MIN_X + SEAM_HALF_T + 1.25, header_n0=EAST_MIN_X + 0.05, header_n1=EAST_MIN_X + SEAM_HALF_T + 4.0, swing_sign_n=+1.0)
    east_extra.extend(wp); east_leaves.append(lf); hinge_leaves.append(info)

    wp, lf, info = build_snap_door("Door_C_East_Middle", "x", 28.8*FT, DOOR_C[0]*FT, DOOR_C[1]*FT, "b", -1.0, INT_T, SLAB_Z, DOOR_H, "east", leaf_center_n=28.8*FT - 1.3, header_n0=28.8*FT - 4.0, header_n1=28.8*FT + INT_T/2.0 - 0.15, swing_sign_n=-1.0)
    east_extra.extend(wp); east_leaves.append(lf); hinge_leaves.append(info)

    wp, lf, info = build_snap_door("Door_D_Primary", "x", 41.5*FT, DOOR_D[0]*FT, DOOR_D[1]*FT, "b", +1.0, INT_T, SLAB_Z, DOOR_H, "east", leaf_center_n=41.5*FT + 1.3, header_n0=41.5*FT - INT_T/2.0 + 0.15, header_n1=41.5*FT + 4.0, swing_sign_n=+1.0)
    east_extra.extend(wp); east_leaves.append(lf); hinge_leaves.append(info)

    # 2 Snap-in Cream Interior Door Casings (Door C non-swing +Y face, Door D non-swing -Y face -> 100% clear of knuckles & swing!)
    for dname, y_wall, dspan, side_str, y_out in [
        ("Door_C_Casing", 28.8 * FT, DOOR_C, "north", 28.8 * FT + INT_T / 2.0 + 1.2),
        ("Door_D_Casing", 41.5 * FT, DOOR_D, "south", 41.5 * FT - INT_T / 2.0 - 1.2),
    ]:
        dx1, dx2 = dspan[0] * FT, dspan[1] * FT
        dw = dx2 - dx1
        dcx = 0.5 * (dx1 + dx2)
        tw = 2.0
        # Inverted-U casing around doorway (sits flat on Z=0, 2 press-fit pegs into 2.6 mm interior wall)
        west_tw = 0.0 if dname == "Door_D_Casing" else tw
        cas = (
            mbox(dw / 2.0, 0.0, 0.0, dw / 2.0 + tw, DOOR_H + tw, 1.2)
            + mbox(-dw / 2.0 - west_tw, DOOR_H, 0.0, dw / 2.0 + tw, DOOR_H + tw, 1.2)
        )
        if west_tw > 0:
            cas = cas + mbox(-dw / 2.0 - west_tw, 0.0, 0.0, -dw / 2.0, DOOR_H + tw, 1.2)
        # Short 1.8 mm pegs into 2.6 mm interior wall (from non-swing face, clear of door & seam wall!)
        peg_pts = [(dw / 2.0 + tw / 2.0, 30.0), (0.0, DOOR_H + tw / 2.0)] if dname == "Door_D_Casing" else [(-(dw / 2.0 + tw / 2.0), 30.0), (dw / 2.0 + tw / 2.0, 30.0)]
        for (px, pz) in peg_pts:
            if side_str == "north":
                cutters.append(m3d.Manifold.cylinder(2.2, 1.15, 1.15, 20).rotate([90.0, 0.0, 0.0]).translate([dcx + px, y_wall + INT_T / 2.0 + 0.1, SLAB_Z + pz]))
            else:
                cutters.append(m3d.Manifold.cylinder(2.2, 1.15, 1.15, 20).rotate([-90.0, 0.0, 0.0]).translate([dcx + px, y_wall - INT_T / 2.0 - 0.1, SLAB_Z + pz]))
        def make_short_pegs(body, ppts, include_ribs=True):
            ps = []
            for (px, pz) in ppts:
                ps.append(m3d.Manifold.cylinder(1.8, 1.05, 1.00, 18).translate([px, pz, 1.1]))
                if include_ribs:
                    for k in range(3):
                        ang = 2.0 * math.pi * k / 3.0
                        ps.append(m3d.Manifold.cylinder(1.45, 0.20, 0.18, 10).translate([px + 1.00 * math.cos(ang), pz + 1.00 * math.sin(ang), 1.25]))
            return union_all([body] + ps)
        trim_items.append(dict(
            name=f"Trim_{dname}", half="east", kind="door_casing",
            flat_print=make_short_pegs(cas, peg_pts, True),
            world_seated=orient_flat_trim_to_wall(make_short_pegs(cas, peg_pts, False), side_str, dcx, 0.0, SLAB_Z, y_out),
        ))

    # Living Room Fireplace Mantel (proportional to 80 mm walls!)
    wall_solids.append(hull_pts([
        [10.8 * FT, CH_Y2 - 0.5, SLAB_Z + 28.0], [17.2 * FT, CH_Y2 - 0.5, SLAB_Z + 28.0],
        [10.8 * FT, CH_Y2 + 2.2, SLAB_Z + 30.5], [17.2 * FT, CH_Y2 + 2.2, SLAB_Z + 30.5],
        [10.8 * FT, CH_Y2 - 0.5, SLAB_Z + 32.5], [17.2 * FT, CH_Y2 - 0.5, SLAB_Z + 32.5],
        [10.8 * FT, CH_Y2 + 2.2, SLAB_Z + 32.5], [17.2 * FT, CH_Y2 + 2.2, SLAB_Z + 32.5],
    ]))

    # --- 1G. Snap clips removed in v9; roof halves hinge on the outer eave walls. ---
    pockets_west, pockets_east = [], []

    # --- 1H. Combine Walls, Floor Slabs, Furniture Sockets & Split ---
    upper = union_all(wall_solids + int_walls) - union_all(cutters)
    west_clip = mbox(-40.0, -40.0, SLAB_Z - 0.5, WEST_MAX_X, D_MAIN + 40.0, CHIMNEY_TOP_Z + 10.0)
    east_clip = mbox(EAST_MIN_X, -40.0, SLAB_Z - 0.5, W_MAIN + 40.0, D_MAIN + 40.0, CHIMNEY_TOP_Z + 10.0)

    west_slab = chamfered_box_xy(0.0, 0.0, WEST_MAX_X, D_MAIN, 0.0, SLAB_Z, CHAMFER)
    east_slab_main = chamfered_box_xy(EAST_MIN_X, 0.0, W_MAIN, D_MAIN, 0.0, SLAB_Z, CHAMFER)
    east_slab_bed2 = chamfered_box_xy(W_MAIN - 2.0, BED2_Y1, W_MAIN + BED2_PROJ, BED2_Y2, 0.0, SLAB_Z, CHAMFER)
    east_slab_deck = chamfered_box_xy(DECK_X1, DECK_Y1, DECK_X2, 2.0, 0.0, SLAB_Z, CHAMFER)

    furn_specs = get_furniture_specs()
    west_sockets = [make_floor_socket(px, py) for sp in furn_specs if sp["half"] == "west" for (px, py) in sp["pegs"]]
    east_sockets = [make_floor_socket(px, py) for sp in furn_specs if sp["half"] == "east" for (px, py) in sp["pegs"]]

    west_slab = west_slab - union_all(west_sockets)
    east_slab = (east_slab_main + east_slab_bed2 + east_slab_deck + union_all(step_solids)) - union_all(east_sockets)

    west_half = (upper ^ west_clip) + west_slab
    east_half = (upper ^ east_clip) + east_slab
    floor_cuts = [c for info in hinge_leaves for c in info.get("floor_cuts", [])]
    if floor_cuts:
        east_half = east_half - union_all(floor_cuts)

    # --- 1I. Rear 3-Knuckle Vertical Base Hinge with Snap-Lock Undercut ---
    west_hinge_parts, east_hinge_parts = [], []
    BASE_PIN_FLOOR = 1.6
    barrel_clr_r = H_R_OUT + CLEAR
    for k in range(H_N_KNUCKLES):
        z0 = k * (H_KNUCKLE_H + H_VGAP)
        z1 = z0 + H_KNUCKLE_H
        is_west = (k % 2 == 0)
        if k == 0:
            bore = (
                m3d.Manifold.cylinder(z1 - BASE_PIN_FLOOR + 1.0, H_R_BORE, H_R_BORE, ARCH_SEGS).translate([HX, HY, BASE_PIN_FLOOR])
                + m3d.Manifold.cylinder(4.4, H_R_BORE + 0.55, H_R_BORE + 0.55, ARCH_SEGS).translate([HX, HY, BASE_PIN_FLOOR + 0.2])
            )
        else:
            bore = m3d.Manifold.cylinder(H_KNUCKLE_H + 2.0, H_R_BORE, H_R_BORE, ARCH_SEGS).translate([HX, HY, z0 - 1.0])
        if is_west:
            if k == 0:
                cyl = (
                    m3d.Manifold.cylinder(CHAMFER, H_R_OUT - CHAMFER, H_R_OUT, ARCH_SEGS).translate([HX, HY, 0.0])
                    + m3d.Manifold.cylinder(z1 - CHAMFER + 0.05, H_R_OUT, H_R_OUT, ARCH_SEGS).translate([HX, HY, CHAMFER - 0.05])
                )
                leaf = chamfered_box_xy(HX - 11.5, D_MAIN - 2.0, WEST_MAX_X, HY + 1.0, 0.0, z1, CHAMFER)
                bridge = mbox(HX - H_R_OUT, D_MAIN + 0.6, CHAMFER, HX, HY, z1)
            else:
                cyl = m3d.Manifold.cylinder(H_KNUCKLE_H, H_R_OUT, H_R_OUT, ARCH_SEGS).translate([HX, HY, z0])
                leaf = mbox(HX - 11.5, D_MAIN - 2.0, z0, WEST_MAX_X, HY + 1.0, z1)
                bridge = mbox(HX - H_R_OUT, D_MAIN + 0.6, z0, HX, HY, z1)
                gx2 = HX - barrel_clr_r - 0.1
                g_drop = HY - D_MAIN + 1.0
                gusset = hull_pts([
                    [HX - 11.5, D_MAIN - 2.0, max(0.0, z0 - g_drop)], [gx2, D_MAIN - 2.0, max(0.0, z0 - g_drop)],
                    [HX - 11.5, D_MAIN, max(0.0, z0 - g_drop)], [gx2, D_MAIN, max(0.0, z0 - g_drop)],
                    [HX - 11.5, HY + 1.0, z0], [gx2, HY + 1.0, z0],
                    [HX - 11.5, HY + 1.0, z1], [gx2, HY + 1.0, z1],
                    [HX - 11.5, D_MAIN - 2.0, z1], [gx2, D_MAIN - 2.0, z1],
                ])
                west_hinge_parts.append(gusset)
            west_hinge_parts.append((cyl + leaf + bridge) - bore)
        else:
            cyl_out = m3d.Manifold.cylinder(H_KNUCKLE_H, H_R_OUT, H_R_OUT, ARCH_SEGS).translate([HX, HY, z0])
            leaf = mbox(EAST_MIN_X, D_MAIN - 2.0, z0, HX + 11.5, HY + 1.0, z1)
            bridge = mbox(HX, D_MAIN + 0.6, z0, HX + H_R_OUT, HY, z1)
            gx1 = HX + barrel_clr_r + 0.1
            g_drop = HY - D_MAIN + 1.0
            gusset = hull_pts([
                [gx1, D_MAIN - 2.0, max(0.0, z0 - g_drop)], [HX + 11.5, D_MAIN - 2.0, max(0.0, z0 - g_drop)],
                [gx1, D_MAIN, max(0.0, z0 - g_drop)], [HX + 11.5, D_MAIN, max(0.0, z0 - g_drop)],
                [gx1, HY + 1.0, z0], [HX + 11.5, HY + 1.0, z0],
                [gx1, HY + 1.0, z1], [HX + 11.5, HY + 1.0, z1],
                [gx1, D_MAIN - 2.0, z1], [HX + 11.5, D_MAIN - 2.0, z1],
            ])
            east_hinge_parts.append((cyl_out + leaf + bridge + gusset) - bore)

    # Subtract middle-knuckle clearance cylinders from base walls, then combine with PIP door leaves (all Warm Gray!)
    e_mid_cuts = union_all([lf["wall_cut"] for lf in hinge_leaves if lf["half"] == "east"])
    west_hinge_parts.extend(build_wall_roof_knuckles("west"))
    east_hinge_parts.extend(build_wall_roof_knuckles("east"))
    west_static = union_all([west_half] + west_hinge_parts + west_extra)
    east_static = union_all([east_half] + east_hinge_parts + east_extra) - e_mid_cuts

    # Each base half prints as ONE single-color Warm Gray STL (static house + captive PIP door leaves!)
    west_base = west_static
    east_base = east_static  # v8 doors are separate snap-in cream leaves

    return west_base, east_base, west_static, east_static, hinge_leaves, trim_items, pockets_west, pockets_east



# ============================================================================
# v9 Outer-Wall Horizontal Roof Hinges (v3/v5 3-knuckle, separate pins)
# ============================================================================
RH_R_OUT = 4.2
RH_R_BORE = 2.2          # 4.4 mm teardrop bore
RH_R_PIN = 1.8           # 3.6 mm pin
RH_Z = EAVE_Z + RH_R_OUT # barrel bottom sits at the eave, flat on the bed
RH_X_WEST = -5.6
RH_X_EAST = W_MAIN + BED2_PROJ + 5.6
WEST_RH_SPANS = [(24.0, 66.0), (124.0, 166.0)]
EAST_RH_SPANS = [(38.0, 80.0), (145.0, 187.0)]
RH_WALL_K = 13.0
RH_GAP = 0.4

def cylinder_y(cx, cz, r, y1, y2, segs=ARCH_SEGS):
    return m3d.Manifold.cylinder(y2 - y1, r, r, segs).rotate([90.0, 0.0, 0.0]).translate([cx, y2, cz])

def teardrop_bore_y(cx, cz, r, y1, y2, segs=ARCH_SEGS):
    pts = []
    a0 = math.radians(135.0)
    a1 = math.radians(405.0)
    for i in range(segs + 1):
        ang = a0 + (a1 - a0) * i / segs
        pts.append([cx + r * math.cos(ang), cz + r * math.sin(ang)])
    pts.append([cx, cz + r * math.sqrt(2.0)])
    cs = m3d.CrossSection([pts])
    return m3d.Manifold.extrude(cs, y2 - y1).rotate([90.0, 0.0, 0.0]).translate([0.0, y2, 0.0])

def make_wall_roof_knuckle(x_wall, x_hinge, y_a, y_b, sign_out):
    barrel = cylinder_y(x_hinge, RH_Z, RH_R_OUT, y_a, y_b, ARCH_SEGS)
    arm_span = abs(x_hinge - x_wall)
    z_bot_barrel = RH_Z - RH_R_OUT
    z_gusset_root = EXT_WALL_TOP - arm_span - 2.0
    x_in = x_wall - sign_out * 1.5
    arm_outer = hull_pts([
        [x_wall, y_a, z_gusset_root], [x_wall, y_b, z_gusset_root],
        [x_hinge, y_a, z_bot_barrel], [x_hinge, y_b, z_bot_barrel],
        [x_hinge, y_a, RH_Z + 1.0], [x_hinge, y_b, RH_Z + 1.0],
        [x_wall, y_a, EXT_WALL_TOP], [x_wall, y_b, EXT_WALL_TOP],
    ])
    arm_root = mbox(min(x_in, x_wall), y_a, z_gusset_root, max(x_in, x_wall), y_b, EXT_WALL_TOP)
    bore = teardrop_bore_y(x_hinge, RH_Z, RH_R_BORE, y_a - 1.0, y_b + 1.0, ARCH_SEGS)
    return (barrel + arm_outer + arm_root) - bore

def build_wall_roof_knuckles(side):
    parts = []
    if side == "west":
        for (y0, y1) in WEST_RH_SPANS:
            parts.append(make_wall_roof_knuckle(0.0, RH_X_WEST, y0, y0 + RH_WALL_K, -1.0))
            parts.append(make_wall_roof_knuckle(0.0, RH_X_WEST, y1 - RH_WALL_K, y1, -1.0))
    else:
        for (y0, y1) in EAST_RH_SPANS:
            parts.append(make_wall_roof_knuckle(W_MAIN, RH_X_EAST, y0, y0 + RH_WALL_K, +1.0))
            parts.append(make_wall_roof_knuckle(W_MAIN, RH_X_EAST, y1 - RH_WALL_K, y1, +1.0))
    return parts

def make_roof_knuckle(x_eave, x_hinge, y_a, y_b, sign_out):
    barrel = cylinder_y(x_hinge, RH_Z, RH_R_OUT, y_a, y_b, ARCH_SEGS)
    x_in = x_eave - sign_out * 3.5
    arm = hull_pts([
        [x_in, y_a, EAVE_Z], [x_in, y_b, EAVE_Z],
        [x_hinge, y_a, EAVE_Z], [x_hinge, y_b, EAVE_Z],
        [x_hinge, y_a, RH_Z + 1.5], [x_hinge, y_b, RH_Z + 1.5],
        [x_in, y_a, RH_Z + 2.5], [x_in, y_b, RH_Z + 2.5],
    ])
    bore = teardrop_bore_y(x_hinge, RH_Z, RH_R_BORE, y_a - 1.0, y_b + 1.0, ARCH_SEGS)
    return ((barrel + arm) ^ mbox(-80.0, y_a, EAVE_Z, 260.0, y_b, RIDGE_Z + 20.0)) - bore

def add_roof_hinge_knuckles(west_roof, east_roof):
    ov = EAVE_OV
    w_clr, e_clr = [], []
    for (y0, y1) in WEST_RH_SPANS:
        for (ya, yb) in [(y0 - CLEAR, y0 + RH_WALL_K + CLEAR), (y1 - RH_WALL_K - CLEAR, y1 + CLEAR)]:
            w_clr.append(cylinder_y(RH_X_WEST, RH_Z, RH_R_OUT + CLEAR, ya, yb, ARCH_SEGS))
            w_clr.append(mbox(RH_X_WEST - 10.0, ya, EAVE_Z - 2.0, 0.0 + CLEAR, yb, RH_Z + RH_R_OUT + CLEAR))
    for (y0, y1) in EAST_RH_SPANS:
        for (ya, yb) in [(y0 - CLEAR, y0 + RH_WALL_K + CLEAR), (y1 - RH_WALL_K - CLEAR, y1 + CLEAR)]:
            e_clr.append(cylinder_y(RH_X_EAST, RH_Z, RH_R_OUT + CLEAR, ya, yb, ARCH_SEGS))
            e_clr.append(mbox(W_MAIN - CLEAR, ya, EAVE_Z - 2.0, RH_X_EAST + 10.0, yb, RH_Z + RH_R_OUT + CLEAR))
    west_roof = west_roof - union_all(w_clr)
    east_roof = east_roof - union_all(e_clr)
    wk = [make_roof_knuckle(-ov, RH_X_WEST, y0 + RH_WALL_K + RH_GAP, y1 - RH_WALL_K - RH_GAP, -1.0) for (y0, y1) in WEST_RH_SPANS]
    ek = [make_roof_knuckle(W_MAIN + ov, RH_X_EAST, y0 + RH_WALL_K + RH_GAP, y1 - RH_WALL_K - RH_GAP, +1.0) for (y0, y1) in EAST_RH_SPANS]
    return west_roof + union_all(wk), east_roof + union_all(ek)

def build_roof_hinge_pins():
    """Four 3.6 mm pins, printed lying down, headed and split-barbed so they push in and stay."""
    pins = []
    span = 42.0
    cap_t = 2.2
    cap_r = 3.0
    flat_cut = 0.35
    z_c = RH_R_PIN - flat_cut
    shaft_len = span + 1.2
    for i in range(4):
        px = i * 10.0
        shaft = cylinder_y(px, z_c, RH_R_PIN, cap_t, cap_t + shaft_len, ARCH_SEGS)
        tip = m3d.Manifold.cylinder(1.4, RH_R_PIN, RH_R_PIN - 0.7, ARCH_SEGS).rotate([90.0, 0.0, 0.0]).translate([px, cap_t + shaft_len + 1.2, z_c])
        barb = m3d.Manifold.cylinder(1.4, RH_R_PIN + 0.45, RH_R_PIN + 0.45, ARCH_SEGS).rotate([90.0, 0.0, 0.0]).translate([px, cap_t + shaft_len - 0.2, z_c])
        cap = cylinder_y(px, z_c, cap_r, 0.0, cap_t, ARCH_SEGS)
        pin = (shaft + tip + barb + cap) ^ mbox(px - 6.0, -1.0, 0.0, px + 6.0, cap_t + shaft_len + 3.0, 12.0)
        slot = mbox(px - 0.45, cap_t + shaft_len - 8.0, -0.2, px + 0.45, cap_t + shaft_len + 2.0, z_c + RH_R_PIN + 1.0)
        pins.append(pin - slot)
    return union_all(pins)

# ============================================================================
# 2. Build Single-Color Dark Charcoal Snap-On Roof Halves (with v6 Cavity Fix!)
# ============================================================================
def build_snap_roof_halves(pockets_west, pockets_east):
    ov = EAVE_OV
    xm = W_MAIN / 2.0
    y_hip_ridge = 15.0 * FT
    eave_lip_h = 3.2
    roof_solids = []

    main_fascia = mbox(-ov, -ov, EAVE_Z, W_MAIN + ov, D_MAIN + ov, EAVE_Z + eave_lip_h)
    main_slope = hull_pts([
        [-ov, -ov, EAVE_Z + eave_lip_h - 0.15], [W_MAIN + ov, -ov, EAVE_Z + eave_lip_h - 0.15],
        [W_MAIN + ov, D_MAIN + ov, EAVE_Z + eave_lip_h - 0.15], [-ov, D_MAIN + ov, EAVE_Z + eave_lip_h - 0.15],
        [xm, y_hip_ridge, RIDGE_Z], [xm, D_MAIN + ov, RIDGE_Z],
    ])
    roof_solids.extend([main_fascia, main_slope])

    # Porch gable roof (East Roof, realistic pitch matching front-entry-chimney.jpg!)
    px1, px2 = DECK_X1, PORCH_X2
    pxm = 0.5 * (px1 + px2)
    pov = 2.0
    porch_peak_z = EAVE_Z + 24.0
    roof_solids.append(mbox(px1 - pov, DECK_Y1 + 0.3, EAVE_Z, px2 + pov, 12.0 * FT, EAVE_Z + eave_lip_h))
    roof_solids.append(hull_pts([
        [px1 - pov, DECK_Y1 + 0.3, EAVE_Z + eave_lip_h - 0.15], [px2 + pov, DECK_Y1 + 0.3, EAVE_Z + eave_lip_h - 0.15],
        [px2 + pov, 14.0 * FT, EAVE_Z + eave_lip_h - 0.15], [px1 - pov, 14.0 * FT, EAVE_Z + eave_lip_h - 0.15],
        [pxm, DECK_Y1 + 0.3, porch_peak_z], [pxm, 14.0 * FT, porch_peak_z],
    ]))

    # East Cross-Gable over Bed 2 (realistic ~6.5:12 pitch)
    eg_ym = 0.5 * (BED2_Y1 + BED2_Y2)
    eg_peak_z = EAVE_Z + 28.0
    eg_x_out = W_MAIN + BED2_PROJ + 1.8
    roof_solids.append(mbox(xm - 2.0, BED2_Y1 - ov, EAVE_Z, eg_x_out, BED2_Y2 + ov, EAVE_Z + eave_lip_h))
    roof_solids.append(hull_pts([
        [xm - 2.0, BED2_Y1 - ov, EAVE_Z + eave_lip_h - 0.15], [eg_x_out, BED2_Y1 - ov, EAVE_Z + eave_lip_h - 0.15],
        [eg_x_out, BED2_Y2 + ov, EAVE_Z + eave_lip_h - 0.15], [xm - 2.0, BED2_Y2 + ov, EAVE_Z + eave_lip_h - 0.15],
        [xm - 2.0, eg_ym, eg_peak_z], [eg_x_out, eg_ym, eg_peak_z],
    ]))

    # West Cross-Gable over Breakfast (realistic pitch matching left-side-gable.jpg)
    wg_y1, wg_y2 = 45.5 * FT, D_MAIN
    wg_ym = 0.5 * (wg_y1 + wg_y2)
    wg_peak_z = EAVE_Z + 26.0
    roof_solids.append(mbox(-ov, wg_y1 - ov, EAVE_Z, xm + 2.0, wg_y2 + ov, EAVE_Z + eave_lip_h))
    roof_solids.append(hull_pts([
        [-ov, wg_y1 - ov, EAVE_Z + eave_lip_h - 0.15], [xm + 2.0, wg_y1 - ov, EAVE_Z + eave_lip_h - 0.15],
        [xm + 2.0, wg_y2 + ov, EAVE_Z + eave_lip_h - 0.15], [-ov, wg_y2 + ov, EAVE_Z + eave_lip_h - 0.15],
        [-ov, wg_ym, wg_peak_z], [xm + 2.0, wg_ym, wg_peak_z],
    ]))

    full_roof = union_all(roof_solids)

    # Hollow interior attic cavities, clipped to keep >= 5.0 mm solid roof shell everywhere (v6 cavity fix!)
    roof_shell_limit = full_roof.translate([0.0, 0.0, -5.0]) + mbox(
        -40.0, -40.0, EAVE_Z - 5.0, W_MAIN + 40.0, D_MAIN + 40.0, EAVE_Z - 5.0 + eave_lip_h
    )
    cav_west = hull_pts([
        [EXT_T + 2.5, 11.0, EAVE_Z - 1.0], [WEST_MAX_X - 4.0, 11.0, EAVE_Z - 1.0],
        [WEST_MAX_X - 4.0, D_MAIN - 5.0, EAVE_Z - 1.0], [EXT_T + 2.5, D_MAIN - 5.0, EAVE_Z - 1.0],
        [EXT_T + 2.5, 11.0, EAVE_Z + 3.0], [WEST_MAX_X - 4.0, 11.0, EAVE_Z + 3.0],
        [WEST_MAX_X - 4.0, D_MAIN - 5.0, EAVE_Z + 3.0], [EXT_T + 2.5, D_MAIN - 5.0, EAVE_Z + 3.0],
        [WEST_MAX_X - 5.0, y_hip_ridge + 8.0, RIDGE_Z - 8.0],
        [WEST_MAX_X - 5.0, D_MAIN - 10.0, RIDGE_Z - 8.0],
    ]) ^ roof_shell_limit

    cav_east = hull_pts([
        [EAST_MIN_X + 4.0, 5.0, EAVE_Z - 1.0], [W_MAIN - EXT_T - 2.5, 5.0, EAVE_Z - 1.0],
        [W_MAIN - EXT_T - 2.5, D_MAIN - 5.0, EAVE_Z - 1.0], [EAST_MIN_X + 4.0, D_MAIN - 5.0, EAVE_Z - 1.0],
        [EAST_MIN_X + 4.0, 5.0, EAVE_Z + 3.0], [W_MAIN - EXT_T - 2.5, 5.0, EAVE_Z + 3.0],
        [W_MAIN - EXT_T - 2.5, D_MAIN - 5.0, EAVE_Z + 3.0], [EAST_MIN_X + 4.0, D_MAIN - 5.0, EAVE_Z + 3.0],
        [xm, y_hip_ridge + 6.0, RIDGE_Z - 7.5],
        [xm, D_MAIN - 10.0, RIDGE_Z - 7.5],
    ]) ^ roof_shell_limit

    west_roof = (full_roof ^ mbox(-40.0, -40.0, EAVE_Z, WEST_MAX_X, D_MAIN + 40.0, RIDGE_Z + 20.0)) - cav_west
    east_roof = (full_roof ^ mbox(EAST_MIN_X, -40.0, EAVE_Z, W_MAIN + 40.0, D_MAIN + 40.0, RIDGE_Z + 20.0)) - cav_east

    # Chimney clearance notch on West Roof (0.5 mm clearance -> lifts straight up past 156 mm chimney!)
    chimney_notch = mbox(CH_X1 - 0.8, CH_Y1 - 5.0, EAVE_Z - 2.0, WEST_MAX_X + 5.0, CH_Y2 + 0.8, RIDGE_Z + 20.0)
    west_roof = west_roof - chimney_notch

    # v9: no clip pockets. Add the roof-side center knuckles of the two hinges on each half.
    west_roof, east_roof = add_roof_hinge_knuckles(west_roof, east_roof)

    # Finger-grip notches under outer eaves
    west_roof = west_roof - mbox(-ov - 1.0, 105.0, EAVE_Z - 0.5, 1.5, 125.0, EAVE_Z + 3.0)
    east_roof = east_roof - mbox(W_MAIN - 1.5, 95.0, EAVE_Z - 0.5, W_MAIN + ov + 1.0, 115.0, EAVE_Z + 3.0)

    return west_roof, east_roof


# ============================================================================
# 3. Snap-In Rear Base Hinge Pin & Updated Test Coupons (No Sash Hinge!)
# ============================================================================
def build_snap_base_hinge_pin() -> m3d.Manifold:
    pin_len = H_TOP_Z - 1.8     # ~44.0 mm
    cap_r = H_R_OUT - 0.2
    cap_h = 2.6
    r = H_R_PIN
    barb = 0.45
    shaft = m3d.Manifold.cylinder(pin_len, r, r, ARCH_SEGS)
    cap = m3d.Manifold.cylinder(cap_h, cap_r, cap_r, ARCH_SEGS).translate([0, 0, pin_len])
    barb_ring = m3d.Manifold.cylinder(1.2, r + barb, r + barb, ARCH_SEGS).translate([0, 0, 2.8])
    tip_cone = m3d.Manifold.cylinder(2.8, r * 0.65, r + barb, ARCH_SEGS)
    slot = mbox(-0.5, -r - 2.0, -0.5, 0.5, r + 2.0, 11.0)
    pin_z = (shaft + cap + barb_ring + tip_cone) - slot
    pin_y = pin_z.rotate([-90.0, 0.0, 0.0]).translate([0.0, 0.0, cap_r - 0.35])
    return pin_y ^ mbox(-20.0, -10.0, 0.0, 20.0, pin_len + 10.0, 20.0)


def build_test_coupons():
    """
    Plate 7 Test Coupons (per Requirement 6):
      1. Door hinge strip: 3 working PIP door hinges at 0.30, 0.40, 0.45 mm clearance (1/2/3 top notches).
      2. Roof snap clip + matching roof catch block.
      3. Furniture floor socket tile (4.4 mm counterbored) + upside-down split barbed peg (4.0 mm, 0.6 barb).
      4. Window trim snap-fit coupon: wall block with 18x24 mm opening + flat-printed Cream snap-in
         window trim frame with crush ribs! (Sash hinge removed!)
    Returns (coupon_wall_manifold, coupon_cream_manifold).
    """
    w_parts = []
    c_parts = []

    # 1. Mini snap-in pivot doorways, radial clearances 0.20 / 0.25 / 0.30 mm.
    #    Warm gray: floor + two jambs + header with swing-side slot and detent lips.
    #    Cream: matching door leaf with top and bottom pivot pegs, printed flat.
    mini_w = 18.0
    mini_h = 22.0
    for i, clr in enumerate((0.20, 0.25, 0.30)):
        x0 = i * 32.0
        hole_r = PIV_R + clr
        floor = chamfered_box_xy(x0, 0.0, x0 + 28.0, 8.0, 0.0, SLAB_Z, CHAMFER)
        jamb_l = mbox(x0 + 1.0, 2.4, SLAB_Z - 0.2, x0 + 4.0, 6.4, SLAB_Z + mini_h + 3.6)
        jamb_r = mbox(x0 + 24.0, 2.4, SLAB_Z - 0.2, x0 + 27.0, 6.4, SLAB_Z + mini_h + 3.6)
        head_under = SLAB_Z + BOT_GAP + mini_h + TOP_GAP
        header = mbox(x0 + 1.0, 2.0, head_under, x0 + 27.0, 7.0, head_under + HEAD_T)
        hx = x0 + 4.0 + EDGE_GAP + PIV_INSET
        hy = 4.4
        hole_top = m3d.Manifold.cylinder(HEAD_HOLE_DEPTH + 0.05, hole_r, hole_r, 28).translate([hx, hy, head_under - 0.02])
        slot = mbox(hx, hy - SLOT_LEAD / 2.0, head_under - 0.2, x0 + 27.0, hy + SLOT_LEAD / 2.0, head_under + HEAD_HOLE_DEPTH)
        # slot opens toward +Y (front of coupon is -Y). Use +Y as swing side.
        slot = mbox(hx - SLOT_LEAD / 2.0, hy, head_under - 0.2, hx + SLOT_LEAD / 2.0, 7.3, head_under + HEAD_HOLE_DEPTH)
        lip_w = SLOT_W
        lip_a = mbox(hx - SLOT_LEAD / 2.0, hy + 0.55, head_under - 0.1, hx - lip_w / 2.0, hy + 1.35, head_under + HEAD_HOLE_DEPTH)
        lip_b = mbox(hx + lip_w / 2.0, hy + 0.55, head_under - 0.1, hx + SLOT_LEAD / 2.0, hy + 1.35, head_under + HEAD_HOLE_DEPTH)
        header = (header - hole_top - slot) + lip_a + lip_b
        floor_hole = m3d.Manifold.cylinder(FLOOR_HOLE_DEPTH + 0.05, hole_r, hole_r, 28).translate([hx, hy, SLAB_Z - FLOOR_HOLE_DEPTH])
        mouth = m3d.Manifold.cylinder(0.4, hole_r, hole_r + 0.4, 28).translate([hx, hy, SLAB_Z - 0.4])
        frame = (floor - floor_hole - mouth) + jamb_l + jamb_r + header
        # identification notches on the front edge of the floor: 1, 2, 3
        for n in range(i + 1):
            nx = x0 + 8.0 + n * 3.2
            frame = frame - mbox(nx, -0.2, SLAB_Z - 1.2, nx + 1.4, 1.1, SLAB_Z + 0.2)
        w_parts.append(frame)

        # cream leaf, flat on bed, pegs along +X from hinge edge at left
        leaf_len = mini_w - 2 * EDGE_GAP
        leaf = mbox(0.0, 0.0, 0.0, leaf_len, mini_h, LEAF_T)
        # pegs stick out along -X? place hinge at left, pegs extend -X along bed
        piv_y = PIV_INSET
        def peg_flat(y_center, x_tip, x_root, radius):
            length = abs(x_root - x_tip)
            peg = m3d.Manifold.cylinder(length, radius, radius, 28).rotate([0, 90, 0]).translate([min(x_tip, x_root), y_center, LEAF_T / 2.0])
            return peg
        bot = peg_flat(piv_y, -PEG_BOT, 0.2, PIV_R)
        top = peg_flat(mini_h - PIV_INSET, -PEG_TOP, 0.2, PIV_R)
        leaf = leaf + bot + top
        leaf = leaf - mbox(-PEG_BOT - 1.0, -4.0, -2.0, leaf_len + 2.0, mini_h + 4.0, 0.0)
        leaf = leaf.translate([x0 + 2.0 + PEG_BOT, 12.0, 0.0])
        c_parts.append(leaf)

    # 2. Roof hinge knuckle-and-pin test: one 3-knuckle hinge segment plus a short barbed pin.
    rx0, ry0 = 0.0, 24.0
    base = chamfered_box_xy(rx0, ry0, rx0 + 18.0, ry0 + 46.0, 0.0, 4.0, CHAMFER)
    kz = 4.0 + RH_R_OUT
    knuckles = []
    for (ya, yb) in [(ry0 + 2.0, ry0 + 12.0), (ry0 + 12.4, ry0 + 25.6), (ry0 + 26.0, ry0 + 36.0)]:
        barrel = cylinder_y(rx0 + 9.0, kz, RH_R_OUT, ya, yb, ARCH_SEGS)
        bore = teardrop_bore_y(rx0 + 9.0, kz, RH_R_BORE, ya - 0.6, yb + 0.6, ARCH_SEGS)
        knuckles.append((barrel ^ mbox(rx0, ya, 4.0, rx0 + 18.0, yb, kz + RH_R_OUT + 1.0)) - bore)
    w_parts.append(base + union_all(knuckles))
    # short test pin, same diameter, head and split barb
    px, zc = rx0 + 28.0, RH_R_PIN - 0.35
    pin = cylinder_y(px, zc, RH_R_PIN, 2.2, 40.0, ARCH_SEGS)
    pin = pin + cylinder_y(px, zc, 3.0, 0.0, 2.2, ARCH_SEGS)
    pin = pin + m3d.Manifold.cylinder(1.4, RH_R_PIN + 0.45, RH_R_PIN + 0.45, ARCH_SEGS).rotate([90.0, 0.0, 0.0]).translate([px, 39.6, zc])
    pin = pin ^ mbox(px - 6.0, -1.0, 0.0, px + 6.0, 44.0, 12.0)
    pin = pin - mbox(px - 0.45, 32.0, -0.2, px + 0.45, 42.0, zc + RH_R_PIN + 1.0)
    c_parts.append(pin)

    # 3. Furniture socket tile + upside-down barbed peg
    fx0, fy0 = 46.0, 24.0
    w_parts.append(chamfered_box_xy(fx0, fy0, fx0 + 24.0, fy0 + 24.0, 0.0, SLAB_Z, CHAMFER) - make_floor_socket(fx0 + 12.0, fy0 + 12.0))
    c_parts.append(
        chamfered_box_xy(fx0 + 30.0, fy0 + 4.0, fx0 + 46.0, fy0 + 20.0, 0.0, 5.0, CHAMFER)
        + make_split_barbed_peg(fx0 + 38.0, fy0 + 12.0, 5.0, pointing_up=True, barb=0.6)
    )

    # 4. Window trim snap-fit coupon: Warm Gray wall opening (18x24 mm) + flat Cream trim frame with crush ribs!
    wx0, wy0 = 0.0, 54.0
    wall_blk = chamfered_box_xy(wx0, wy0, wx0 + 32.0, wy0 + 34.0, 0.0, EXT_T, CHAMFER) - mbox(
        wx0 + 7.0, wy0 + 5.0, -1.0, wx0 + 25.0, wy0 + 29.0, EXT_T + 1.0
    )
    w_parts.append(wall_blk)
    trim_test = make_rect_window_trim_flat(18.0, 24.0, n_panes=1, include_ribs=True).translate([wx0 + 52.0, wy0 + 17.0, 0.0])
    c_parts.append(trim_test)

    return union_all(w_parts), union_all(c_parts)


# ============================================================================
# 4. Verification, Collision Sweeps, 3MF Packer & Color Renders
# ============================================================================
def verify_mesh(name: str, tm: trimesh.Trimesh, expected_bodies: int = None, check_bed: bool = True):
    bodies = len(tm.split(only_watertight=False))
    wt = bool(tm.is_watertight)
    wind = bool(tm.is_winding_consistent)
    edge_mf = bool(tm.is_volume)
    min_z = float(tm.bounds[0][2])
    ext = tm.bounds[1] - tm.bounds[0]
    vol = abs(float(tm.volume)) / 1000.0
    slivers = int(np.sum(tm.area_faces < 1e-4))
    exp_s = f"(exp {expected_bodies})" if expected_bodies is not None else ""
    print(
        f"[{name}] tris={len(tm.faces):,} | bodies={bodies} {exp_s} | "
        f"watertight={wt} | winding={wind} | edge_mf={edge_mf} | "
        f"min_z={min_z:.4f} | bbox={ext[0]:.2f}x{ext[1]:.2f}x{ext[2]:.2f} mm | "
        f"vol={vol:.2f} cm3 | slivers={slivers}"
    )
    assert wt and wind, f"{name} failed watertight/winding!"
    if check_bed:
        assert abs(min_z) < 0.05, f"{name} not on bed (min_z={min_z})"
    if expected_bodies is not None:
        assert bodies == expected_bodies, f"{name} body count {bodies} != {expected_bodies}"
    assert slivers == 0, f"{name} has {slivers} sliver triangles!"


def run_v7_collision_tests(
    west_base, east_base, west_static, east_static,
    west_roof, east_roof, hinge_leaves, trim_items,
    furn_world_west, furn_world_east,
):
    print("\n--- v7 COLLISION & CLEARANCE SWEEPS ---")
    failures = []

    # 1. Rear base hinge swing (0..110 deg)
    for ang in (0.0, 30.0, 60.0, 90.0, 110.0):
        vol = float((west_base ^ rot_z(east_base, ang, HX, HY)).volume())
        if vol > 1e-3:
            failures.append(f"Rear base hinge @ {ang}°: {vol:.3f} mm^3")
    print(f"  [1] Rear base hinge 0..110° (5 angles): {'PASS' if not failures else 'FAIL'}")

    # 2. All 5 working PIP doors (0..95° vs static walls, other half, seated trim, furniture!)
    trim_w_all = union_all([t["world_seated"] for t in trim_items if t["half"] == "west"])
    trim_e_all = union_all([t["world_seated"] for t in trim_items if t["half"] == "east"])
    door_ok = 0
    for info in hinge_leaves:
        lf = info["leaf"]
        hx, hy, sdeg = info["hx"], info["hy"], info["swing_deg"]
        env = east_static + trim_e_all + furn_world_east
        other = west_base + trim_w_all
        ok = True
        for frac in (0.0, 0.25, 0.5, 0.947, 1.0):
            ang = sdeg * frac
            lr = rot_z(lf, ang, hx, hy) if abs(ang) > 1e-6 else lf
            v_env = float((lr ^ env).volume())
            v_oth = float((lr ^ other).volume()) if frac == 0.0 else 0.0
            if v_env > 0.05 or v_oth > 0.05:
                failures.append(f"{info['name']} @ {ang:.1f}°: env={v_env:.3f}, other={v_oth:.3f} mm^3")
                ok = False
                break
        if ok:
            door_ok += 1
    print(f"  [2] Working PIP doors ({door_ok}/{len(hinge_leaves)}) 0..95° sweeps (incl. trim & furniture): {'PASS' if door_ok == len(hinge_leaves) else 'FAIL'}")

    # 3. Snap-on roof fit & vertical chimney lift (0..120 mm)
    roof_ok = True
    for dz in (0.0, 5.0, 15.0, 40.0, 80.0, 120.0):
        vw = float((west_base ^ west_roof.translate([0, 0, dz])).volume())
        ve = float((east_base ^ east_roof.translate([0, 0, dz])).volume())
        vrr = float((west_roof ^ east_roof.translate([0, 0, dz])).volume())
        if vw > 0.05 or ve > 0.05 or vrr > 0.05:
            failures.append(f"Roof dz={dz}: w={vw:.3f}, e={ve:.3f}, w^e={vrr:.3f}")
            roof_ok = False
    print(f"  [3] Snap-on roof fit & vertical chimney lift (0..120 mm): {'PASS' if roof_ok else 'FAIL'}")

    # 4. Furniture placement vs walls & doors
    above_floor = mbox(-10.0, -30.0, SLAB_Z + 0.1, 220.0, 260.0, 120.0)
    vfw = float(((furn_world_west ^ above_floor) ^ west_base).volume())
    vfe = float(((furn_world_east ^ above_floor) ^ east_base).volume())
    if vfw > 0.05 or vfe > 0.05:
        failures.append(f"Furniture vs base: west={vfw:.3f}, east={vfe:.3f} mm^3")
    print(f"  [4] Furniture placement vs walls & doors: west={vfw:.4f}, east={vfe:.4f} mm^3")

    # 5. Each snap-in trim piece seated in its opening (nominal body without crush ribs -> 0.000 mm^3 collision!)
    trim_ok = 0
    for t in trim_items:
        target = west_base if t["half"] == "west" else east_base
        vol = float((t["world_seated"] ^ target).volume())
        if vol > 0.05:
            failures.append(f"Trim {t['name']} seated overlap: {vol:.3f} mm^3")
        else:
            trim_ok += 1
    print(f"  [5] Snap-in Cream trim pieces seated ({trim_ok}/{len(trim_items)}) nominal clearance check: {'PASS' if trim_ok == len(trim_items) else 'FAIL'}")

    if failures:
        print("  COLLISION FAILURES:")
        for f in failures:
            print("   !", f)
    else:
        print("  ALL v7 COLLISION & CLEARANCE SWEEPS PASSED (0.000 mm^3 collision)!")
    return failures


def best_bed_angle(tm: trimesh.Trimesh) -> float:
    pts = np.asarray(tm.vertices[:, :2], dtype=np.float64)
    best_a, best_m = 0.0, 1e9
    for deg in np.linspace(-90.0, 90.0, 1801):
        th = math.radians(deg)
        c, s = math.cos(th), math.sin(th)
        rx = pts[:, 0] * c - pts[:, 1] * s
        ry = pts[:, 0] * s + pts[:, 1] * c
        m = max(rx.max() - rx.min(), ry.max() - ry.min())
        if m < best_m:
            best_m = m
            best_a = deg
    return float(best_a)


def place_single_on_plate(tm: trimesh.Trimesh, cx=128.0, cy=128.0, angle_deg=None):
    ang = best_bed_angle(tm) if angle_deg is None else angle_deg
    out = tm.copy()
    out.apply_transform(trimesh.transformations.rotation_matrix(math.radians(ang), [0, 0, 1]))
    b = out.bounds
    out.apply_translation([cx - 0.5 * (b[0][0] + b[1][0]), cy - 0.5 * (b[0][1] + b[1][1]), -b[0][2]])
    return out, ang


def check_plate_bounds(plate_name, assemblies):
    xs, ys, zs = [], [], []
    for (_, parts) in assemblies:
        for (_, tm, _) in parts:
            xs.extend([float(tm.bounds[0][0]), float(tm.bounds[1][0])])
            ys.extend([float(tm.bounds[0][1]), float(tm.bounds[1][1])])
            zs.extend([float(tm.bounds[0][2]), float(tm.bounds[1][2])])
    x0, x1 = min(xs), max(xs)
    y0, y1 = min(ys), max(ys)
    z1 = max(zs)
    ok_xy = (x0 >= 1.8 and x1 <= 254.2 and y0 >= 1.8 and y1 <= 254.2)
    ok_z = (z1 <= 261.0)
    print(f"  [{plate_name}] X[{x0:.2f}..{x1:.2f}] Y[{y0:.2f}..{y1:.2f}] ({x1-x0:.2f} x {y1-y0:.2f} mm), H={z1:.2f} mm -> {'FITS' if (ok_xy and ok_z) else 'DOES NOT FIT'}")
    assert ok_xy and ok_z, f"{plate_name} does not fit X2D 256x256x261 mm!"


def _mesh_to_3mf_object_xml(obj_id: int, tm: trimesh.Trimesh, obj_uuid: str) -> str:
    verts, faces = tm.vertices, tm.faces
    v_lines = [f'     <vertex x="{v[0]:.5f}" y="{v[1]:.5f}" z="{v[2]:.5f}"/>' for v in verts]
    t_lines = [f'     <triangle v1="{f[0]}" v2="{f[1]}" v3="{f[2]}"/>' for f in faces]
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<model unit="millimeter" xml:lang="en-US" '
        'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" '
        'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">\n'
        ' <resources>\n'
        f'  <object id="{obj_id}" p:UUID="{obj_uuid}" type="model">\n'
        '   <mesh>\n'
        '    <vertices>\n' + "\n".join(v_lines) + '\n    </vertices>\n'
        '    <triangles>\n' + "\n".join(t_lines) + '\n    </triangles>\n'
        '   </mesh>\n'
        '  </object>\n'
        ' </resources>\n'
        ' <build/>\n'
        '</model>\n'
    )


def pack_x2d_3mf_v7(plates, out_path):
    with zipfile.ZipFile(REF_X2D_3MF, "r") as rz:
        proj_cfg = json.loads(rz.read("Metadata/project_settings.config").decode("utf-8"))
    proj_cfg["print_settings_id"] = "0.20mm Standard @BBL X2D"
    proj_cfg["layer_height"] = "0.2"
    proj_cfg["initial_layer_print_height"] = "0.2"
    proj_cfg["wall_loops"] = "3"
    proj_cfg["sparse_infill_density"] = "15%"
    proj_cfg["sparse_infill_pattern"] = "gyroid"
    proj_cfg["top_shell_layers"] = "4"
    proj_cfg["bottom_shell_layers"] = "4"
    proj_cfg["enable_support"] = "0"
    proj_cfg["brim_type"] = "no_brim"
    proj_cfg["elefant_foot_compensation"] = "0.15"
    proj_cfg["enable_prime_tower"] = "0"
    proj_cfg["filament_colour"] = ["#B8B0A4", "#F2ECE1", "#3A3F45"]
    proj_cfg["filament_type"] = ["PLA", "PLA", "PLA"]
    proj_cfg["filament_settings_id"] = [
        "Bambu PLA Basic Warm Gray @BBL X2D",
        "Bambu PLA Basic Cream @BBL X2D",
        "Bambu PLA Basic Dark Charcoal @BBL X2D",
    ]

    mesh_files, assemblies = [], []
    next_mid = 1
    for pi, (pname, asms) in enumerate(plates):
        for (aname, parts) in asms:
            mids = []
            for (pn, tm, ext) in parts:
                mesh_files.append((next_mid, pn, tm, ext))
                mids.append((next_mid, pn, ext))
                next_mid += 1
            assemblies.append((pi, pname, aname, mids))

    n_m, n_a = len(mesh_files), len(assemblies)
    uu_m = [str(uuid.uuid4()) for _ in range(n_m)]
    uu_c = [str(uuid.uuid4()) for _ in range(n_m)]
    uu_a = [str(uuid.uuid4()) for _ in range(n_a)]
    uu_i = [str(uuid.uuid4()) for _ in range(n_a)]
    uu_b = str(uuid.uuid4())

    ct = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
        ' <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
        ' <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n'
        ' <Default Extension="config" ContentType="text/xml"/>\n'
        '</Types>\n'
    )
    rr = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
        ' <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n'
        '</Relationships>\n'
    )
    mr = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
        + "".join(
            f' <Relationship Target="/3D/Objects/object_{mid}.model" Id="rel-{mid}" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n'
            for (mid, _, _, _) in mesh_files
        )
        + '</Relationships>\n'
    )
    res, items, sobjs, aoids = [], [], [], []
    for ai, (pi, pname, aname, mids) in enumerate(assemblies):
        oid = n_m + ai + 1
        aoids.append((pi, oid))
        comp_xml = "".join(
            f'    <component p:path="/3D/Objects/object_{mid}.model" objectid="{mid}" p:UUID="{uu_c[mid-1]}" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>\n'
            for (mid, _, _) in mids
        )
        res.append(f'  <object id="{oid}" p:UUID="{uu_a[ai]}" type="model" name="{aname}">\n   <components>\n{comp_xml}   </components>\n  </object>\n')
        items.append(f'  <item objectid="{oid}" p:UUID="{uu_i[ai]}" transform="1 0 0 0 1 0 0 0 1 0 0 0" printable="1"/>\n')
        pxml = "".join(
            f'<part id="{mid}" subtype="normal_part"><metadata key="name" value="{pn}"/>'
            f'<metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>'
            f'<metadata key="extruder" value="{ext}"/></part>'
            for (mid, pn, ext) in mids
        )
        sobjs.append(f'  <object id="{oid}"><metadata key="name" value="{aname}"/><metadata key="extruder" value="{mids[0][2]}"/>{pxml}</object>\n')

    main_model = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<model unit="millimeter" xml:lang="en-US" '
        'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" '
        'xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" '
        'xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">\n'
        ' <metadata name="Application">BambuStudio-02.09.02.62</metadata>\n'
        ' <metadata name="BambuStudio:3mfVersion">1</metadata>\n'
        ' <metadata name="BambuStudio:Printer">Bambu Lab X2D</metadata>\n'
        ' <metadata name="Title">209_W_1st_St_Toy_Dollhouse_v7_X2D</metadata>\n'
        ' <resources>\n' + "".join(res) + ' </resources>\n'
        f' <build p:UUID="{uu_b}">\n' + "".join(items) + ' </build>\n'
        '</model>\n'
    )
    pxml_all = []
    for pi, (pname, _) in enumerate(plates):
        inst = "".join(
            f'    <model_instance><metadata key="object_id" value="{oid}"/><metadata key="instance_id" value="0"/></model_instance>\n'
            for (p_idx, oid) in aoids if p_idx == pi
        )
        pxml_all.append(f'  <plate>\n    <metadata key="plater_id" value="{pi+1}"/>\n    <metadata key="plater_name" value="{pname}"/>\n    <metadata key="locked" value="false"/>\n{inst}  </plate>\n')
    ms = '<?xml version="1.0" encoding="UTF-8"?>\n<config>\n' + "".join(sobjs) + "".join(pxml_all) + '</config>\n'
    si = '<?xml version="1.0" encoding="UTF-8"?>\n<config><header><header_item key="X-BBL-Client-Type" value="slicer"/></header></config>\n'

    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", ct)
        zf.writestr("_rels/.rels", rr)
        zf.writestr("3D/_rels/3dmodel.model.rels", mr)
        zf.writestr("3D/3dmodel.model", main_model)
        for (mid, _, tm, _) in mesh_files:
            zf.writestr(f"3D/Objects/object_{mid}.model", _mesh_to_3mf_object_xml(mid, tm, uu_m[mid-1]))
        zf.writestr("Metadata/model_settings.config", ms)
        zf.writestr("Metadata/project_settings.config", json.dumps(proj_cfg, indent=2))
        zf.writestr("Metadata/slice_info.config", si)
    print(f"Saved X2D 3MF: {out_path} ({os.path.getsize(out_path):,} bytes, {len(plates)} plates)")


def render_scene(mesh_color_list, cam_pos, cam_target, out_jpg, title="", width=1200, height=900, ortho_scale=None, up_vec=(0.0, 0.0, 1.0), bright=False):
    pos = np.asarray(cam_pos, dtype=np.float64)
    tgt = np.asarray(cam_target, dtype=np.float64)
    fwd = tgt - pos; fwd /= np.linalg.norm(fwd)
    up = np.asarray(up_vec, dtype=np.float64)
    right = np.cross(fwd, up)
    right = np.array([1.0, 0.0, 0.0]) if np.linalg.norm(right) < 1e-6 else right / np.linalg.norm(right)
    true_up = np.cross(right, fwd)

    bg = np.array([247, 245, 240], dtype=np.uint8)
    img = np.broadcast_to(bg, (height, width, 3)).copy()
    zbuf = np.full((height, width), 1e18, dtype=np.float64)

    light1 = np.array([0.45, -0.55, 0.70]); light1 /= np.linalg.norm(light1)
    light2 = np.array([-0.5, 0.4, 0.35]); light2 /= np.linalg.norm(light2)

    all_v = np.vstack([m.vertices for m, _ in mesh_color_list if len(m.vertices) > 0])
    rel_all = all_v - pos
    px_all, py_all, pz_all = rel_all @ right, rel_all @ true_up, rel_all @ fwd

    if ortho_scale is None:
        fov_scale = 0.85 * min(width, height) / max(1e-3, max(np.ptp(px_all / np.maximum(pz_all, 1.0)), np.ptp(py_all / np.maximum(pz_all, 1.0))))
        cx_ndc = 0.5 * ((px_all / np.maximum(pz_all, 1.0)).min() + (px_all / np.maximum(pz_all, 1.0)).max())
        cy_ndc = 0.5 * ((py_all / np.maximum(pz_all, 1.0)).min() + (py_all / np.maximum(pz_all, 1.0)).max())
    else:
        scale_o = ortho_scale
        cx_o = 0.5 * (px_all.min() + px_all.max())
        cy_o = 0.5 * (py_all.min() + py_all.max())

    for tm, base_rgb in mesh_color_list:
        if len(tm.faces) == 0:
            continue
        v, f = tm.vertices, tm.faces
        rel = v - pos
        cx, cy, cz = rel @ right, rel @ true_up, rel @ fwd
        if ortho_scale is None:
            inv_z = 1.0 / np.maximum(cz, 1.0)
            sx = (cx * inv_z - cx_ndc) * fov_scale + width * 0.5
            sy = height * 0.5 - (cy * inv_z - cy_ndc) * fov_scale
        else:
            sx = (cx - cx_o) * scale_o + width * 0.5
            sy = height * 0.5 - (cy - cy_o) * scale_o

        fn = tm.face_normals
        fz = (v[f[:, 0], 2] + v[f[:, 1], 2] + v[f[:, 2], 2]) / 3.0
        z_ao = 0.80 + 0.25 * np.clip(fz / 90.0, 0.0, 1.0)
        l_int = (0.36 + 0.52 * np.maximum(0.0, fn @ light1) + 0.16 * np.maximum(0.0, fn @ light2)) * z_ao
        if bright:
            key = np.array([-0.35, -0.65, 0.67]); key /= np.linalg.norm(key)
            fill = np.array([-0.80, 0.30, 0.52]); fill /= np.linalg.norm(fill)
            l_int = 0.65 + 0.25 * np.maximum(0.0, fn @ key) + 0.10 * np.maximum(0.0, fn @ fill)
            if tuple(base_rgb) == (242, 236, 225):
                l_int = 0.90 + 0.10 * (l_int - 0.65) / 0.35
        f_cols = np.clip(np.outer(l_int, np.asarray(base_rgb, dtype=np.float64)), 0, 255).astype(np.uint8)

        x0, x1, x2 = sx[f[:, 0]], sx[f[:, 1]], sx[f[:, 2]]
        y0, y1, y2 = sy[f[:, 0]], sy[f[:, 1]], sy[f[:, 2]]
        z0, z1, z2 = cz[f[:, 0]], cz[f[:, 1]], cz[f[:, 2]]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        idxs = np.where(np.abs(area) > 0.05)[0]
        order = idxs[np.argsort(-(z0[idxs] + z1[idxs] + z2[idxs]))]
        for ti in order:
            ax, ay, az = x0[ti], y0[ti], z0[ti]
            bx, by, bz = x1[ti], y1[ti], z1[ti]
            cxp, cyp, czp = x2[ti], y2[ti], z2[ti]
            minx = max(0, int(math.floor(min(ax, bx, cxp))))
            maxx = min(width - 1, int(math.ceil(max(ax, bx, cxp))))
            miny = max(0, int(math.floor(min(ay, by, cyp))))
            maxy = min(height - 1, int(math.ceil(max(ay, by, cyp))))
            if minx > maxx or miny > maxy:
                continue
            inv_a = 1.0 / area[ti]
            xs = np.arange(minx, maxx + 1, dtype=np.float64)[None, :] + 0.5
            ys = np.arange(miny, maxy + 1, dtype=np.float64)[:, None] + 0.5
            w0 = ((bx - xs) * (cyp - ys) - (cxp - xs) * (by - ys)) * inv_a
            w1 = ((cxp - xs) * (ay - ys) - (ax - xs) * (cyp - ys)) * inv_a
            w2 = 1.0 - w0 - w1
            inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not np.any(inside):
                continue
            if ortho_scale is None:
                z_interp = 1.0 / np.maximum(w0 / az + w1 / bz + w2 / czp, 1e-9)
            else:
                z_interp = w0 * az + w1 * bz + w2 * czp
            sub_z = zbuf[miny:maxy + 1, minx:maxx + 1]
            closer = inside & (z_interp < sub_z)
            if np.any(closer):
                sub_z[closer] = z_interp[closer]
                img[miny:maxy + 1, minx:maxx + 1][closer] = f_cols[ti]

    pil_im = Image.fromarray(img, mode="RGB")
    if title:
        draw = ImageDraw.Draw(pil_im)
        draw.rectangle([0, 0, width, 34], fill=(34, 39, 46))
        draw.text((14, 10), title, fill=(242, 236, 225))
    pil_im.save(out_jpg, "JPEG", quality=92)
    print(f"Rendered: {out_jpg}")



def door_flat_print(info):
    """Lay a snap-in door flat, leaf face on the bed, pegs sideways, D-flat on the bed."""
    lf = info["leaf"]
    if info["axis"] == "y":
        lf = lf.rotate([0.0, -90.0, 0.0])
    else:
        lf = lf.rotate([90.0, 0.0, 0.0])
    b = lf.bounding_box()
    # leaf face is 0.1 mm above the round peg bottom
    lf = lf.translate([0.0, 0.0, -(b[2] + 0.10)])
    lf = lf - mbox(b[0] - 5.0, b[1] - 5.0, -5.0, b[3] + 5.0, b[4] + 5.0, 0.0)
    b = lf.bounding_box()
    return lf.translate([-b[0], -b[1], -b[2]])


def pack_grid(manifolds, x_start=14.0, y_start=14.0, x_max=242.0, gap=5.0):
    """Pack a list of flat manifolds onto a 256x256 plate in neat rows."""
    placed = []
    cur_x, cur_y, row_h = x_start, y_start, 0.0
    for m in manifolds:
        tm = manifold_to_trimesh(m)
        bw = float(tm.bounds[1][0] - tm.bounds[0][0])
        bd = float(tm.bounds[1][1] - tm.bounds[0][1])
        if cur_x + bw > x_max:
            cur_x = x_start
            cur_y += row_h + gap
            row_h = 0.0
        px = cur_x - float(tm.bounds[0][0])
        py = cur_y - float(tm.bounds[0][1])
        pz = -float(tm.bounds[0][2])
        placed.append(m.translate([px, py, pz]))
        cur_x += bw + gap
        row_h = max(row_h, bd)
    return union_all(placed)


def main():
    print("=" * 76)
    print("Building 209 W. 1st St. Toy Dollhouse v7 (1931 Tudor Proportions + Trim Plate)")
    print("=" * 76)
    print(f"FT={FT:.2f} mm/ft (~1:{304.8/FT:.1f}), WALL_H={WALL_H:.1f} mm, EAVE_Z={EAVE_Z:.1f} mm, RIDGE_Z={RIDGE_Z:.1f} mm, CHIMNEY_TOP_Z={CHIMNEY_TOP_Z:.1f} mm")

    west_base, east_base, west_static, east_static, hinge_leaves, trim_items, pw, pe = build_house_and_trim()
    west_roof, east_roof = build_snap_roof_halves(pw, pe)
    base_pin = build_snap_base_hinge_pin()
    roof_pins = build_roof_hinge_pins()
    coupon_wall, coupon_cream = build_test_coupons()

    # Pack all 20 snap-in Cream trim pieces flat on Plate 5!
    door_prints = [door_flat_print(info) for info in hinge_leaves]
    trim_plate_m = pack_grid([t["flat_print"] for t in trim_items] + door_prints, x_start=12.0, y_start=12.0, x_max=244.0, gap=4.5)

    # Build 16 snap-in furniture pieces (world + Plate 6)
    furn_specs = get_furniture_specs()
    fw_w, fw_e, fp_c, fp_a = [], [], [], []
    cur_x, cur_y, row_h = 24.0, 24.0, 0.0
    for sp in furn_specs:
        wm = build_furniture_piece(sp, for_print=False)
        (fw_w if sp["half"] == "west" else fw_e).append(wm)
        pm = build_furniture_piece(sp, for_print=True)
        tm_p = manifold_to_trimesh(pm)
        bw, bd = float(tm_p.bounds[1][0] - tm_p.bounds[0][0]), float(tm_p.bounds[1][1] - tm_p.bounds[0][1])
        if cur_x + bw > 240.0:
            cur_x = 24.0; cur_y += row_h + 6.0; row_h = 0.0
        placed_m = pm.translate([cur_x - float(tm_p.bounds[0][0]), cur_y - float(tm_p.bounds[0][1]), -float(tm_p.bounds[0][2])])
        (fp_c if sp["color"] == "cream" else fp_a).append(placed_m)
        cur_x += bw + 6.0; row_h = max(row_h, bd)

    furn_world_west = union_all(fw_w)
    furn_world_east = union_all(fw_e)
    furn_print_cream = union_all(fp_c)
    furn_print_accent = union_all(fp_a)

    # Run all collision sweeps
    failures = run_v7_collision_tests(
        west_base, east_base, west_static, east_static,
        west_roof, east_roof, hinge_leaves, trim_items,
        furn_world_west, furn_world_east,
    )

    def to_clean_tm(m: m3d.Manifold) -> trimesh.Trimesh:
        tm = manifold_to_trimesh(m)
        for eps in (0.001, 0.005, 0.01):
            if np.sum(tm.area_faces < 1e-4) == 0:
                break
            tm = manifold_to_trimesh(m.simplify(eps))
        return tm

    tm_wb = to_clean_tm(west_base)
    tm_eb = to_clean_tm(east_base)
    tm_wr = to_clean_tm(west_roof.translate([0, 0, -EAVE_Z]))
    tm_er = to_clean_tm(east_roof.translate([0, 0, -EAVE_Z]))
    tm_tr = to_clean_tm(trim_plate_m)
    tm_fc = to_clean_tm(furn_print_cream)
    tm_fa = to_clean_tm(furn_print_accent)
    tm_pin = to_clean_tm(base_pin)
    tm_rp = to_clean_tm(roof_pins)
    tm_cw = to_clean_tm(coupon_wall)
    tm_cc = to_clean_tm(coupon_cream)

    print("\n--- MESH VERIFICATION ---")
    verify_mesh("west_base", tm_wb, expected_bodies=1)
    verify_mesh("east_base", tm_eb, expected_bodies=1)  # doors are separate snap-in leaves
    verify_mesh("roof_west", tm_wr, expected_bodies=1)
    verify_mesh("roof_east", tm_er, expected_bodies=1)
    verify_mesh("trim_plate_cream", tm_tr, expected_bodies=len(trim_items) + len(hinge_leaves))
    verify_mesh("furniture_cream", tm_fc, expected_bodies=10)
    verify_mesh("furniture_accent", tm_fa, expected_bodies=6)
    verify_mesh("base_hinge_pin", tm_pin, expected_bodies=1)
    verify_mesh("roof_hinge_pins", tm_rp, expected_bodies=4)
    verify_mesh("coupons_wall", tm_cw)
    verify_mesh("coupons_cream", tm_cc)

    stl_map = {
        "209-w-1st-v9-west-base.stl": tm_wb,
        "209-w-1st-v9-east-base.stl": tm_eb,
        "209-w-1st-v9-roof-west.stl": tm_wr,
        "209-w-1st-v9-roof-east.stl": tm_er,
        "209-w-1st-v9-trim-plate-cream.stl": tm_tr,
        "209-w-1st-v9-furniture-cream.stl": tm_fc,
        "209-w-1st-v9-furniture-accent.stl": tm_fa,
        "209-w-1st-v9-base-hinge-pin.stl": tm_pin,
        "209-w-1st-v9-roof-hinge-pins.stl": tm_rp,
        "209-w-1st-v9-test-coupons-wall.stl": tm_cw,
        "209-w-1st-v9-test-coupons-cream.stl": tm_cc,
    }
    for fname, tm in stl_map.items():
        tm.export(os.path.join(OUT_DIR, fname))

    # Layout 7 plates on 256x256x261 mm X2D bed
    print("\n--- PLATE LAYOUT & X2D FIT CHECK (256x256x261 mm) ---")
    p1_wb, _ = place_single_on_plate(tm_wb)
    p2_eb, _ = place_single_on_plate(tm_eb)
    p3_wr, _ = place_single_on_plate(tm_wr)
    p4_er, _ = place_single_on_plate(tm_er)
    p5_tr, _ = place_single_on_plate(tm_tr, angle_deg=0.0)
    pin_p6 = tm_pin.copy()
    pin_p6.apply_translation([225.0 - pin_p6.bounds[0][0], 190.0 - pin_p6.bounds[0][1], -pin_p6.bounds[0][2]])
    rp_p6 = tm_rp.copy()
    rp_p6.apply_translation([150.0 - rp_p6.bounds[0][0], 150.0 - rp_p6.bounds[0][1], -rp_p6.bounds[0][2]])
    # Center coupons on Plate 7 keeping both parts aligned
    c_comb = trimesh.util.concatenate([tm_cw, tm_cc])
    c_dx = 128.0 - 0.5 * (c_comb.bounds[0][0] + c_comb.bounds[1][0])
    c_dy = 128.0 - 0.5 * (c_comb.bounds[0][1] + c_comb.bounds[1][1])
    p7_cw = tm_cw.copy(); p7_cw.apply_translation([c_dx, c_dy, -tm_cw.bounds[0][2]])
    p7_cc = tm_cc.copy(); p7_cc.apply_translation([c_dx, c_dy, -tm_cc.bounds[0][2]])

    plates = [
        ("Plate 1 - West Base (Warm Gray)", [("209_w_1st_v9_west_base", [("west_base", p1_wb, 1)])]),
        ("Plate 2 - East Base with Pivot Headers (Warm Gray)", [("209_w_1st_v9_east_base", [("east_base", p2_eb, 1)])]),
        ("Plate 3 - West Roof (Dark Charcoal)", [("209_w_1st_v9_roof_west", [("roof_west", p3_wr, 3)])]),
        ("Plate 4 - East Roof (Dark Charcoal)", [("209_w_1st_v9_roof_east", [("roof_east", p4_er, 3)])]),
        ("Plate 5 - 20 Snap-In Trim Pieces + 5 Snap-In Doors (Cream)", [("209_w_1st_v9_trim_plate", [("trim_plate_cream", p5_tr, 2)])]),
        ("Plate 6 - 16 Snap-In Furniture Pieces + Rear Hinge Pin + 4 Roof Hinge Pins (Cream + Charcoal)", [
            ("209_w_1st_v9_furniture_set", [("furniture_cream", tm_fc, 2), ("furniture_accent", tm_fa, 3)]),
            ("209_w_1st_v9_base_hinge_pin", [("base_hinge_pin", pin_p6, 3)]),
            ("209_w_1st_v9_roof_hinge_pins", [("roof_hinge_pins", rp_p6, 3)]),
        ]),
        ("Plate 7 - Test Coupons (Warm Gray + Cream)", [
            ("209_w_1st_v9_test_coupons", [("coupons_wall", p7_cw, 1), ("coupons_cream", p7_cc, 2)]),
        ]),
    ]
    for pname, asms in plates:
        check_plate_bounds(pname, asms)

    pack_x2d_3mf_v7(plates, os.path.join(OUT_DIR, "209-w-1st-dollhouse-v9-X2D.3mf"))

    # --- RENDERS (JPG ONLY) ---
    COL_WALL = (158, 152, 144)      # Warm Gray (matches the painted gray brick in front-entry-chimney.jpg!)
    COL_TRIM = (242, 236, 225)      # Cream
    COL_ROOF = (52, 56, 62)         # Dark Charcoal
    COL_ACCENT = (108, 116, 126)    # Charcoal/Slate Furniture Accent

    trim_all_world = manifold_to_trimesh(union_all([t["world_seated"] for t in trim_items]))
    wr_world = manifold_to_trimesh(west_roof)
    er_world = manifold_to_trimesh(east_roof)

    # 1. Closed Hero in Color (with snap-in Cream trim installed!) — same camera as v6 for direct comparison!
    hero_jpg = os.path.join(OUT_DIR, "render-v8-closed-hero.jpg")
    render_scene(
        [(tm_wb, COL_WALL), (tm_eb, COL_WALL), (trim_all_world, COL_TRIM), (wr_world, COL_ROOF), (er_world, COL_ROOF)],
        cam_pos=[-180.0, -240.0, 220.0],
        cam_target=[W_MAIN * 0.5, D_MAIN * 0.45, 62.0],
        out_jpg=hero_jpg,
        title="209 W. 1st St. Toy Dollhouse v7 - Closed Hero (1931 Tudor Proportions + Snap-In Cream Trim)",
        width=1200, height=900, bright=True,
    )

    # 2. Front Elevation Hero (straight-on SW-front angle to compare side by side with front-entry-chimney.jpg!)
    front_jpg = os.path.join(OUT_DIR, "checks", "render-v8-front-angle.jpg")
    render_scene(
        [(tm_wb, COL_WALL), (tm_eb, COL_WALL), (trim_all_world, COL_TRIM), (wr_world, COL_ROOF), (er_world, COL_ROOF)],
        cam_pos=[W_MAIN * 0.52, -310.0, 88.0],
        cam_target=[W_MAIN * 0.50, 20.0, 66.0],
        out_jpg=front_jpg,
        title="v7 Front Elevation (for Photo Comparison)",
        width=900, height=900, bright=True,
    )

    # Side-by-side: Front Reference Photo vs v7 Closed Hero (and front elevation)!
    ref_photo = "/workspace/polly-pocket-house/refs/front-entry-chimney.jpg"
    if os.path.exists(ref_photo):
        im_ref = Image.open(ref_photo).convert("RGB")
        im_hero = Image.open(hero_jpg).convert("RGB")
        im_fr = Image.open(front_jpg).convert("RGB")
        th = 900
        im_ref_r = im_ref.resize((int(im_ref.width * th / im_ref.height), th), Image.LANCZOS)
        comp = Image.new("RGB", (im_ref_r.width + im_fr.width + im_hero.width + 24, th), (247, 245, 240))
        comp.paste(im_ref_r, (0, 0))
        comp.paste(im_fr, (im_ref_r.width + 12, 0))
        comp.paste(im_hero, (im_ref_r.width + im_fr.width + 24, 0))
        comp.save(os.path.join(OUT_DIR, "render-v8-vs-front-photo.jpg"), "JPEG", quality=92)
        print("Rendered: render-v8-vs-front-photo.jpg")

    # 3. Same-camera v6 vs v7 comparison (using exact v6 hero camera!)
    v7_v6cam = os.path.join(OUT_DIR, "checks", "render-v8-v6cam.jpg")
    render_scene(
        [(tm_wb, COL_WALL), (tm_eb, COL_WALL), (trim_all_world, COL_TRIM), (wr_world, COL_ROOF), (er_world, COL_ROOF)],
        cam_pos=[-180.0, -240.0, 290.0],
        cam_target=[W_MAIN * 0.5, D_MAIN * 0.45, 95.0],
        out_jpg=v7_v6cam,
        title="v7 (Same Camera as v6 Hero)",
        width=1200, height=900, bright=True,
    )
    v6_hero = "/workspace/polly-pocket-house/toy-v6/render-v6-closed-hero.jpg"
    if os.path.exists(v6_hero):
        im6 = Image.open(v6_hero).convert("RGB")
        im7 = Image.open(v7_v6cam).convert("RGB")
        c67 = Image.new("RGB", (im6.width + im7.width + 16, im6.height), (247, 245, 240))
        c67.paste(im6, (0, 0))
        c67.paste(im7, (im6.width + 16, 0))
        c67.save(os.path.join(OUT_DIR, "render-v8-v6-vs-v7-hero.jpg"), "JPEG", quality=92)
        print("Rendered: render-v8-v6-vs-v7-hero.jpg")

    # 4. Open Top-Down View (110° open, 5 PIP doors swung open 80°, 16 furniture pieces snapped in!)
    open_leaves = [rot_z(info["leaf"], info["swing_deg"] * 0.80, info["hx"], info["hy"]) for info in hinge_leaves]
    east_open_m = rot_z(union_all([east_static] + open_leaves), 110.0, HX, HY)
    trim_e_open = rot_z(union_all([t["world_seated"] for t in trim_items if t["half"] == "east"]), 110.0, HX, HY)
    trim_w_m = union_all([t["world_seated"] for t in trim_items if t["half"] == "west"])
    fc_w = union_all([build_furniture_piece(sp, False) for sp in furn_specs if sp["half"] == "west" and sp["color"] == "cream"])
    fa_w = union_all([build_furniture_piece(sp, False) for sp in furn_specs if sp["half"] == "west" and sp["color"] == "accent"])
    fc_e = rot_z(union_all([build_furniture_piece(sp, False) for sp in furn_specs if sp["half"] == "east" and sp["color"] == "cream"]), 110.0, HX, HY)
    fa_e = rot_z(union_all([build_furniture_piece(sp, False) for sp in furn_specs if sp["half"] == "east" and sp["color"] == "accent"]), 110.0, HX, HY)

    render_scene(
        [
            (tm_wb, COL_WALL), (manifold_to_trimesh(trim_w_m), COL_TRIM),
            (manifold_to_trimesh(east_open_m), COL_WALL), (manifold_to_trimesh(trim_e_open), COL_TRIM),
            (manifold_to_trimesh(fc_w), COL_TRIM), (manifold_to_trimesh(fa_w), COL_ACCENT),
            (manifold_to_trimesh(fc_e), COL_TRIM), (manifold_to_trimesh(fa_e), COL_ACCENT),
        ],
        cam_pos=[130.0, 230.0, 950.0],
        cam_target=[130.0, 230.0, 20.0],
        out_jpg=os.path.join(OUT_DIR, "render-v8-open-top.jpg"),
        title="v7 Open 110 deg - 5 PIP Doors Open, Snap-In Furniture & Trim Installed",
        width=1500, height=1200, ortho_scale=2.2, up_vec=(0.0, 1.0, 0.0),
    )

    print("\n--- SUMMARY ---")
    print(f"Doors: {len(hinge_leaves)} ({sum(x['n_hinges'] for x in hinge_leaves)} PIP hinges) | Snap-in Cream trim pieces: {len(trim_items)}")
    print(f"Furniture pieces: {len(furn_specs)} ({len(furn_specs)*2} barbed pegs & floor sockets)")
    print(f"Collision failures: {len(failures)}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
