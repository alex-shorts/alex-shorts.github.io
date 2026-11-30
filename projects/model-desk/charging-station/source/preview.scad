p = "original/Device Charging Station v33 - ";

color("SteelBlue")  import(str(p, "bottom.stl"));
color("Orange")     translate([0, 115, 0])  import(str(p, "top.stl"));
color("SeaGreen")   translate([0, 225, 0])  import(str(p, "large divider.stl"));
color("IndianRed")  translate([0, 395, 0])  import(str(p, "small divider.stl"));
