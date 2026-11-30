// Mini telescoping tanto. Millimetres, Z up.
// Four blades pull out along one arc and stop on a printed lip.
// Collapsed, every blade ends inside the handle mouth. The pommel cap
// closes the bore. Each part sits on its base (pommel or shoulder).
//
// The grip and pommel are a round oval, so the handle has no edge and
// no point. The bore is still the blade section. Each blade is a cone:
// wide at the shoulder, narrower at its mouth. The next shoulder is
// sized to the narrow end of that bore and stops on the lip, so a
// piece can be drawn until the lip and no further. The tip keeps a
// blade section and ends in a blunt kissaki (edge swept back, then a
// flat nose), not a needle.
//
// Clearances (per side, true offset of the profile):
//   gap 0.40  sliding fit, blade in bore
//   lip 0.85  mouth is this much tighter than the bore, so the shoulder stops
//   ax  0.30  shoulder face stops short of the ramp in the model
//   plug 0.25 cap plug in the handle bore
//   pin  2.15 hole for a scrap of 1.75 mm filament
// The lip is a 45-degree ramp plus a short straight land, so it prints
// upward with no bridge and no support.
//
// part: 0 handle, 1 outer blade, 2 blade, 3 blade, 4 tip, 5 pommel cap
part = 0;

R = 1200;
blade_w = 48;
blade_t = 21;
wall = 5;
grip_rx = 31;          // oval grip, half width. Clears the bore by wall.
grip_ry = 19;          // oval grip, half thickness. No edge, no point.
guard_flare = 8;
flare = 14;
lip = 0.85;
gap = 0.4;
ax = 0.3;
plug_gap = 0.25;
cap_h = 6.5;
plug_h = 12;
handle_len = 136;
ramp = 1.0;
land = 1.2;
sh = 22;
blade_len = 120; // sh + 95.5 mm throw + land + ramp + ax
kiss = 16;
nose = 10;             // flat end past the kissaki, so the tip is cut off, not a point
// Full width each hollow blade loses, root to mouth. The outer blade
// narrows the most; the inner ones less, so the tip stays a blade.
pin_d = 2.15;
// Wall of each hollow blade, outer to inner. The tip is solid.
walls = [1.0, 1.0, 1.0];

s_mouth = cap_h;
s_top = s_mouth + handle_len;
s_land = s_top - land;
s_ramp = s_land - ramp;
s_plug = s_mouth + plug_h;
s_pin = s_mouth + plug_h * 0.55;
s_flare = s_top - flare;

function sum_walls(n) =
  n <= 0 ? 0 :
  n == 1 ? walls[0] :
  n == 2 ? walls[0] + walls[1] :
  walls[0] + walls[1] + walls[2];

// Parent i's bore (i = 0 is the handle). Inset 0 is the handle bore.
function parent_bore(i) = i * (lip + gap) + sum_walls(i);
function lip_ins(i) = parent_bore(i) + lip;
function sh_ins(i) = parent_bore(i) + gap;
function body_ins(i) = parent_bore(i) + lip + gap;
// Polygon width at the root of segment i. Each mouth is the next root.
function taper_before(n) =
  n <= 0 ? 0 :
  n == 1 ? 3.6 :
  n == 2 ? 3.6 + 2.2 :
  3.6 + 2.2 + 1.4;
function w_at(i) = blade_w - taper_before(i);

function s0_of(i) = i == 0
  ? s_ramp - ax - sh
  : s0_of(i - 1) + blade_len - land - ramp - ax - sh;
function s1_of(i) = s0_of(i) + blade_len;

col_end = s_plug + ax + blade_len;

function x_at(s) = R * (1 - cos(s / R * 180 / PI));
function z_at(s) = R * sin(s / R * 180 / PI);
function th_at(s) = s / R * 180 / PI;
function lerp(a, b, u) = a + (b - a) * u;

assert(col_end <= s_top - 2, "blade does not collapse inside the handle");
assert(blade_t / 2 - body_ins(3) > 2, "tip profile is too thin");
assert(w_at(3) / 2 - body_ins(3) > 3, "tip profile is too narrow");

