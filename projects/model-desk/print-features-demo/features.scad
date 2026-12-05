// Print Features Demo — Model Desk
// Small printable samples for a Bambu Lab X2D: drop-in lid, filament-pin hinge,
// M3 screw / heat-set insert holes, and a magnet pocket.
// part: 0 box, 1 lid, 2 hinge left, 3 hinge right, 4 screw panel,
//       8 plate layout, 9 assembled preview

part = 9;
$fn = 64;

// Shared print defaults (X2D, 0.4 mm nozzle, no brim)
wall = 2.4;
lid_gap = 0.3;          // drop-in lid clearance per side
slide_gap = 0.4;        // sliding / print-in-place XY clearance
hinge_gap = 0.3;        // knuckle-to-knuckle axial gap
pin_d = 1.75;           // filament pin
pin_clear = 0.35;       // radial clearance on pin hole
bed_chamfer = 0.5;      // 45° foot instead of a fillet

// Box outer size
box_w = 50;
box_d = 36;
box_h = 22;
lid_t = 3.0;

// Hinge
hinge_len = 40;
hinge_leaf = 14;
hinge_t = 3.0;
hinge_knuckle_od = 6.0;

// Screw panel
panel_w = 40;
panel_d = 28;
panel_t = 4.0;
m3_clear = 3.4;         // M3 clearance hole
m3_insert_od = 5.0;     // short heat-set insert pocket
m3_insert_depth = 6.0;
magnet_d = 6.0;
magnet_h = 2.0;
magnet_clear = 0.2;

module teardrop_hole(d, h) {
  // Point toward +Z so a horizontal bore (rotated) prints without a drooping roof.
  hull() {
    cylinder(d = d, h = h, center = true);
    translate([0, 0, d * 0.5])
      rotate([0, 0, 45]) cube([d / sqrt(2), d / sqrt(2), h], center = true);
  }
}

module bed_chamfer_cube(size) {
  // size = [x, y, z], centered on XY, sitting on z=0
  x = size[0]; y = size[1]; z = size[2];
  ch = min(bed_chamfer, z * 0.4, x * 0.15, y * 0.15);
  hull() {
    translate([0, 0, ch / 2]) cube([x - 2 * ch, y - 2 * ch, ch], center = true);
    translate([0, 0, z / 2 + ch / 2]) cube([x, y, z - ch], center = true);
  }
}

module feature_box() {
  difference() {
    bed_chamfer_cube([box_w, box_d, box_h]);
    translate([0, 0, wall + (box_h - wall) / 2 + 0.01])
      cube([box_w - 2 * wall, box_d - 2 * wall, box_h - wall + 0.02], center = true);
    // Lid seat ledge (45° step)
    translate([0, 0, box_h - lid_t / 2 + 0.01])
      cube([
        box_w - 2 * wall + 2 * lid_gap + 0.4,
        box_d - 2 * wall + 2 * lid_gap + 0.4,
        lid_t + 0.2
      ], center = true);
  }
}

module feature_lid() {
  lw = box_w - 2 * wall - 2 * lid_gap;
  ld = box_d - 2 * wall - 2 * lid_gap;
  difference() {
    bed_chamfer_cube([lw, ld, lid_t]);
    // Finger scoop on the front edge
    translate([0, ld / 2, lid_t * 0.55])
      rotate([90, 0, 0]) cylinder(d = min(12, ld * 0.55), h = lid_t + 2, center = true);
  }
}

module hinge_leaf(side = -1) {
  // side -1 left, +1 right. Knuckle axis along Y near x=0, z = knuckle_r.
  // Leaves stay separate so a 1.75 mm filament pin can join them after printing.
  knuckle_r = hinge_knuckle_od / 2;
  knuckles = 5;
  pitch = hinge_len / knuckles;
  klen = pitch - hinge_gap;
  hole = pin_d + pin_clear;
  axis_x = side * 0.02; // keep the two leaves from fusing at the centerline

  difference() {
    union() {
      // bed_chamfer_cube already sits on z = 0
      translate([side * (hinge_leaf / 2 + knuckle_r * 0.35), 0, 0])
        bed_chamfer_cube([hinge_leaf, hinge_len, hinge_t]);
      for (i = [0 : knuckles - 1]) {
        mine = side < 0 ? i % 2 == 0 : i % 2 == 1;
        if (mine) {
          y = -hinge_len / 2 + pitch * i + pitch / 2;
          translate([axis_x, y, knuckle_r])
            rotate([90, 0, 0]) cylinder(d = hinge_knuckle_od, h = klen, center = true);
          translate([side * (knuckle_r * 0.55 + 0.4), y, hinge_t / 2])
            cube([knuckle_r + 0.8, klen * 0.85, hinge_t], center = true);
        }
      }
    }
    translate([axis_x, 0, knuckle_r])
      rotate([90, 0, 0]) teardrop_hole(hole, hinge_len + 4);
  }
}

module feature_screw_panel() {
  difference() {
    bed_chamfer_cube([panel_w, panel_d, panel_t]);
    // Two M3 clearance holes (vertical — round is fine)
    for (x = [-10, 10])
      translate([x, 6, panel_t / 2])
        cylinder(d = m3_clear, h = panel_t + 2, center = true);
    // Heat-set insert pocket (blind)
    translate([0, -6, panel_t - m3_insert_depth / 2 + 0.01])
      cylinder(d = m3_insert_od, h = m3_insert_depth + 0.02, center = true);
    // Magnet pocket from the top face (no bridged ceiling)
    translate([-12, -6, panel_t - (magnet_h + magnet_clear) / 2 + 0.01])
      cylinder(d = magnet_d + magnet_clear, h = magnet_h + magnet_clear + 0.02, center = true);
  }
}

// ---- part selector ----
if (part == 0) feature_box();
if (part == 1) feature_lid();
if (part == 2) hinge_leaf(-1);
if (part == 3) hinge_leaf(1);
if (part == 4) feature_screw_panel();

if (part == 8) {
  translate([-60, 0, 0]) feature_box();
  translate([-60, 50, 0]) feature_lid();
  translate([10, 0, 0]) hinge_leaf(-1);
  translate([10, 0, 0]) hinge_leaf(1);
  translate([70, 0, 0]) feature_screw_panel();
}

if (part == 9) {
  color("#2f6fbf") feature_box();
  color("#e07a3d") translate([0, 0, box_h - lid_t + 0.01]) feature_lid();
  color("#3aa36b") translate([70, 0, 0]) hinge_leaf(-1);
  color("#2d8a5a") translate([70, 0, 0]) hinge_leaf(1);
  color("#8a6fd0") translate([70, 50, 0]) feature_screw_panel();
}
