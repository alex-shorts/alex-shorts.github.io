// Flat-fold snap case for a Crayola 24-count tuck box (about 97 x 71 x 28 mm).
// Millimetres, Z up. Outside face of every panel is on the bed (z = 0).
// Parts 0-5 are the separate flat panels.
// Part 7 is those panels joined by V-groove living hinges: the one-piece print, shown flat.
// Part 9 is the folded case, for a preview render.
part = 7;

carton_l = 97;
carton_w = 71;
carton_h = 28;
fit_xy = 1.5;
fit_z = 2.5;

inner_l = carton_l + 2 * fit_xy; // 100
inner_w = carton_w + 2 * fit_xy; // 74
inner_h = carton_h + fit_z;      // 30.5

wall = 1.2;
floor_t = 1.2;
// Extra 0.8 mm so a 1.2 mm outside ridge still leaves an 0.8 mm skin.
lid_t = 2.0;
wall_h = floor_t + inner_h; // 31.7
lid_top = wall_h + lid_t;   // 32.9
bite = 0.12;                // lid overlaps the wall tops so the seam stays shut

// V-groove on the inside of every fold. Each face is 45 deg to the bed, so the
// two faces meet when that panel folds 90 deg. The ligament is one 0.2 mm layer
// and 0.4 mm wide (twice its thickness); a sharp apex slices away to a slit.
ligament_t = 0.2;
ligament_w = 0.4;
hinge_join = 0.05;          // buried overlap so the net unions as one solid

// Arrow tabs. Neck clears the slot by 0.3 mm a side; the head hooks 0.4 mm a side.
tab_z0 = 12;
tab_z1 = 20;
tab_clear = 0.3;
tab_hook = 0.7;

eps = 0.02;
$fn = 32;

// Raised maze on the outside of every face. Outside is the bed (z = 0).
// The field is cut `ridge` deep; the path is left on the bed so it stands proud.
// maze_back is inside skin on the floor and walls (the lid is thickened instead)
// so the cut leaves 0.8 mm. Ridges are 2 mm on a 6 mm grid.
// On the shut box the recess runs to the corner, so the path crosses
// floor to all four walls and back wall to lid. The flat print keeps a margin
// so the living-hinge groove is not cut open.
// Shared crossings: x = 14, 20, 38, 50, 62, 80, 86 and y = 22, 28, 40, 52, 58.
// Bands at z = 6 and z = 24 run the full width of every wall and meet at the
// vertical corners. Front latch notches block x = 38 and x = 62; the finger
// notch breaks x = 50 on the lid lip. Those three still meet the lid by way of
// the floor and the back. x = 14, 20, 50, 80, and 86 run up the front to the lid.
maze_inset = 2;
// Shut box (part 9) runs the recess to the corner. The flat print keeps the
// margin so the living-hinge groove is not cut open.
rim = part == 9 ? 0 : maze_inset;
ridge = 1.2;
maze_back = 0.8;
pw = 2;

module tab_front_left() {
  neck_h = tab_z1 - tab_z0;
  // Neck passes through the slot. Head wings stay outside the wall face and hook it.
  translate([-wall, -wall, tab_z0])
    cube([wall, wall + 0.45, neck_h]);
  translate([-wall, -2.2, tab_z0 + 0.15])
    cube([wall, 1.15, neck_h - 0.3]);
  translate([-wall, -2.55, tab_z0 - tab_hook])
    cube([wall, 1.15, neck_h + 2 * tab_hook]);
}

module slot_front_left() {
  neck_h = tab_z1 - tab_z0;
  translate([-wall - 0.2, -wall - 0.2, tab_z0 - tab_clear])
    cube([wall + 0.4, wall + 0.55, neck_h + 2 * tab_clear]);
}

module slots() {
  slot_front_left();
  translate([inner_l, 0, 0]) mirror([1, 0, 0]) slot_front_left();
  translate([0, inner_w, 0]) mirror([0, 1, 0]) slot_front_left();
  translate([inner_l, inner_w, 0]) mirror([1, 0, 0]) mirror([0, 1, 0]) slot_front_left();
}

// Side relief so the arrow head can squeeze through the slot.
module relief_front_left() {
  translate([-wall, 0, tab_z0 - tab_hook - 0.9])
    cube([wall, 7, 0.8]);
  translate([-wall, 0, tab_z1 + tab_hook + 0.1])
    cube([wall, 7, 0.8]);
}

