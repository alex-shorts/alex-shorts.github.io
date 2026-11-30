// Charging station, parametric rebuild. All sizes in mm.
// part: 0 base, 1 lid, 2 small divider, 3 short (3") divider, 4 mid (3.5") divider,
//       5-6 drawers left/right, 8 base + drawers as one print-in-place job, 9 assembled preview
part = 9;

L      = 250;      // outside length: fits the X2D's 256 mm bed; the tablet overhangs both ends
D      = 152.4;    // outside depth (6")
R      = 15;       // outside corner radius
wall   = 4.5;      // matches the printed v13 base; 3.2 is fine for a fresh base but changes lid/divider/drawer sizes
floor_t = 4.5;
cavity = 38.1;     // clear height under the lid (1-1/2")
lid_t  = 7;
lid_gap = 0.3;     // lid-to-wall clearance per side

seat_z = floor_t + cavity;          // lid rests here
top_z  = seat_z + lid_t;            // front/end wall top, flush with the lid
back_z = top_z + 12;                // backrest height
ease_len = 15;                      // backrest sweeps down this far before each front corner

flute_r     = 3;
flute_depth = 1.2;
flute_pitch = 7.5;
flute_z0    = 10;                   // lowest flute centre; the groove ends flute_r lower
flute_gap   = flute_z0;             // same distance below the wall top, so the margins match

slot_w     = 6.2;
slot_depth = 5;
slot_end   = 4;                     // slots stop this far from the lid ends
front_gap  = 15;                    // lid lip behind the back-most slot, clear of the back-edge cable cutouts
zone_w     = 34.7;                  // clear space between neighbouring dividers

cord_r = 10;  cord_z = 25;                     // U notch in the back wall for the power cord
cable_notch   = [8, 10];                       // edge cutouts: cable slides in from the side
wire_hole     = [14, 8.5];                     // centre holes: a USB-C plug passes through
wire_inset    = 32;                            // edge cutouts sit this far from the lid corners

divider_t   = 5;
tongue_t    = 6;
tongue_h    = slot_depth;    // thicker foot stays hidden inside the lid slot
divider_r   = 12;
small_h     = 114.3;
mid_h       = 88.9;    // 3.5"
short_h     = 76.2;

$fn = 48;

// ---------- outline helpers ----------
module rrect(l, d, r) translate([r, r]) offset(r = r) square([l - 2 * r, d - 2 * r]);
module footprint() rrect(L, D, R);
module inner()     translate([wall, wall]) rrect(L - 2 * wall, D - 2 * wall, R - wall);

lid_l = L - 2 * wall - 2 * lid_gap;
lid_d = D - 2 * wall - 2 * lid_gap;
// Dividers pushed as far toward the U-notch wall as the lid lip allows, evenly spaced.
slot_y   = [for (i = [0 : 2]) lid_d - front_gap - slot_w - (2 - i) * (slot_w + zone_w)];  // from the lid's back edge
zone_mid = [for (i = [0 : 1]) slot_y[i] + slot_w + zone_w / 2];                          // zones between dividers
// ---------- perimeter path (outer surface), starting at the back-left tangent ----------
Lb = L - 2 * R;  Le = D - 2 * R;  A = PI * R / 2;
P  = 2 * Lb + 2 * Le + 4 * A;

function arc(c, a) = [c[0] + R * cos(a), c[1] + R * sin(a), cos(a), sin(a)];
// [x, y, nx, ny] on the outside surface at distance u along the perimeter
function perim(u) =
    let(u = (u % P + P) % P)
    u < Lb                  ? [R + u, 0, 0, -1] :
    u < Lb + A              ? arc([L - R, R], 270 + 90 * (u - Lb) / A) :
    u < Lb + A + Le         ? [L, R + (u - Lb - A), 1, 0] :
    u < Lb + 2 * A + Le     ? arc([L - R, D - R], 90 * (u - Lb - A - Le) / A) :
    u < 2 * Lb + 2 * A + Le ? [L - R - (u - Lb - 2 * A - Le), D, 0, 1] :
    u < 2 * Lb + 3 * A + Le ? arc([R, D - R], 90 + 90 * (u - 2 * Lb - 2 * A - Le) / A) :
    u < 2 * Lb + 3 * A + 2 * Le ? [0, D - R - (u - 2 * Lb - 3 * A - Le), -1, 0] :
                              arc([R, R], 180 + 90 * (u - 2 * Lb - 3 * A - 2 * Le) / A);

