// Airless basketball earrings. Millimetres, Z up.
// The shell is the airless basketball's exterior: one honeycomb of equal
// hexagonal holes that share a rib, cut off by wide solid seam channels.
// Black seams sit in those channels: one around the middle, one over the
// top and down the front, and an arch above and below. HEAT sits on the side.
// Ribs and holes fit a 0.4 mm nozzle.
part = 0;

ball_r = 14;
wall = 1.05;
// Opening is about twice the shared wall, the same proportion as the airless ball.
rib = 1.05;
hex_flat = 2.25;
pitch = hex_flat + rib;
// Leave a solid crown under the loop and a solid patch for the foot.
lat0 = -66;
lat1 = 66;

letter_h = 3.05;
letter_raise = 0.5;
letter_bite = 0.45;
letter_pad = 0.35;
spacing = 36;
// Drops the south pole onto z = 0.
nub_drop = 0.475;
nub_r = 1.7;

cap_r = 4.6;
cap_h = 3.0;
cap_sink = 1.15;
neck_r = 1.7;
neck_h = 1.5;
loop_hole = 2.4;
loop_wire = 1.8;
major = loop_hole / 2 + loop_wire / 2;

// Raised black basketball seams, sunk so only a thin bead stands proud.
// Crown is where the arch crosses the front channel; the sides sit lower.
bead_r = 0.65;
bead_sink = 0.38;
seam_crown = 36;
seam_side = 16;
seam_spin = 0;
seam_step = 4;
// Solid border past the seam centre. The airless ball stops its hexes at the
// seam instead of cutting them. On this smaller ball the border stays just
// wider than the black bead, so the panels still hold a honeycomb.
seam_channel = 0.95;

lift = ball_r + nub_drop;
seam_rad = ball_r - bead_sink;
row_step = pitch * 0.8660254 / ball_r * 180 / PI;

px_w = 209.0;
px_h = 36.0;
H_pts = [[-104.0, 17.5], [-98.0, 12.5], [-98.0, -17.5], [-85.0, -17.5], [-85.0, -4.5], [-84.0, -3.5], [-68.0, -3.5], [-67.0, -4.5], [-67.0, -17.5], [-54.0, -17.5], [-54.0, 17.5], [-67.0, 17.5], [-67.0, 4.5], [-68.0, 3.5], [-84.0, 3.5], [-85.0, 4.5], [-85.0, 17.5]];
E_pts = [[-48.0, 17.5], [-45.0, 14.5], [-44.0, 14.5], [-42.0, 11.5], [-42.0, -17.5], [-1.0, -17.5], [-1.0, -10.5], [-28.0, -10.5], [-29.0, -9.5], [-29.0, -4.5], [-28.0, -3.5], [-1.0, -3.5], [-1.0, 3.5], [-28.0, 3.5], [-29.0, 4.5], [-29.0, 9.5], [-28.0, 10.5], [-1.0, 10.5], [-1.0, 17.5]];
A_pts = [[10.0, 17.5], [11.0, 16.5], [12.0, 16.5], [16.0, 12.5], [16.0, 11.5], [15.0, 10.5], [15.0, 8.5], [13.0, 5.5], [13.0, 3.5], [11.0, 0.5], [11.0, -1.5], [9.0, -4.5], [9.0, -6.5], [8.0, -7.5], [8.0, -9.5], [6.0, -12.5], [6.0, -14.5], [4.0, -17.5], [14.0, -17.5], [16.0, -14.5], [17.0, -9.5], [20.0, -5.5], [37.0, -5.5], [40.0, -10.5], [40.0, -12.5], [42.0, -15.5], [42.0, -17.5], [57.0, -17.5], [55.0, -14.5], [55.0, -12.5], [53.0, -9.5], [52.0, -4.5], [50.0, -1.5], [50.0, 0.5], [48.0, 3.5], [48.0, 5.5], [46.0, 8.5], [46.0, 10.5], [45.0, 11.5], [45.0, 13.5], [44.0, 14.5], [43.0, 17.5]];
T_pts = [[54.0, 17.5], [55.0, 16.5], [56.0, 16.5], [60.0, 12.5], [61.0, 12.5], [63.0, 10.5], [73.0, 10.5], [74.0, 9.5], [74.0, -16.5], [75.0, -17.5], [88.0, -17.5], [88.0, 9.5], [89.0, 10.5], [104.0, 10.5], [104.0, 17.5]];
A_hole = [[22.0, 1.5], [22.0, 2.5], [23.0, 3.5], [23.0, 5.5], [26.0, 10.5], [31.0, 10.5], [32.0, 9.5], [32.0, 8.5], [33.0, 7.5], [33.0, 5.5], [35.0, 2.5], [33.0, 0.5], [23.0, 0.5]];