module left_tabs() {
  tab_front_left();
  translate([0, inner_w, 0]) mirror([0, 1, 0]) tab_front_left();
}

module right_tabs() {
  translate([inner_l, 0, 0]) mirror([1, 0, 0]) tab_front_left();
  translate([inner_l, inner_w, 0]) mirror([1, 0, 0]) mirror([0, 1, 0]) tab_front_left();
}

module left_reliefs() {
  relief_front_left();
  translate([0, inner_w, 0]) mirror([0, 1, 0]) relief_front_left();
}

module right_reliefs() {
  translate([inner_l, 0, 0]) mirror([1, 0, 0]) relief_front_left();
  translate([inner_l, inner_w, 0]) mirror([1, 0, 0]) mirror([0, 1, 0]) relief_front_left();
}

module floor_world() {
  difference() {
    union() {
      translate([-0.15, -0.15, 0])
        cube([inner_l + 0.3, inner_w + 0.3, floor_t]);
      floor_pad();
    }
    floor_maze_cut();
  }
}

module front_world() {
  difference() {
    union() {
      translate([0, -wall, 0])
        cube([inner_l, wall, wall_h]);
      // Ears wrap the end walls so the arrow slots have a home.
      translate([-wall, -wall, 0])
        cube([wall, wall + 0.2, wall_h]);
      translate([inner_l, -wall, 0])
        cube([wall, wall + 0.2, wall_h]);
      front_pad();
    }
    slots();
    // Through-notches for the lid tongues. Wider pocket at the bottom, open at the top.
    for (x = [27, 63]) {
      translate([x, -wall - 0.3, 29.0])
        cube([10, wall + 0.6, wall_h]);
      translate([x - 1.8, -wall - 0.3, 27.2])
        cube([13.6, wall + 0.6, 1.8]);
    }
    front_maze_cut();
  }
}

module back_world() {
  difference() {
    union() {
      translate([0, inner_w, 0])
        cube([inner_l, wall, wall_h]);
      translate([-wall, inner_w - 0.2, 0])
        cube([wall, wall + 0.2, wall_h]);
      translate([inner_l, inner_w - 0.2, 0])
        cube([wall, wall + 0.2, wall_h]);
      back_pad();
    }
    slots();
    back_maze_cut();
  }
}

module left_world() {
  difference() {
    union() {
      translate([-wall, 0, 0])
        cube([wall, inner_w, wall_h]);
      left_tabs();
      left_pad();
    }
    left_reliefs();
    left_maze_cut();
  }
}

module right_world() {
  difference() {
    union() {
      translate([inner_l, 0, 0])
        cube([wall, inner_w, wall_h]);
      right_tabs();
      right_pad();
    }
    right_reliefs();
    right_maze_cut();
  }
}

module lid_world() {
  // Overhangs carry the skirts. Skirts stop 0.35 mm outside the walls.
  x0 = -wall - 1.35;
  x1 = inner_l + wall + 1.35;
  y0 = -wall - 1.5;
  difference() {
    union() {
      translate([x0, y0, wall_h - bite])
        cube([x1 - x0, inner_w + wall - y0, lid_t + bite]);
      translate([6, y0, 27.4])
        cube([42 - 6, 1.15, wall_h - bite - 27.4 + 0.25]);
      translate([58, y0, 27.4])
        cube([36, 1.15, wall_h - bite - 27.4 + 0.25]);
      // Tongues drop into the front notches. Wings flare at 45 deg and catch the pocket.
      for (x = [27.6, 63.6]) {
        translate([x, -1.7, 27.35])
          cube([8.8, 1.55, wall_h - bite - 27.35 + 0.2]);
        hull() {
          translate([x, -1.7, 28.6])
            cube([8.8, 1.55, eps]);
          translate([x - 1.1, -1.7, 27.5])
            cube([11.0, 1.55, eps]);
        }
      }
      translate([x0, 4, 28.2])
        cube([1.0, inner_w - 8, wall_h - bite - 28.2 + 0.25]);
      translate([x1 - 1.0, 4, 28.2])
        cube([1.0, inner_w - 8, wall_h - bite - 28.2 + 0.25]);
    }
    // Finger notch through the front lip.
    translate([42, y0 - 0.5, 26])
      cube([16, 4.5, 10]);
    lid_maze_cut();
  }
}