// Wall-top height: backrest on the straight drawer wall only, easing down before the corners.
function top_at(u) =
    let(u = (u % P + P) % P, d = u <= Lb ? min(u, Lb - u) : 0)
    d >= ease_len ? back_z : top_z + (back_z - top_z) * (1 - cos(180 * d / ease_len)) / 2;

// ---------- base ----------
module post(u) {
    p = perim(u);
    h = top_at(u);
    translate([p[0] - p[2] * wall / 2, p[1] - p[3] * wall / 2, 0]) {
        cylinder(r1 = wall / 2 - 1, r2 = wall / 2, h = 1, $fn = 48);
        translate([0, 0, 1]) cylinder(r = wall / 2, h = h - wall / 2 - 1, $fn = 48);
        translate([0, 0, h - wall / 2]) sphere(wall / 2, $fn = 48);
    }
}

wall_step = 2.5;
module walls()
    for (u = [0 : wall_step : P - 0.01]) hull() { post(u); post(min(u + wall_step, P)); }

module floor_slab() linear_extrude(floor_t) offset(delta = -wall / 2) footprint();

// Lid ledge, stepped 45 degrees so it prints without support.
module ledge()
    for (i = [0 : 4]) translate([0, 0, seat_z - 2.5 + i * 0.5])
        linear_extrude(0.5) difference() { inner(); offset(delta = -(i + 1) * 0.5) inner(); }

module flute_at(u, z0 = flute_z0) {
    p = perim(u);
    off = flute_r - flute_depth;
    translate([p[0] + p[2] * off, p[1] + p[3] * off, 0]) hull() {
        translate([0, 0, z0]) sphere(flute_r, $fn = 72);
        translate([0, 0, top_at(u) - flute_gap]) sphere(flute_r, $fn = 72);
    }
}

n_flutes = round(P / flute_pitch);
pitch    = P / n_flutes;
u_first  = (Lb / 2) % pitch;        // a flute sits on the back centre line

// ---------- drawers in the tall wall (y = 0), printed in place ----------
// Each drawer front is cut from the fluted wall with its side seams in flute grooves.
// No floor under the drawers: they print on the bed and slide on the desk.
function flute_x(k) = R + u_first + k * pitch;
k_max      = floor((Lb - u_first) / pitch);
dr_each    = floor((k_max - 4) / 2);                 // flute pitches per drawer
drawer_k   = [[1, 1 + dr_each], [k_max - 1 - dr_each, k_max - 1]];
g          = 0.4;                                    // print-in-place clearance
dr_top     = 34;                                     // flat seam above the drawer front; the wall above bridges on support
dr_depth   = 50.8;                                   // 2" behind the wall
dr_face_h  = dr_top - g;
dr_side_h  = 0.75 * dr_face_h;
dr_wall    = 1.6;
dr_floor   = 1.2;
wing       = 1.2;                                    // 45 deg retention tab along each drawer side
rail_t     = 2;

function dr_x0(i) = flute_x(drawer_k[i][0]);
function dr_x1(i) = flute_x(drawer_k[i][1]);
function dr_cx(i) = (dr_x0(i) + dr_x1(i)) / 2;
function dr_box_w(i) = dr_x1(i) - dr_x0(i) - 2 * g - 2 * wing;
function rail_in(i) = (dr_x1(i) - dr_x0(i)) / 2 + 0.01;   // rail inner face lines up with the opening edge

// Region under a flat seam, across the wall thickness. A sloped seam locks the drawer in.
module seam_block(x0, x1, top) translate([x0, -3, -1]) cube([x1 - x0, wall + 3.01, top + 1]);

module drawer_opening(i) seam_block(dr_x0(i), dr_x1(i), dr_top);

module bay_floor_cut(i)
    translate([dr_cx(i) - rail_in(i) + 0.05, wall - 0.01, -1]) cube([2 * rail_in(i) - 0.1, dr_depth + g - 0.04, floor_t + 2]);