echo(str("REPORT",
  " top ", s_top,
  " col ", col_end,
  " hide ", s_top - col_end,
  " s0 ", s0_of(0), " ", s0_of(1), " ", s0_of(2), " ", s0_of(3),
  " tip ", s1_of(3),
  " throw ", s0_of(1) - s0_of(0),
  " inset ", body_ins(0), " ", body_ins(1), " ", body_ins(2), " ", body_ins(3),
  " tipw ", w_at(3) - 2 * body_ins(3),
  " tipx ", x_at(s1_of(3)),
  " tipz ", z_at(s1_of(3)),
  " gripw ", grip_rx * 2,
  " gript ", grip_ry * 2));

module section(w, t) {
  // Edge at +X (inside the curve), spine at -X (outside the curve).
  polygon([
    [w / 2, 0],
    [w * 0.15, -t / 2],
    [-w * 0.35, -t / 2],
    [-w / 2, -t * 0.22],
    [-w / 2, t * 0.22],
    [-w * 0.35, t / 2],
    [w * 0.15, t / 2]
  ]);
}

module prof(w, t, inset) {
  if (abs(inset) <= 0.001)
    section(w, t);
  else
    offset(delta = -inset, $fn = 16)
      section(w, t);
}

module oval(w, t, inset) {
  // `inset` is negative on a grip face. The extra past blade-plus-wall
  // is what turns the pointed section into this oval.
  extra_x = grip_rx - (blade_w / 2 + wall);
  extra_y = grip_ry - (blade_t / 2 + wall);
  scale([w / 2 - inset + extra_x, t / 2 - inset + extra_y])
    circle(r = 1, $fn = 64);
}

module prism(s, w, t, inset, kw = 1, kt = 1, round_grip = false) {
  // Shrink the width toward the spine so a kissaki keeps a back edge.
  spine = -(w / 2 - inset);
  translate([x_at(s), 0, z_at(s)])
    rotate([0, th_at(s), 0])
      linear_extrude(0.06)
        if (round_grip)
          oval(w, t, inset);
        else
          translate([spine * (1 - kw), 0])
            scale([kw, kt])
              prof(w, t, inset);
}

module sweep(s0, s1, w0, t0, w1, t1, i0, i1, kw0 = 1, kw1 = 1, kt0 = 1, kt1 = 1, round_grip = false) {
  n = max(1, round((s1 - s0) / 2));
  for (i = [0:n - 1]) {
    u0 = i / n;
    u1 = (i + 1) / n;
    hull() {
      prism(lerp(s0, s1, u0), lerp(w0, w1, u0), lerp(t0, t1, u0), lerp(i0, i1, u0), lerp(kw0, kw1, u0), lerp(kt0, kt1, u0), round_grip);
      prism(lerp(s0, s1, u1), lerp(w0, w1, u1), lerp(t0, t1, u1), lerp(i0, i1, u1), lerp(kw0, kw1, u1), lerp(kt0, kt1, u1), round_grip);
    }
  }
}

module teardrop_2d(r) {
  c = cos(45);
  s = sin(45);
  union() {
    circle(r = r, $fn = 20);
    polygon([
      [-r * c, r * s],
      [r * c, r * s],
      [0, r * (s + c)]
    ]);
  }
}

module pin_hole() {
  translate([x_at(s_pin), 0, z_at(s_pin)])
    rotate([0, th_at(s_pin), 0])
      rotate([90, 0, 0])
        linear_extrude(blade_t + 2 * wall + 24, center = true)
          teardrop_2d(pin_d / 2);
}

module groove(s) {
  difference() {
    sweep(s - 0.85, s + 0.85, blade_w, blade_t, blade_w, blade_t, -(wall + 0.6), -(wall + 0.6), round_grip = true);
    sweep(s - 1.3, s + 1.3, blade_w, blade_t, blade_w, blade_t, -(wall - 1.1), -(wall - 1.1), round_grip = true);
  }
}