// Inverse of the view.json pose. Outside face lands on z = 0.
module front_flat() {
  rotate([90, 0, 0])
    translate([0, wall, 0])
      front_world();
}
module back_flat() {
  rotate([-90, 0, 0])
    translate([0, -(inner_w + wall), 0])
      back_world();
}
module left_flat() {
  rotate([0, -90, 0])
    translate([wall, 0, 0])
      left_world();
}
module right_flat() {
  rotate([0, 90, 0])
    translate([-inner_l - wall, 0, 0])
      right_world();
}
module lid_flat() {
  rotate([-180, 0, 0])
    translate([0, -(inner_w + wall), -lid_top])
      lid_world();
}

// 45 deg cutter along a fold. toe is that panel's bed edge.
// max removes the side past a maximum toe; min removes the side past a minimum toe.
module extrude_x(x0, x1) {
  translate([x0, 0, 0])
    rotate([0, 90, 0])
      linear_extrude(height = x1 - x0, convexity = 6)
        children();
}
module extrude_y(y0, y1) {
  translate([0, y0, 0])
    rotate([-90, 0, 0])
      linear_extrude(height = y1 - y0, convexity = 6)
        children();
}
// Points are [-z, axis]. The cut face rises at 45 deg from (toe, ligament_t).
module poly_max(toe) {
  s = 8;
  polygon([
    [-ligament_t, toe],
    [-ligament_t, toe + 2],
    [-s, toe + 2],
    [-s, toe - (s - ligament_t)]
  ]);
}
module poly_min(toe) {
  s = 8;
  polygon([
    [-ligament_t, toe],
    [-ligament_t, toe - 2],
    [-s, toe - 2],
    [-s, toe + (s - ligament_t)]
  ]);
}
module cut_max_y(y_toe, x0, x1) { extrude_x(x0, x1) poly_max(y_toe); }
module cut_min_y(y_toe, x0, x1) { extrude_x(x0, x1) poly_min(y_toe); }
module cut_max_x(x_toe, y0, y1) {
  s = 8;
  extrude_y(y0, y1)
    polygon([
      [x_toe, -ligament_t],
      [x_toe + 2, -ligament_t],
      [x_toe + 2, -s],
      [x_toe - (s - ligament_t), -s]
    ]);
}
module cut_min_x(x_toe, y0, y1) {
  s = 8;
  extrude_y(y0, y1)
    polygon([
      [x_toe, -ligament_t],
      [x_toe - 2, -ligament_t],
      [x_toe - 2, -s],
      [x_toe + (s - ligament_t), -s]
    ]);
}

// Axis-aligned ridge volume. Square caps (pw by pw) so corners meet.
module keep_box(x0, y0, z0, x1, y1, z1) {
  translate([min(x0, x1) - pw / 2, min(y0, y1) - pw / 2, min(z0, z1) - pw / 2])
    cube([abs(x1 - x0) + pw, abs(y1 - y0) + pw, abs(z1 - z0) + pw]);
}

