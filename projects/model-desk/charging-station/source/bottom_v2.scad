include <footprint.scad>

src       = "original/Device Charging Station v33 - bottom.stl";
outer_len = 254;                 // 10" outside length
sx        = outer_len / 245.62;
cut_z     = 7;                   // band removed from here up...
cut_h     = 8.2;                 // ...so the cavity under the lid is 38.1 mm

wall      = 4.5;
back_top  = 61.7;                // backrest height after lowering
back_end  = 52;                  // backrest height where it meets the end walls
rebuild_z = 44;                  // backrest is rebuilt above this (lid seat is below)
back_zone = 21;                  // y extent of the backrest band

flute_r     = 3;
flute_depth = 1.2;
flute_pitch = 7.5;
flute_z0    = 10;                // rounded bottom end of every flute
front_top   = 42.6;
y_max       = 96.27;

module footprint() scale([sx, 1]) polygon(footprint_pts);
module wall_ring() difference() { footprint(); offset(delta = -wall + 0.1) footprint(); }
module back_band() intersection() { wall_ring(); translate([-1, -1]) square([outer_len + 2, back_zone + 1]); }

module end_bands() intersection() {
    wall_ring();
    for (x = [-1, outer_len - 6]) translate([x, back_zone - 1]) square([7, y_max]);
}

end_top     = 42.6;
end_notch_y = 69;
end_notch_r = 4;
end_notch_z = 38.8;              // centre of the notch's round bottom
module end_notch(x) translate([x, end_notch_y, 0]) rotate([0, 90, 0])
    hull() {
        translate([-end_notch_z, 0, 0]) cylinder(r = end_notch_r, h = wall + 2, $fn = 32);
        translate([-end_top - 5, 0, 0]) cylinder(r = end_notch_r, h = wall + 2, $fn = 32);
    }

module original() scale([sx, 1, 1]) import(src);

module lowered() {
    intersection() { original(); translate([-1, -1, -1]) cube([300, 200, cut_z + 1]); }
    translate([0, 0, -cut_h])
        intersection() { original(); translate([-1, -1, cut_z + cut_h - 0.01]) cube([300, 200, 200]); }
}

// Backrest: a 4.5 mm wall with a full half-round top, following the back corners
// and easing down at each end.
r_top = wall / 2;
function ease(t) = sin(t * 90);
module post(p, h) translate([p[0] * sx, p[1], 0]) {
    translate([0, 0, rebuild_z - 1]) cylinder(r = r_top, h = h - r_top - rebuild_z + 1, $fn = 24);
    translate([0, 0, h - r_top]) sphere(r_top, $fn = 24);
}
left_c  = [20, 20];       left_r  = 20 - r_top;
right_c = [226.62, 19];   right_r = 19 - r_top;
a_left  = 188;  a_right = 352;   // stop short of the end walls so the lid still seats
step    = 4;
path = concat(
    [for (a = [a_left : step : 270]) [left_c + left_r * [cos(a), sin(a)],
                                      back_end + (back_top - back_end) * ease((a - a_left) / (270 - a_left))]],
    [for (a = [270 : step : a_right]) [right_c + right_r * [cos(a), sin(a)],
                                       back_end + (back_top - back_end) * ease((a_right - a) / (a_right - 270))]]
);
module backrest()
    for (i = [0 : len(path) - 2]) hull() { post(path[i][0], path[i][1]); post(path[i + 1][0], path[i + 1][1]); }

module body() {
    difference() {
        union() {
            lowered();
            // Fill the old ribs on the back wall, back corners and end walls.
            translate([0, 0, flute_z0]) linear_extrude(rebuild_z - flute_z0) back_band();
            translate([0, 0, flute_z0]) linear_extrude(end_top - flute_z0) end_bands();
        }
        for (x = [-1, outer_len - wall - 1]) end_notch(x);
        translate([0, 0, rebuild_z]) linear_extrude(50)
            intersection() {
                difference() { offset(delta = 3) footprint(); offset(delta = -wall + 0.1) footprint(); }
                translate([-5, -5]) square([outer_len + 10, back_zone + 5]);
            }
    }
    backrest();
}

module flute(top) {
    hull() {
        translate([0, 0, flute_z0]) sphere(flute_r, $fn = 32);
        translate([0, 0, top - flute_r]) sphere(flute_r, $fn = 32);
    }
}

// Positions of flutes evenly spaced and centred between a and b.
function flute_positions(a, b) =
    let(n = floor((b - a) / flute_pitch) + 1, s = (a + b - (n - 1) * flute_pitch) / 2)
    [for (i = [0 : n - 1]) s + i * flute_pitch];

off       = flute_r - flute_depth;
lower_end = front_top - 4;       // flutes stop below the lid line on front and ends
back_end_z = back_top - 7;       // and below the rounded top on the back

difference() {
    body();
    for (x = flute_positions(24, 231)) translate([x, -off, 0]) flute(back_end_z);           // back
    for (x = flute_positions(8, 246))  translate([x, y_max + off, 0]) flute(lower_end);     // front
    for (y = flute_positions(24, 89)) if (abs(y - end_notch_y) > end_notch_r + flute_r) {
        translate([-off, y, 0]) flute(lower_end);                                           // left end
        translate([outer_len + off, y, 0]) flute(lower_end);                                // right end
    }
}
