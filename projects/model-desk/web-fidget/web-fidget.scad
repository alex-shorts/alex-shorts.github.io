// Spider-Man web fidget. Millimetres, Z up.
// Twelve star rings. Points stay aligned. The handle is the center, not a
// plate under the web. Pull the handle up and each ring rises until the
// shoulder at its root stops on the next ring's lip, so the cone opens and
// the rings stay linked. A ring is narrow at the mouth and wide only on a
// short root ledge, so the ledge slides up the bore and then stops.
//
// Clearances, measured on the star's point radius. Valleys are 0.80 of that,
// so the real gap and the real overlap are 0.80 times these:
//   gap_pt  1.30  1.04 mm along a valley ray
//   lip_pt  2.40  mouth is this much tighter than the bore
//   overlap 1.10  0.88 mm of shoulder past the lip at a valley
//   wall_pt 3.70  band thickness; the neck is 1.04 mm at a valley
// The lip is a 45 degree ramp plus a straight land, so it prints on its base.
// Shoulder top reaches the lip after the ramp has closed gap_pt. Stop at 7.9.
//
// part: 0 handle, 1..12 rings inner to outer, 13 grip, 14 medallion, 15 spider
// part 16 is the desk preview only. It is not a print.

part = 0;

n_rings = 12;
P_out = 68;
wall_pt = 3.7;
lip_pt = 2.4;
gap_pt = 1.3;
pitch = wall_pt + gap_pt;
sh = 0.6;                   // root ledge. A tall foot wedges into the lip.
ramp = 2.4;                 // 45 deg at the points (rise equals lip_pt)
travel = 6.6;               // bore above the ledge, before the lip ramp
land = 1.4;
H = sh + travel + ramp + land;
slide = 7.6;                // posed 0.3 mm short of the 7.9 mm stop

pin_d = 5.0;
hole_d = pin_d + 0.4;       // shaft clearance. The flange under the hub lifts it.
flange_h = 1.6;
flange_r = 7.2;
grip_z0 = H + 0.4;          // handle starts just above the center star
socket_d = pin_d + 0.3;
socket_h = 7.5;
shaft_h = grip_z0 + socket_h - 0.4;
grip_r = 5.2;
grip_len = 22;
flare_h = 3.6;
flare_r = grip_r + flare_h; // 45 degree flare
med_z = grip_z0 + grip_len + flare_h;
med_h = 2.4;
med_out = 14;
med_in = 10.5;
pocket_r = 8.2;
pocket_d = 0.8;
spider_h = 0.7;
top_z = med_z + med_h;

function P(i) = P_out - (n_rings - 1 - i) * pitch;

assert(lip_pt > gap_pt, "lip does not catch the shoulder");
assert(ramp >= lip_pt, "lip is steeper than 45 degrees");
assert(wall_pt - lip_pt >= 1.25, "neck is under 1.0 mm in the valleys");
assert(P(0) > lip_pt + 4, "center star is too small");
assert(0.80 * (P(0) - lip_pt) > flange_r, "handle flange sticks out of the center star");

echo(str("REPORT across ", 2 * P_out,
  " H ", H,
  " slide ", slide,
  " open ", (n_rings - 1) * slide,
  " grip_z0 ", grip_z0,
  " med_z ", med_z,
  " spider_z ", med_z + med_h - pocket_d,
  " top ", top_z,
  " P0 ", P(0),
  " valley_gap ", 0.80 * gap_pt,
  " valley_overlap ", 0.80 * (lip_pt - gap_pt)));

module line2(a, b, w) {
  hull() {
    translate(a) circle(d = w, $fn = 14);
    translate(b) circle(d = w, $fn = 14);
  }
}

// Smooth 8-point star, point radius 1. Valley is 0.80.
module star_unit() {
  n = 96;
  polygon([
    for (i = [0:n - 1])
      let (a = i * 360 / n, k = 0.90 + 0.10 * cos(8 * a))
      k * [cos(a), sin(a)]
  ]);
}

// Star tube. Point radius of the outside goes ro0 -> ro1, inside ri0 -> ri1.
module annulus(h, ro0, ro1, ri0, ri1) {
  difference() {
    linear_extrude(h, scale = ro1 / ro0, convexity = 8)
      scale(ro0) star_unit();
    translate([0, 0, -0.02])
      linear_extrude(h + 0.04, scale = ri1 / ri0, convexity = 8)
        scale(ri0) star_unit();
  }
}

module solid_star(h, r0, r1) {
  linear_extrude(h, scale = r1 / r0, convexity = 8)
    scale(r0) star_unit();
}