// Outside field, with the ridge path left behind. Portals share coordinates
// across a hinge: x = 14, 38, 62, 86 between floor, front, back, and lid;
// y = 22, 40, 58 between floor, both end walls, and the lid.
module floor_maze_cut() {
  difference() {
    translate([rim, rim, -eps])
      cube([inner_l - 2 * rim, inner_w - 2 * rim, ridge + eps]);
    union() {
      keep_box(8, 10, -1, 74, 10, ridge + 1);
      keep_box(80, 10, -1, 92, 10, ridge + 1);
      keep_box(14, 16, -1, 74, 16, ridge + 1);
      keep_box(-8, 22, -1, 74, 22, ridge + 1);
      keep_box(92, 22, -1, 108, 22, ridge + 1);
      keep_box(14, 28, -1, 38, 28, ridge + 1);
      keep_box(44, 28, -1, 68, 28, ridge + 1);
      keep_box(20, 34, -1, 26, 34, ridge + 1);
      keep_box(50, 34, -1, 68, 34, ridge + 1);
      keep_box(74, 34, -1, 86, 34, ridge + 1);
      keep_box(-8, 40, -1, 8, 40, ridge + 1);
      keep_box(14, 40, -1, 20, 40, ridge + 1);
      keep_box(38, 40, -1, 44, 40, ridge + 1);
      keep_box(50, 40, -1, 108, 40, ridge + 1);
      keep_box(14, 46, -1, 20, 46, ridge + 1);
      keep_box(32, 46, -1, 92, 46, ridge + 1);
      keep_box(32, 52, -1, 86, 52, ridge + 1);
      keep_box(-8, 58, -1, 8, 58, ridge + 1);
      keep_box(14, 58, -1, 86, 58, ridge + 1);
      keep_box(92, 58, -1, 108, 58, ridge + 1);
      keep_box(8, 64, -1, 92, 64, ridge + 1);
      keep_box(8, 10, -1, 8, 64, ridge + 1);
      keep_box(14, -6, -1, 14, 10, ridge + 1);
      keep_box(14, 28, -1, 14, 40, ridge + 1);
      keep_box(14, 46, -1, 14, 58, ridge + 1);
      keep_box(14, 64, -1, 14, 80, ridge + 1);
      keep_box(20, 34, -1, 20, 40, ridge + 1);
      keep_box(20, 46, -1, 20, 52, ridge + 1);
      keep_box(26, 34, -1, 26, 58, ridge + 1);
      keep_box(32, 28, -1, 32, 46, ridge + 1);
      keep_box(38, -6, -1, 38, 10, ridge + 1);
      keep_box(38, 28, -1, 38, 40, ridge + 1);
      keep_box(38, 64, -1, 38, 80, ridge + 1);
      keep_box(44, 28, -1, 44, 40, ridge + 1);
      keep_box(62, -6, -1, 62, 10, ridge + 1);
      keep_box(62, 64, -1, 62, 80, ridge + 1);
      keep_box(68, 28, -1, 68, 34, ridge + 1);
      keep_box(74, 10, -1, 74, 16, ridge + 1);
      keep_box(74, 22, -1, 74, 34, ridge + 1);
      keep_box(80, 10, -1, 80, 34, ridge + 1);
      keep_box(86, -6, -1, 86, 10, ridge + 1);
      keep_box(86, 16, -1, 86, 34, ridge + 1);
      keep_box(86, 52, -1, 86, 58, ridge + 1);
      keep_box(86, 64, -1, 86, 80, ridge + 1);
      keep_box(92, 10, -1, 92, 40, ridge + 1);
      keep_box(92, 46, -1, 92, 64, ridge + 1);
      // Face-to-face lines: front lip, across the floor, off the back lip.
      keep_box(20, -6, -1, 20, 80, ridge + 1);
      keep_box(50, -6, -1, 50, 80, ridge + 1);
      keep_box(80, -6, -1, 80, 80, ridge + 1);
      keep_box(-8, 28, -1, 108, 28, ridge + 1);
      keep_box(-8, 52, -1, 108, 52, ridge + 1);
    }
  }
}

module floor_pad() {
  inset = part == 9 ? -0.15 : 0;
  translate([inset, inset, floor_t - eps])
    cube([inner_l - 2 * inset, inner_w - 2 * inset, maze_back + eps]);
}

module front_maze_cut() {
  depth = wall + 2 * eps;
  difference() {
    union() {
      top = part == 9 ? 26.4 : 24;
      translate([4, -wall - eps, rim])
        cube([inner_l - 8, depth, top - rim]);
      if (part == 9) {
        // Corner bands. Depth stays inside the main wall; ears and latches stay.
        translate([-eps, -wall - eps, 4.2])
          cube([inner_l + 2 * eps, depth, 3.6]);
        translate([-eps, -wall - eps, 22.2])
          cube([inner_l + 2 * eps, depth, 3.6]);
        for (x = [14, 20, 50, 80, 86])
          translate([x - 3, -wall - eps, 26.2])
            cube([6, depth, wall_h - 26.2 + eps]);
      }
    }
    union() {
      keep_box(14, -wall - 1, 6, 92, 1, 6);
      keep_box(20, -wall - 1, 12, 26, 1, 12);
      keep_box(38, -wall - 1, 12, 44, 1, 12);
      keep_box(50, -wall - 1, 12, 92, 1, 12);
      keep_box(8, -wall - 1, 18, 26, 1, 18);
      keep_box(32, -wall - 1, 18, 92, 1, 18);
      keep_box(8, -wall - 1, 6, 8, 1, 18);
      keep_box(14, -wall - 1, -10, 14, 1, wall_h + 2);
      keep_box(26, -wall - 1, 12, 26, 1, 18);
      keep_box(32, -wall - 1, 6, 32, 1, 18);
      keep_box(38, -wall - 1, -10, 38, 1, 6);
      keep_box(44, -wall - 1, 6, 44, 1, 12);
      keep_box(62, -wall - 1, -10, 62, 1, 6);
      keep_box(86, -wall - 1, -10, 86, 1, wall_h + 2);
      keep_box(92, -wall - 1, 12, 92, 1, 18);
      keep_box(20, -wall - 1, -10, 20, 1, wall_h + 2);
      keep_box(50, -wall - 1, -10, 50, 1, wall_h + 2);
      keep_box(80, -wall - 1, -10, 80, 1, wall_h + 2);
      keep_box(-2, -wall - 1, 6, inner_l + 2, 1, 6);
      keep_box(-2, -wall - 1, 24, inner_l + 2, 1, 24);
    }
  }
}