// Rails with a 45 deg shelf under each drawer's side tab, and a back stop.
// The shelf carries the tab, so a drawer stays in the unit when the unit is lifted off the desk.
// Cross-sections in the x-z plane, measured outward from the drawer centre line.
wing_top = dr_side_h - 0.4;                  // tab sits just below the side top
function rail_profile(i) = let(
    xr = rail_in(i), hb = dr_box_w(i) / 2, lift = g * sqrt(2),
    H = dr_side_h + 2, tip_x = hb + 0.4,
    // wing bottom is z = wing_top - 2*wing + (x - hb); shelf is lift below that, sharp at the tip
    z_tip = wing_top - 2 * wing + (tip_x - hb) - lift,
    z_rail = wing_top - 2 * wing + (xr - hb) - lift
) [
    [xr, 0], [xr + rail_t, 0], [xr + rail_t, H], [xr, H],
    [xr, z_rail], [tip_x, z_tip],             // shelf top, 45 deg, g clear of the tab
    [xr, z_tip - (xr - tip_x)]                // shelf underside, 45 deg back to the rail
];
function wing_profile(i) = let(hb = dr_box_w(i) / 2)
    [[hb - 0.5, wing_top - 2 * wing - 0.5], [hb + wing, wing_top - wing], [hb - 0.5, wing_top + 0.5]];

// Extrude a profile back along the drawer run, starting `from` behind the wall's outer face.
module along_run(from, len) translate([0, from + len, 0]) rotate([90, 0, 0]) linear_extrude(len) children();

module drawer_guides(i) {
    translate([dr_cx(i), 0, 0]) for (m = [0, 1]) mirror([m, 0, 0]) {
        along_run(wall - 0.5, dr_depth + g + 0.5)
            translate([rail_in(i), 0]) square([rail_t, dr_side_h + 2]);
        along_run(wall + g, dr_depth) polygon(rail_profile(i));
    }
    translate([dr_cx(i) - rail_in(i) - rail_t, wall + dr_depth + g, 0])
        cube([2 * (rail_in(i) + rail_t), 2, dr_side_h + 2]);
}

module drawer(i) {
    intersection() {
        fluted_walls();
        seam_block(dr_x0(i) + g, dr_x1(i) - g, dr_face_h);
    }
    translate([dr_cx(i) - dr_box_w(i) / 2, wall - 0.5, 0]) difference() {
        cube([dr_box_w(i), dr_depth + 0.5, dr_side_h]);
        translate([dr_wall, -1, dr_floor]) cube([dr_box_w(i) - 2 * dr_wall, dr_depth + 0.5 - dr_wall + 1, dr_side_h]);
    }
    translate([dr_cx(i), 0, 0]) for (m = [0, 1]) mirror([m, 0, 0])
        along_run(wall - 0.5, dr_depth + 0.5) polygon(wing_profile(i));
}

// ---------- power cord notch in the back wall (y = D), under the left back-edge lid cutout ----------
cord_x = wall + lid_gap + wire_inset;
function near_notch(p) = p[3] > 0.9 && abs(p[0] - cord_x) < cord_r + flute_r + 1;

module notches()
    hull() for (z = [cord_z, top_z + 10])
        translate([cord_x, D - wall - 4, z]) rotate([-90, 0, 0]) cylinder(r = cord_r, h = wall + 6);

module fluted_walls() difference() {
    walls();
    for (i = [0 : n_flutes - 1]) let(u = u_first + i * pitch)
        if (!near_notch(perim(u))) flute_at(u);
}

module base() difference() {
    union() {
        difference() {
            union() { floor_slab(); fluted_walls(); ledge(); }
            for (i = [0 : 1]) { drawer_opening(i); bay_floor_cut(i); }
        }
        for (i = [0 : 1]) drawer_guides(i);
    }
    notches();
}

