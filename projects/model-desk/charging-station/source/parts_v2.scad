p     = "original/Device Charging Station v33 - ";
sx    = 254 / 245.62;
names = ["top", "large divider", "small divider", "small divider"];

part = 0; // 0 top, 1 large divider, 2 small divider, 3 short (3") divider

short_h = 76.2;   // 3" tall
band_y  = 25;     // removed from the plain middle of the small divider (20..80)

module src(i) scale([sx, 1, 1]) import(str(p, names[i], ".stl"));

if (part < 3) src(part);
else {
    cut = 114.3 - short_h;
    intersection() { src(2); translate([-1, -1, -1]) cube([300, band_y + 1, 20]); }
    translate([0, -cut, 0])
        intersection() { src(2); translate([-1, band_y + cut - 0.01, -1]) cube([300, 200, 20]); }
}