module front_pad() {
  if (part == 9) {
    translate([3.6, -eps, 0])
      cube([inner_l - 7.2, maze_back + eps, 26.4 + eps]);
    translate([0, -eps, 4.0])
      cube([inner_l, maze_back + eps, 4.0]);
    translate([0, -eps, 22.0])
      cube([inner_l, maze_back + eps, 4.0]);
    for (x = [14, 20, 50, 80, 86])
      translate([x - 3.4, -eps, 26])
        cube([6.8, maze_back + eps, wall_h - 26 + eps]);
  } else {
    translate([3.6, -eps, maze_inset - 0.2])
      cube([inner_l - 7.2, maze_back + eps, 24 - maze_inset + 0.4]);
  }
}

module back_maze_cut() {
  y0 = inner_w - eps;
  difference() {
    union() {
      translate([8, y0, rim])
        cube([inner_l - 16, wall + 2 * eps, wall_h - 2 * rim]);
      if (part == 9) {
        translate([-eps, y0, 4.2])
          cube([inner_l + 2 * eps, wall + 2 * eps, 3.6]);
        translate([-eps, y0, 22.2])
          cube([inner_l + 2 * eps, wall + 2 * eps, 3.6]);
      }
    }
    union() {
      keep_box(14, inner_w - 1, 6, 86, inner_w + wall + 1, 6);
      keep_box(14, inner_w - 1, 12, 50, inner_w + wall + 1, 12);
      keep_box(62, inner_w - 1, 12, 86, inner_w + wall + 1, 12);
      keep_box(14, inner_w - 1, 18, 50, inner_w + wall + 1, 18);
      keep_box(56, inner_w - 1, 18, 86, inner_w + wall + 1, 18);
      keep_box(14, inner_w - 1, 24, 86, inner_w + wall + 1, 24);
      keep_box(14, inner_w - 1, -10, 14, inner_w + wall + 1, 12);
      keep_box(14, inner_w - 1, 18, 14, inner_w + wall + 1, 40);
      keep_box(38, inner_w - 1, -10, 38, inner_w + wall + 1, 6);
      keep_box(38, inner_w - 1, 24, 38, inner_w + wall + 1, 40);
      keep_box(56, inner_w - 1, 6, 56, inner_w + wall + 1, 18);
      keep_box(62, inner_w - 1, -10, 62, inner_w + wall + 1, 6);
      keep_box(62, inner_w - 1, 24, 62, inner_w + wall + 1, 40);
      keep_box(86, inner_w - 1, -10, 86, inner_w + wall + 1, 12);
      keep_box(86, inner_w - 1, 18, 86, inner_w + wall + 1, 40);
      keep_box(20, inner_w - 1, -10, 20, inner_w + wall + 1, 40);
      keep_box(50, inner_w - 1, -10, 50, inner_w + wall + 1, 40);
      keep_box(80, inner_w - 1, -10, 80, inner_w + wall + 1, 40);
      keep_box(-2, inner_w - 1, 6, inner_l + 2, inner_w + wall + 1, 6);
      keep_box(-2, inner_w - 1, 24, inner_l + 2, inner_w + wall + 1, 24);
    }
  }
}

module back_pad() {
  z0 = part == 9 ? 0 : maze_inset - 0.2;
  translate([7.6, inner_w - maze_back, z0])
    cube([inner_l - 15.2, maze_back + eps, wall_h - z0 + (part == 9 ? eps : 0.2)]);
  if (part == 9) {
    translate([0, inner_w - maze_back, 4.0])
      cube([inner_l, maze_back + eps, 4.0]);
    translate([0, inner_w - maze_back, 22.0])
      cube([inner_l, maze_back + eps, 4.0]);
  }
}