// ---------- lid ----------
module lid() difference() {
    minkowski() {
        linear_extrude(lid_t - 2) offset(delta = -1) rrect(lid_l, lid_d, R - wall - lid_gap);
        translate([0, 0, 1]) sphere(1, $fn = 16);
    }
    for (y = slot_y) translate([slot_end, y, lid_t - slot_depth]) cube([lid_l - 2 * slot_end, slot_w, slot_depth + 1]);
    // along the front and back edges; the back corner over the power cord opening stays solid
    for (x = [wire_inset, lid_l / 2, lid_l - wire_inset]) translate([x, 0, 0]) cable_notch();
    for (x = [lid_l / 2, lid_l - wire_inset]) translate([x, lid_d, 0]) rotate(180) cable_notch();
    // middle zones: at both ends, plus a plug hole in the centre
    for (y = [zone_mid[0], zone_mid[1]]) {
        translate([0, y, 0]) rotate(-90) cable_notch();
        translate([lid_l, y, 0]) rotate(90) cable_notch();
        translate([lid_l / 2, y, -1])
            hull() for (s = [-1, 1]) translate([s * (wire_hole[0] - wire_hole[1]) / 2, 0, 0]) cylinder(d = wire_hole[1], h = lid_t + 2);
    }
}

// U-shaped cutout entering the lid from an edge, pointing +y from the origin.
module cable_notch() translate([0, 0, -1]) hull() {
    translate([0, cable_notch[1] - cable_notch[0] / 2, 0]) cylinder(d = cable_notch[0], h = lid_t + 2);
    translate([-cable_notch[0] / 2, -1, 0]) cube([cable_notch[0], 1, lid_t + 2]);
}

// ---------- dividers (modelled lying flat; y = height) ----------
div_l = lid_l - 2 * slot_end - 0.6;
panel_inset = 8;      // border between the divider edge and the grooved panel outline
groove_w    = 2.4;    // V-groove width at the surface; 45 deg sides, so depth = groove_w / 2

// The plate lies flat on the bed (z = 0) so it prints without a hanging underside.
module divider(h) difference() {
    union() {
        cube([div_l, tongue_h, tongue_t]);
        minkowski() {
            linear_extrude(divider_t - 2) offset(delta = -1) union() {
                translate([0, tongue_h / 2]) rrect(div_l, h - tongue_h / 2, divider_r);
                square([div_l, divider_r + tongue_h]);
            }
            translate([0, 0, 1]) sphere(1, $fn = 16);
        }
    }
    for (face = [[0, 1], [divider_t, -1]]) panel_groove(h, face[0], face[1]);
}

// Panel outline above the lid line, following the divider's rounded top corners.
module panel_outline(h) {
    y0 = slot_depth + panel_inset;
    translate([panel_inset, y0]) rrect(div_l - 2 * panel_inset, h - panel_inset - y0, divider_r - panel_inset);
}

// Stepped 45 deg V-groove cut into the face at height z; dir points into the material.
module panel_groove(h, z, dir) {
    steps = 6;
    t = groove_w / 2 / steps;
    for (i = [0 : steps - 1]) let(w = groove_w * (1 - i / steps), e = i == 0 ? 0.01 : 0)
        translate([0, 0, dir > 0 ? z + i * t - e : z - (i + 1) * t])
            linear_extrude(t + e) difference() {
                offset(delta = w / 2) panel_outline(h);
                offset(delta = -w / 2) panel_outline(h);
            }
}

// ---------- output ----------
if (part == 0) base();
if (part == 1) lid();
if (part == 2) divider(small_h);
if (part == 3) divider(short_h);
if (part == 4) divider(mid_h);
if (part == 5 || part == 6) drawer(part - 5);
if (part == 8) { base(); drawer(0); drawer(1); }    // single print: drawers printed in place
if (part == 9) {
    color("SteelBlue") base();
    for (i = [0 : 1]) color("CornflowerBlue") drawer(i);
    color("Orange") translate([wall + lid_gap, wall + lid_gap, seat_z]) lid();
    for (s = [[0, small_h, "IndianRed"], [1, mid_h, "MediumPurple"], [2, short_h, "SeaGreen"]])
        color(s[2]) translate([wall + lid_gap + slot_end + 0.3, wall + lid_gap + slot_y[s[0]] + slot_w - (slot_w - tongue_t) / 2, top_z - slot_depth])
            rotate([90, 0, 0]) divider(s[1]);
}