sc = letter_h / px_h;
word_w = px_w * sc;
// HEAT is wrapped on the -Y side of the ball.
word_lon = 270;
word_half = (word_w / 2 + 0.9) / ball_r * 180 / PI;

function vsub(a, b) = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function vmul(a, s) = [a[0] * s, a[1] * s, a[2] * s];
function rot_z(p, a) = [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a), p[2]];

function angdiff(a, b) =
  let (d = abs((a - b) % 360))
    d > 180 ? 360 - d : d;

function equator_pt(t) = seam_rad * [cos(t), sin(t), 0];

// Over the top and down the front, so the cross sits on the +X face.
function meridian_pt(t) = seam_rad * [cos(t), 0, sin(t)];

function arch_pt(t, sign) =
  let (
    mid = (seam_crown + seam_side) / 2,
    amp = (seam_crown - seam_side) / 2,
    lat = sign * (mid + amp * cos(2 * t)),
    c = cos(lat)
  )
  seam_rad * [c * cos(t), c * sin(t), sin(lat)];

function seam_point(kind, t) =
  rot_z(
    kind == 0 ? equator_pt(t) :
    kind == 1 ? meridian_pt(t) :
    kind == 2 ? arch_pt(t, 1) :
    arch_pt(t, -1),
    seam_spin
  );

function on_word(t) = angdiff(t + seam_spin, word_lon) < word_half;

seam_cloud = [
  for (kind = [0:3], t = [0:seam_step:360 - seam_step])
    seam_point(kind, t)
];

function near_seam(lat, lon, reach) =
  let (p = [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)])
    min([for (s = seam_cloud) norm(vsub(vmul(p, seam_rad), s))])
      < reach + seam_channel;

module heat_2d_raw() {
  difference() {
    union() {
      polygon(H_pts);
      polygon(E_pts);
      polygon(A_pts);
      polygon(T_pts);
    }
    polygon(A_hole);
  }
}

module heat_2d() {
  scale([sc, sc]) heat_2d_raw();
}

module word_block_2d() {
  offset(delta = letter_pad)
    scale([sc, sc])
      square([px_w, px_h], center = true);
}

// Sweep a 2D child around the equator so it sits on the shell.
module wrap_around() {
  n = 48;
  step = word_w / n;
  for (i = [0:n - 1]) {
    x = -word_w / 2 + i * step;
    ang = (x + step / 2) / ball_r * 180 / PI;
    rotate([0, 0, ang])
      intersection() {
        translate([-x, 0, 0]) children();
        translate([-step / 2 - 0.12, -(ball_r + 2), -(letter_h / 2 + letter_pad + 1.2)])
          cube([step + 0.24, wall + letter_raise + 4, letter_h + 2 * letter_pad + 2.4]);
      }
  }
}

module heat_prism_ex(deeper, grow) {
  translate([0, -(ball_r - letter_bite - deeper), 0])
    rotate([90, 0, 0])
      linear_extrude(letter_bite + deeper + letter_raise)
        offset(delta = grow) heat_2d();
}

module heat_pad_prism() {
  translate([0, -(ball_r - wall - 0.35), 0])
    rotate([90, 0, 0])
      linear_extrude(wall + 0.7)
        word_block_2d();
}

module heat_wrapped() {
  wrap_around() heat_prism_ex(0, 0);
}

module heat_pocket() {
  wrap_around() heat_prism_ex(0.08, 0.04);
}

module heat_shield() {
  wrap_around() heat_pad_prism();
}