module left_maze_cut() {
  difference() {
    union() {
      translate([-wall - eps, 10, rim])
        cube([wall + 2 * eps, inner_w - 20, (part == 9 ? wall_h + eps : wall_h - 0.3) - rim]);
      if (part == 9) {
        translate([-wall - eps, -eps, 4.2])
          cube([wall + 2 * eps, inner_w + 2 * eps, 3.6]);
        translate([-wall - eps, -eps, 22.2])
          cube([wall + 2 * eps, inner_w + 2 * eps, 3.6]);
      }
    }
    union() {
      keep_box(-wall - 1, 22, 6, 1, 34, 6);
      keep_box(-wall - 1, 40, 6, 1, 58, 6);
      keep_box(-wall - 1, 46, 12, 1, 52, 12);
      keep_box(-wall - 1, 46, 18, 1, 52, 18);
      keep_box(-wall - 1, 16, 24, 1, 22, 24);
      keep_box(-wall - 1, 28, 24, 1, 58, 24);
      keep_box(-wall - 1, 16, 6, 1, 16, 24);
      keep_box(-wall - 1, 22, -10, 1, 22, 40);
      keep_box(-wall - 1, 28, 6, 1, 28, 24);
      keep_box(-wall - 1, 34, 6, 1, 34, 18);
      keep_box(-wall - 1, 40, -10, 1, 40, 18);
      keep_box(-wall - 1, 40, 24, 1, 40, 40);
      keep_box(-wall - 1, 46, 18, 1, 46, 24);
      keep_box(-wall - 1, 52, 12, 1, 52, 18);
      keep_box(-wall - 1, 58, -10, 1, 58, 40);
      keep_box(-wall - 1, 28, -10, 1, 28, wall_h + 2);
      keep_box(-wall - 1, 52, -10, 1, 52, wall_h + 2);
      keep_box(-wall - 1, -2, 6, 1, inner_w + 2, 6);
      keep_box(-wall - 1, -2, 24, 1, inner_w + 2, 24);
    }
  }
}

module left_pad() {
  z0 = part == 9 ? 0 : maze_inset - 0.2;
  translate([-eps, 9.6, z0])
    cube([maze_back + eps, inner_w - 19.2, wall_h - z0 + eps]);
  if (part == 9) {
    translate([-eps, 0, 4.0])
      cube([maze_back + eps, inner_w, 4.0]);
    translate([-eps, 0, 22.0])
      cube([maze_back + eps, inner_w, 4.0]);
  }
}

module right_maze_cut() {
  x0 = inner_l - eps;
  difference() {
    union() {
      translate([x0, 10, rim])
        cube([wall + 2 * eps, inner_w - 20, (part == 9 ? wall_h + eps : wall_h - 0.3) - rim]);
      if (part == 9) {
        translate([x0, -eps, 4.2])
          cube([wall + 2 * eps, inner_w + 2 * eps, 3.6]);
        translate([x0, -eps, 22.2])
          cube([wall + 2 * eps, inner_w + 2 * eps, 3.6]);
      }
    }
    union() {
      keep_box(inner_l - 1, 22, 6, inner_l + wall + 1, 58, 6);
      keep_box(inner_l - 1, 28, 12, inner_l + wall + 1, 52, 12);
      keep_box(inner_l - 1, 22, 18, inner_l + wall + 1, 40, 18);
      keep_box(inner_l - 1, 16, 24, inner_l + wall + 1, 58, 24);
      keep_box(inner_l - 1, 16, 6, inner_l + wall + 1, 16, 24);
      keep_box(inner_l - 1, 22, -10, inner_l + wall + 1, 22, 18);
      keep_box(inner_l - 1, 22, 24, inner_l + wall + 1, 22, 40);
      keep_box(inner_l - 1, 40, -10, inner_l + wall + 1, 40, 6);
      keep_box(inner_l - 1, 40, 24, inner_l + wall + 1, 40, 40);
      keep_box(inner_l - 1, 46, 12, inner_l + wall + 1, 46, 24);
      keep_box(inner_l - 1, 52, 12, inner_l + wall + 1, 52, 18);
      keep_box(inner_l - 1, 58, -10, inner_l + wall + 1, 58, 40);
      keep_box(inner_l - 1, 28, -10, inner_l + wall + 1, 28, wall_h + 2);
      keep_box(inner_l - 1, 52, -10, inner_l + wall + 1, 52, wall_h + 2);
      keep_box(inner_l - 1, -2, 6, inner_l + wall + 1, inner_w + 2, 6);
      keep_box(inner_l - 1, -2, 24, inner_l + wall + 1, inner_w + 2, 24);
    }
  }
}

