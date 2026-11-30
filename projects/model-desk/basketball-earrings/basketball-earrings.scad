// Basketball earrings. Millimetres, Z up.
// Smooth open spiral, like the shared Christmas-ball earrings: rounded
// orange ribs with an empty core. Black seams trace a real basketball:
// a channel around the middle, a channel over the top and down the front,
// and two arches above and below the middle. Each arch is highest where it
// crosses the front channel and lower at the sides. The fishhook is a finding.
part = 0;

ball_r = 14;
flat_d = 8;
spacing = 34;
cap_r = 4.6;
cap_h = 3.2;
cap_sink = 1.2;
neck_r = 1.7;
neck_h = 1.6;
neck_overlap = 0.35;
loop_hole = 2.4;
loop_wire = 1.8;
seam_r = 0.7;
seam_inset = 0.15;
// Arch height on the front channel, and the lower height at the sides.
seam_crown = 40;
seam_side = 18;
// 90 degrees turns the vertical channel onto the +Y face.
seam_spin = 90;
seam_step = 3;
rib_n = 12;
rib_r = 1.55;
rib_twist = 180;
rib_lat0 = -68;
rib_lat1 = 76;
rib_step = 2.5;

z_flat = -sqrt(ball_r * ball_r - (flat_d / 2) * (flat_d / 2));
lift = -z_flat;
major = loop_hole / 2 + loop_wire / 2;
seam_rad = ball_r - seam_inset;
rib_rad = ball_r - rib_r;

function equator_pt(t) = seam_rad * [cos(t), sin(t), 0];

// Over the top and down the front, so the cross sits on the face of the ball.
function meridian_pt(t) = seam_rad * [cos(t), 0, sin(t)];

function arch_pt(t, sign) =
  let (
    mid = (seam_crown + seam_side) / 2,
    amp = (seam_crown - seam_side) / 2,
    lat = sign * (mid + amp * cos(2 * t)),
    c = cos(lat)
  )
  seam_rad * [c * cos(t), c * sin(t), sin(lat)];

function rib_pt(lat, phase) =
  let (
    lon = phase + rib_twist * (lat - rib_lat0) / (rib_lat1 - rib_lat0),
    cl = cos(lat)
  )
  rib_rad * [cl * cos(lon), cl * sin(lon), sin(lat)];

module flat_cut() {
  translate([-40, -40, -50])
    cube([80, 80, 50 + z_flat]);
}

module cap_clear() {
  translate([0, 0, ball_r - cap_sink - 0.4])
    cylinder(h=8, r1=cap_r + 1.3, r2=cap_r * 0.65 + 1.1, $fn=36);
  translate([0, 0, ball_r + cap_h - 0.2])
    cylinder(h=16, r=major + loop_wire, $fn=24);
}

module cap_and_loop() {
  translate([0, 0, ball_r - cap_sink])
    cylinder(h=cap_h, r1=cap_r, r2=cap_r * 0.72, $fn=48);
  translate([0, 0, ball_r - cap_sink + cap_h - neck_overlap])
    cylinder(h=neck_h, r=neck_r, $fn=32);
  translate([0, 0, ball_r - cap_sink + cap_h - neck_overlap + neck_h + major])
    rotate([90, 0, 0])
      rotate_extrude($fn=48)
        translate([major, 0])
          circle(d=loop_wire, $fn=16);
}

module foot() {
  translate([0, 0, z_flat])
    cylinder(h=1.05, r=flat_d / 2 - 0.35, $fn=36);
}

module one_rib(phase) {
  for (lat = [rib_lat0:rib_step:rib_lat1 - rib_step])
    hull() {
      translate(rib_pt(lat, phase)) sphere(r=rib_r, $fn=14);
      translate(rib_pt(lat + rib_step, phase)) sphere(r=rib_r, $fn=14);
    }
}

module ribs() {
  for (i = [0:rib_n - 1])
    one_rib(i * 360 / rib_n);
}

module south_cap() {
  intersection() {
    sphere(r=ball_r - 0.35, $fn=64);
    translate([0, 0, z_flat])
      cylinder(h=3.2, r=7.2, $fn=48);
  }
}

module north_disk() {
  translate([0, 0, ball_r - cap_sink - 1.1])
    cylinder(h=cap_sink + 1.5, r=cap_r - 0.15, $fn=40);
}

module tube_between(a, b) {
  hull() {
    translate(a) sphere(r=seam_r, $fn=10);
    translate(b) sphere(r=seam_r, $fn=10);
  }
}

module seam_tubes() {
  rotate([0, 0, seam_spin])
    for (t = [0:seam_step:360 - seam_step]) {
      tube_between(equator_pt(t), equator_pt(t + seam_step));
      tube_between(meridian_pt(t), meridian_pt(t + seam_step));
      tube_between(arch_pt(t, 1), arch_pt(t + seam_step, 1));
      tube_between(arch_pt(t, -1), arch_pt(t + seam_step, -1));
    }
}

module shell() {
  difference() {
    union() {
      ribs();
      south_cap();
      north_disk();
    }
    seam_tubes();
    flat_cut();
  }
}

module seams_local() {
  difference() {
    seam_tubes();
    cap_clear();
    flat_cut();
  }
}

module solid_local() {
  union() {
    shell();
    cap_and_loop();
    foot();
  }
}

module place() {
  translate([0, 0, lift]) children();
  translate([spacing, 0, lift]) mirror([1, 0, 0]) children();
}

module orange() { place() solid_local(); }
module black() { place() seams_local(); }

if (part == 0) orange();
if (part == 1) black();
if (part == 9) {
  color("#ee6b1a") orange();
  color("#1c1c1c") black();
}