// Short root ledge, neck, then a tighter mouth. The ledge is the shoulder.
// Inner rings are hollow. The center star is the hub the handle lifts.
module web(i) {
  p = P(i);
  pn = p - lip_pt;
  bi = p - wall_pt;
  bn = bi - lip_pt;
  z0 = 0;
  z1 = sh;
  z2 = sh + ramp;
  z3 = sh + travel;
  z4 = sh + travel + ramp;
  if (i == 0) {
    difference() {
      union() {
        translate([0, 0, z0]) solid_star(z1 - z0 + 0.02, p, p);
        translate([0, 0, z1]) solid_star(z2 - z1 + 0.02, p, pn);
        translate([0, 0, z2]) solid_star(H - z2, pn, pn);
      }
      translate([0, 0, -0.2])
        cylinder(h = flange_h + 0.4, d = flange_r * 2 + 0.5, $fn = 48);
      translate([0, 0, flange_h - 0.02])
        cylinder(h = H, d = hole_d, $fn = 40);
    }
  } else {
    union() {
      translate([0, 0, z0]) annulus(z1 - z0 + 0.02, p, p, bi, bi);
      translate([0, 0, z1]) annulus(z2 - z1 + 0.02, p, pn, bi, bi);
      translate([0, 0, z2]) annulus(z3 - z2 + 0.02, pn, pn, bi, bi);
      translate([0, 0, z3]) annulus(z4 - z3 + 0.02, pn, pn, bi, bn);
      translate([0, 0, z4]) annulus(H - z4, pn, pn, bn, bn);
    }
  }
}

module pin() {
  cylinder(h = flange_h, r = flange_r, $fn = 48);
  cylinder(h = shaft_h, d = pin_d, $fn = 40);
}

module grip() {
  difference() {
    union() {
      cylinder(h = grip_len, r = grip_r, $fn = 48);
      translate([0, 0, grip_len])
        cylinder(h = flare_h, r1 = grip_r, r2 = flare_r, $fn = 48);
    }
    translate([0, 0, -0.1])
      cylinder(h = socket_h + 0.1, d = socket_d, $fn = 40);
  }
}

module star_medal(ro, ri) {
  polygon([
    for (i = [0:15])
      (i % 2 == 0 ? ro : ri) * [cos(i * 22.5), sin(i * 22.5)]
  ]);
}

module medallion() {
  difference() {
    linear_extrude(med_h) star_medal(med_out, med_in);
    translate([0, 0, med_h - pocket_d])
      cylinder(h = pocket_d + 0.1, r = pocket_r, $fn = 48);
  }
}

module spider() {
  linear_extrude(spider_h) difference() {
    union() {
      translate([0, -1.9]) circle(d = 5.2, $fn = 32);
      translate([0, 1.15]) circle(d = 3.3, $fn = 28);
      for (s = [-1, 1]) {
        line2([0, 1.5], [s * 2.2, 3.0], 1.25);
        line2([s * 2.2, 3.0], [s * 4.2, 1.9], 1.15);
        line2([0, 0.7], [s * 3.1, 1.4], 1.25);
        line2([s * 3.1, 1.4], [s * 5.6, 0.15], 1.15);
        line2([0, -0.3], [s * 3.3, -0.15], 1.25);
        line2([s * 3.3, -0.15], [s * 5.8, -1.6], 1.15);
        line2([0, -1.5], [s * 2.6, -2.4], 1.25);
        line2([s * 2.6, -2.4], [s * 4.8, -4.0], 1.15);
      }
    }
    translate([-0.62, 1.35]) circle(d = 0.85, $fn = 12);
    translate([0.62, 1.35]) circle(d = 0.85, $fn = 12);
  }
}

if (part == 0) pin();
if (part >= 1 && part <= n_rings) web(part - 1);
if (part == n_rings + 1) grip();
if (part == n_rings + 2) medallion();
if (part == n_rings + 3) spider();

// Same stack as view.json. Each ring is `slide` above the next. The handle
// parts sit on the center ring. Print parts stay on the bed; this is preview only.
if (part == 16) {
  zhub = (n_rings - 1) * slide;
  color("#161616") translate([0, 0, zhub]) pin();
  for (i = [0:n_rings - 1])
    color(i % 2 == 0 ? "#d0122d" : "#143a86")
      translate([0, 0, (n_rings - 1 - i) * slide]) web(i);
  color("#161616") translate([0, 0, zhub + grip_z0]) grip();
  color("#d0122d") translate([0, 0, zhub + med_z]) medallion();
  color("#161616") translate([0, 0, zhub + med_z + med_h - pocket_d]) spider();
}