module right_pad() {
  z0 = part == 9 ? 0 : maze_inset - 0.2;
  translate([inner_l - maze_back, 9.6, z0])
    cube([maze_back + eps, inner_w - 19.2, wall_h - z0 + eps]);
  if (part == 9) {
    translate([inner_l - maze_back, 0, 4.0])
      cube([maze_back + eps, inner_w, 4.0]);
    translate([inner_l - maze_back, 0, 22.0])
      cube([maze_back + eps, inner_w, 4.0]);
  }
}

module lid_maze_cut() {
  x0 = -wall - 1.35;
  x1 = inner_l + wall + 1.35;
  y0 = -wall - 1.5;
  difference() {
    translate([x0 + (part == 9 ? 0 : 0.6), y0 + (part == 9 ? 0 : 0.6), lid_top - ridge])
      cube([
        x1 - x0 - (part == 9 ? 0 : 1.2),
        (part == 9 ? inner_w + wall : inner_w + wall - maze_inset) - (y0 + (part == 9 ? 0 : 0.6)),
        ridge + eps
      ]);
    union() {
      keep_box(8, 10, lid_top - ridge - 1, 38, 10, lid_top + 1);
      keep_box(44, 10, lid_top - ridge - 1, 50, 10, lid_top + 1);
      keep_box(56, 10, lid_top - ridge - 1, 74, 10, lid_top + 1);
      keep_box(80, 10, lid_top - ridge - 1, 92, 10, lid_top + 1);
      keep_box(14, 16, lid_top - ridge - 1, 32, 16, lid_top + 1);
      keep_box(62, 16, lid_top - ridge - 1, 80, 16, lid_top + 1);
      keep_box(-8, 22, lid_top - ridge - 1, 14, 22, lid_top + 1);
      keep_box(62, 22, lid_top - ridge - 1, 86, 22, lid_top + 1);
      keep_box(92, 22, lid_top - ridge - 1, 108, 22, lid_top + 1);
      keep_box(62, 28, lid_top - ridge - 1, 80, 28, lid_top + 1);
      keep_box(44, 34, lid_top - ridge - 1, 86, 34, lid_top + 1);
      keep_box(-8, 40, lid_top - ridge - 1, 8, 40, lid_top + 1);
      keep_box(50, 40, lid_top - ridge - 1, 68, 40, lid_top + 1);
      keep_box(74, 40, lid_top - ridge - 1, 80, 40, lid_top + 1);
      keep_box(92, 40, lid_top - ridge - 1, 108, 40, lid_top + 1);
      keep_box(26, 46, lid_top - ridge - 1, 32, 46, lid_top + 1);
      keep_box(38, 46, lid_top - ridge - 1, 68, 46, lid_top + 1);
      keep_box(20, 52, lid_top - ridge - 1, 86, 52, lid_top + 1);
      keep_box(-8, 58, lid_top - ridge - 1, 8, 58, lid_top + 1);
      keep_box(20, 58, lid_top - ridge - 1, 86, 58, lid_top + 1);
      keep_box(92, 58, lid_top - ridge - 1, 108, 58, lid_top + 1);
      keep_box(8, 64, lid_top - ridge - 1, 92, 64, lid_top + 1);
      keep_box(8, 10, lid_top - ridge - 1, 8, 22, lid_top + 1);
      keep_box(8, 28, lid_top - ridge - 1, 8, 64, lid_top + 1);
      keep_box(14, 22, lid_top - ridge - 1, 14, 80, lid_top + 1);
      keep_box(20, 16, lid_top - ridge - 1, 20, 58, lid_top + 1);
      keep_box(26, 22, lid_top - ridge - 1, 26, 46, lid_top + 1);
      keep_box(32, 16, lid_top - ridge - 1, 32, 46, lid_top + 1);
      keep_box(38, -6, lid_top - ridge - 1, 38, 46, lid_top + 1);
      keep_box(38, 64, lid_top - ridge - 1, 38, 80, lid_top + 1);
      keep_box(44, 10, lid_top - ridge - 1, 44, 40, lid_top + 1);
      keep_box(50, 10, lid_top - ridge - 1, 50, 28, lid_top + 1);
      keep_box(56, 10, lid_top - ridge - 1, 56, 34, lid_top + 1);
      keep_box(62, -6, lid_top - ridge - 1, 62, 16, lid_top + 1);
      keep_box(14, -6, lid_top - ridge - 1, 14, 16, lid_top + 1);
      keep_box(86, -6, lid_top - ridge - 1, 86, 16, lid_top + 1);
      keep_box(62, 22, lid_top - ridge - 1, 62, 28, lid_top + 1);
      keep_box(62, 64, lid_top - ridge - 1, 62, 80, lid_top + 1);
      keep_box(68, 40, lid_top - ridge - 1, 68, 46, lid_top + 1);
      keep_box(74, 40, lid_top - ridge - 1, 74, 52, lid_top + 1);
      keep_box(80, 10, lid_top - ridge - 1, 80, 16, lid_top + 1);
      keep_box(80, 40, lid_top - ridge - 1, 80, 46, lid_top + 1);
      keep_box(86, 16, lid_top - ridge - 1, 86, 52, lid_top + 1);
      keep_box(86, 64, lid_top - ridge - 1, 86, 80, lid_top + 1);
      keep_box(92, 10, lid_top - ridge - 1, 92, 64, lid_top + 1);
      keep_box(20, -6, lid_top - ridge - 1, 20, 80, lid_top + 1);
      keep_box(50, 3, lid_top - ridge - 1, 50, 80, lid_top + 1);
      keep_box(80, -6, lid_top - ridge - 1, 80, 80, lid_top + 1);
      keep_box(-8, 28, lid_top - ridge - 1, 108, 28, lid_top + 1);
      keep_box(-8, 52, lid_top - ridge - 1, 108, 52, lid_top + 1);
    }
  }
}