// Pointy-top hex. Flats face the six neighbours, so the shared wall stays even.
module hex_hole(lat, lon, flat) {
  R = flat / sqrt(3);
  rotate([0, 0, lon])
    rotate([0, 90 - lat, 0])
      translate([0, 0, ball_r])
        rotate([0, 0, 30])
          cylinder(h = wall + 8, r = R, center = true, $fn = 6);
}

module lattice_holes() {
  rows = ceil((lat1 - lat0) / row_step);
  for (row = [0:rows]) {
    lat = lat0 + row * row_step;
    if (lat <= lat1) {
      circ = 2 * PI * ball_r * max(0.25, cos(lat));
      // floor keeps the rib at least `rib`. A short row keeps a wider rib.
      n = max(5, floor(circ / pitch));
      actual = circ / n;
      flat = actual - rib;
      step = 360 / n;
      off = (row % 2) * step / 2;
      if (flat >= 1.6)
        for (i = [0:n - 1]) {
          lon = off + i * step;
          if (!near_seam(lat, lon, flat / 2))
            hex_hole(lat, lon, flat);
        }
    }
  }
}

module holes() {
  difference() {
    lattice_holes();
    heat_shield();
  }
}

module tube_between(a, b, r) {
  hull() {
    translate(a) sphere(r = r, $fn = 12);
    translate(b) sphere(r = r, $fn = 12);
  }
}

module seam_tubes(r) {
  for (t = [0:seam_step:360 - seam_step]) {
    if (!on_word(t) && !on_word(t + seam_step))
      tube_between(seam_point(0, t), seam_point(0, t + seam_step), r);
    tube_between(seam_point(1, t), seam_point(1, t + seam_step), r);
    tube_between(seam_point(2, t), seam_point(2, t + seam_step), r);
    tube_between(seam_point(3, t), seam_point(3, t + seam_step), r);
  }
}

module cap_clear() {
  translate([0, 0, ball_r - cap_sink - 0.6])
    cylinder(h = 22, r = cap_r + 1.8, $fn = 36);
}

module nub_clear() {
  translate([0, 0, -ball_r - 1])
    cylinder(h = 4.2, r = nub_r + 1.5, $fn = 24);
}

module seam_beads() {
  difference() {
    seam_tubes(bead_r);
    cap_clear();
    nub_clear();
  }
}

module seam_grooves() {
  difference() {
    seam_tubes(bead_r + 0.05);
    cap_clear();
    nub_clear();
  }
}

module shell() {
  difference() {
    sphere(r = ball_r, $fn = 96);
    intersection() {
      sphere(r = ball_r - wall, $fn = 72);
      translate([-40, -40, -40])
        cube([80, 80, 40 + ball_r - cap_sink - 0.8]);
    }
    holes();
    seam_grooves();
    heat_pocket();
  }
}

module contact() {
  translate([0, 0, -lift])
    cylinder(h = lift - (ball_r - wall - 0.2), r = nub_r, $fn = 24);
}

module cap_and_loop() {
  translate([0, 0, ball_r - cap_sink])
    cylinder(h = cap_h, r1 = cap_r, r2 = cap_r * 0.72, $fn = 48);
  translate([0, 0, ball_r - cap_sink + cap_h - 0.3])
    cylinder(h = neck_h + 0.3, r = neck_r, $fn = 32);
  translate([0, 0, ball_r - cap_sink + cap_h + neck_h + major])
    rotate([90, 0, 0])
      rotate_extrude($fn = 40)
        translate([major, 0])
          circle(d = loop_wire, $fn = 14);
}

module orange_one() {
  union() {
    shell();
    contact();
    cap_and_loop();
  }
}

module black_one() {
  union() {
    heat_wrapped();
    seam_beads();
  }
}

module orange_pair() {
  translate([0, 0, lift]) orange_one();
  translate([spacing, 0, lift]) orange_one();
}

module black_pair() {
  translate([0, 0, lift]) black_one();
  translate([spacing, 0, lift]) black_one();
}

if (part == 0) orange_pair();
if (part == 1) black_pair();
if (part == 9) {
  color("#b15533") orange_pair();
  color("#1c1c1c") black_pair();
}