module handle_shared() {
  difference() {
    union() {
      sweep(s_mouth, s_flare + 0.2, blade_w, blade_t, blade_w, blade_t, -wall, -wall, round_grip = true);
      sweep(s_flare, s_top, blade_w, blade_t, blade_w, blade_t, -wall, -(wall + guard_flare), round_grip = true);
    }
    sweep(s_mouth - 0.4, s_ramp, blade_w, blade_t, blade_w, blade_t, parent_bore(0), parent_bore(0));
    sweep(s_ramp, s_land, blade_w, blade_t, blade_w, blade_t, parent_bore(0), lip_ins(0));
    sweep(s_land, s_top + 0.4, blade_w, blade_t, blade_w, blade_t, lip_ins(0), lip_ins(0));
    for (s = [28, 44, 60, 76, 92, 108, 124])
      groove(s);
    for (sx = [-1, 1])
      translate([x_at(s_top - 1), 0, z_at(s_top - 1)])
        rotate([0, th_at(s_top - 1), 0])
          translate([sx * (blade_w / 2 + wall + guard_flare - 2), 0, 0])
            cube([6, 4, 8], center = true);
    pin_hole();
  }
}

module tube(i) {
  s0 = s0_of(i);
  s1 = s1_of(i);
  sf = s0 + sh;
  sr = s1 - land - ramp;
  sl = s1 - land;
  // Wide root, narrow mouth. Bore uses the same widths, so the wall
  // stays 1 mm. The next shoulder is built at w1 and clears this bore
  // by `gap` at the mouth, then the lip is tighter than that shoulder.
  w0 = w_at(i);
  w1 = w_at(i + 1);
  difference() {
    union() {
      sweep(s0, sf, w0, blade_t, w0, blade_t, sh_ins(i), sh_ins(i));
      sweep(sf - 0.2, s1, w0, blade_t, w1, blade_t, body_ins(i), body_ins(i));
    }
    sweep(s0 - 0.4, sr, w0, blade_t, w1, blade_t, parent_bore(i + 1), parent_bore(i + 1));
    sweep(sr, sl, w1, blade_t, w1, blade_t, parent_bore(i + 1), lip_ins(i + 1));
    sweep(sl, s1 + 0.4, w1, blade_t, w1, blade_t, lip_ins(i + 1), lip_ins(i + 1));
  }
}

module tip_blade() {
  i = 3;
  s0 = s0_of(i);
  s1 = s1_of(i);
  sf = s0 + sh;
  sk = s1 - kiss;
  sn = s1 - nose;
  w0 = w_at(i);
  union() {
    sweep(s0, sf, w0, blade_t, w0, blade_t, sh_ins(i), sh_ins(i));
    // This segment stays a blade. It narrows only a little, then the
    // edge is cut back and the nose is left flat.
    sweep(sf - 0.2, sk, w0, blade_t, w0, blade_t, body_ins(i), body_ins(i));
    sweep(sk, sn, w0, blade_t, w0, blade_t, body_ins(i), body_ins(i), 1, 0.90, 1, 0.96);
    sweep(sn - 0.2, s1, w0, blade_t, w0, blade_t, body_ins(i), body_ins(i), 0.90, 0.90, 0.96, 0.96);
  }
}

module cap_shared() {
  difference() {
    union() {
      sweep(0, s_mouth - 0.2, blade_w, blade_t, blade_w, blade_t, -(wall + 1.3), -(wall + 1.3), round_grip = true);
      sweep(s_mouth - 0.5, s_plug - 1.6, blade_w, blade_t, blade_w, blade_t, plug_gap, plug_gap);
      sweep(s_plug - 1.6, s_plug, blade_w, blade_t, blade_w, blade_t, plug_gap, plug_gap + 0.35);
    }
    pin_hole();
  }
}

module place_local(s0) {
  rotate([0, -th_at(s0), 0])
    translate([-x_at(s0), 0, -z_at(s0)])
      children();
}

if (part == 0) place_local(s_mouth) handle_shared();
if (part == 1) place_local(s0_of(0)) tube(0);
if (part == 2) place_local(s0_of(1)) tube(1);
if (part == 3) place_local(s0_of(2)) tube(2);
if (part == 4) place_local(s0_of(3)) tip_blade();
if (part == 5) cap_shared();

// Desk does not export this. Used to see the drawn sword in one mesh.
if (part == 9) {
  handle_shared();
  tube(0);
  tube(1);
  tube(2);
  tip_blade();
  cap_shared();
}