// One flat piece. Panel edges are the 45 deg faces. Only the ligament joins them.
module flat_net() {
  toe = floor_t - ligament_t;
  front_toe = -(toe + ligament_w);
  back_toe = inner_w + toe + ligament_w;
  left_toe = -(toe + ligament_w);
  right_toe = inner_l + toe + ligament_w;
  back_rim = back_toe + wall_h;
  lid_toe = back_rim + ligament_w;
  x0 = -toe - 2;
  x1 = inner_l + toe + 2;
  y0 = -toe - 2;
  y1 = inner_w + toe + 2;
  wx0 = -wall - 1;
  wx1 = inner_l + wall + 1;

  difference() {
    union() {
      translate([-toe, -toe, 0])
        cube([inner_l + 2 * toe, inner_w + 2 * toe, floor_t]);
      floor_pad();
    }
    cut_min_y(-toe, x0, x1);
    cut_max_y(inner_w + toe, x0, x1);
    cut_min_x(-toe, y0, y1);
    cut_max_x(inner_l + toe, y0, y1);
    floor_maze_cut();
  }
  difference() {
    translate([0, front_toe, 0]) front_flat();
    cut_max_y(front_toe, wx0, wx1);
  }
  difference() {
    translate([0, back_toe, 0]) back_flat();
    cut_min_y(back_toe, wx0, wx1);
    cut_max_y(back_rim, wx0, wx1);
  }
  difference() {
    translate([left_toe, 0, 0]) left_flat();
    cut_max_x(left_toe, y0, y1);
  }
  difference() {
    translate([right_toe, 0, 0]) right_flat();
    cut_min_x(right_toe, y0, y1);
  }
  difference() {
    translate([0, lid_toe, 0]) lid_flat();
    cut_min_y(lid_toe, -wall - 3, inner_l + wall + 3);
  }
  translate([-wall, front_toe - hinge_join, 0])
    cube([inner_l + 2 * wall, ligament_w + 2 * hinge_join, ligament_t]);
  translate([-wall, back_toe - ligament_w - hinge_join, 0])
    cube([inner_l + 2 * wall, ligament_w + 2 * hinge_join, ligament_t]);
  translate([left_toe - hinge_join, 0, 0])
    cube([ligament_w + 2 * hinge_join, inner_w, ligament_t]);
  translate([right_toe - ligament_w - hinge_join, 0, 0])
    cube([ligament_w + 2 * hinge_join, inner_w, ligament_t]);
  translate([-wall, back_rim - hinge_join, 0])
    cube([inner_l + 2 * wall, ligament_w + 2 * hinge_join, ligament_t]);
}

module folded() {
  floor_world();
  front_world();
  back_world();
  left_world();
  right_world();
  lid_world();
}

if (part == 0) floor_world();
if (part == 1) lid_flat();
if (part == 2) front_flat();
if (part == 3) back_flat();
if (part == 4) left_flat();
if (part == 5) right_flat();
if (part == 7) flat_net();
if (part == 9) folded();
