"""Build print-ready Bambu Studio plate projects (.3mf) from STLs and a layout file.

    python make_3mf.py layout.json [--check]

layout.json:
{
  "folder": "C:/path/to/PRINT v3",          # STLs live here; plate .3mf files are written here
  "nozzle": "0.4",                           # X2D nozzle installed (sync in Bambu Studio to confirm)
  "process": null,                           # optional preset name; default picked from the nozzle
  "part_filament": "Bambu PLA Basic",        # optional, default shown
  "support_filament": "Bambu Support For PLA/PETG",   # used by plates with "supports": true
  "support_material": "all",                 # "all" = whole support in support filament (default);
                                             # "interface" = PLA trees + contact layer (detaches on trees)
  "part_filament": "Bambu PLA Matte",        # match what is loaded in the AMS (Sync info shows it)
  "strength": "lean",                        # lean (default: 8% gyroid, 4 top) | standard | strong; per plate too
  "overrides": {"top_shell_layers": "3"},    # optional raw process settings, all plates (or per plate)
  "plates": [
    {"name": "plate 1 - base", "objects": {"base v3.stl": [128, 88]}, "supports": true, "tower": [98, 185]},
    {"name": "plate 2 - lid",  "objects": ["lid v3.stl", "divider v3.stl"]}
  ]
}
objects: dict of STL -> [x, y] footprint centre on the 256 x 256 bed, or a list to auto-stack along y.

The Bambu CLI only applies the leaf of each preset and writes partial filament arrays, so the full
inherit/include chains are flattened here and patched into the project. --check reloads each file
through the CLI (exit 0 = Bambu Studio can open it).
"""
import glob, json, os, re, struct, subprocess, sys, zipfile

EXE = r"C:\Program Files\Bambu Studio\bambu-studio.exe"
PROFILES = r"C:\Program Files\Bambu Studio\resources\profiles\BBL"
BED = 256
PROCESS_FOR_NOZZLE = {
    "0.2": "0.12mm Balanced Quality @BBL X2D 0.2 nozzle",
    "0.4": "0.20mm Standard @BBL X2D",
    "0.6": "0.30mm Standard @BBL X2D 0.6 nozzle",
    "0.8": "0.40mm Standard @BBL X2D 0.8 nozzle",
}
BASE_OVERRIDES = {"enable_support": "0", "brim_type": "no_brim", "elefant_foot_compensation": "0.15"}
PROFILES_BY_STRENGTH = {
    "lean": {"sparse_infill_density": "8%", "sparse_infill_pattern": "gyroid", "top_shell_layers": "4"},
    "standard": {},                                                        # Bambu's 0.20 Standard as shipped
    "strong": {"wall_loops": "4", "sparse_infill_density": "25%", "sparse_infill_pattern": "gyroid"},
}
SKIP = {"name", "inherits", "from", "instantiation", "setting_id", "type", "include", "description",
        "compatible_printers", "compatible_printers_condition", "compatible_prints", "compatible_prints_condition"}
VARIANT = "Direct Drive Standard"

by_name, path_of = {}, {}
for f in glob.glob(os.path.join(PROFILES, "**", "*.json"), recursive=True):
    try:
        j = json.load(open(f, encoding="utf-8"))
    except Exception:
        continue
    if isinstance(j, dict) and "name" in j:
        by_name.setdefault(j["name"], j)
        path_of.setdefault(j["name"], f)


def flatten(name):
    j = by_name[name]
    out = flatten(j["inherits"]) if j.get("inherits") else {}
    for inc in j.get("include", []):
        out.update(flatten(inc))
    out.update({k: v for k, v in j.items() if k not in SKIP and not k.endswith("_settings_id")})
    return out


def filament_block(names):
    """One value per filament for every filament key (the X2D's Direct Drive Standard variant)."""
    flats = [flatten(n) for n in names]
    picks = []
    for f in flats:
        variants = f.get("filament_extruder_variant") or [VARIANT]
        picks.append((len(variants), variants.index(VARIANT) if VARIANT in variants else 0))
    out = {}
    for k in set().union(*flats):
        vals = [f.get(k) for f in flats]
        if any(v is None for v in vals):
            continue
        row = []
        for v, (n, i) in zip(vals, picks):
            v = v if isinstance(v, list) else [v]
            row.append(v[i] if len(v) == n and n > 1 else v[0])
        out[k] = row
    out["filament_extruder_variant"] = [VARIANT] * len(names)
    out["filament_self_index"] = [str(i + 1) for i in range(len(names))]
    out["filament_settings_id"] = list(names)
    out["filament_colour"] = ["#00AE42", "#F2F2F2", "#3F7FBF", "#F0A030"][: len(names)]
    out["default_filament_colour"] = [""] * len(names)
    out["filament_map"] = ["1"] * len(names)
    return out


def stl_footprint(path):
    data = open(path, "rb").read()
    n = struct.unpack_from("<I", data, 80)[0]
    if 84 + 50 * n == len(data):
        pts = [struct.unpack_from("<3f", data, 84 + 50 * i + 12 + 12 * k) for i in range(n) for k in range(3)]
    else:
        pts = [tuple(map(float, m)) for m in re.findall(rb"vertex\s+(\S+)\s+(\S+)\s+(\S+)", data)]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return max(xs) - min(xs), max(ys) - min(ys)


def auto_stack(folder, names, gap=10):
    sizes = [stl_footprint(os.path.join(folder, n)) for n in names]
    total = sum(s[1] for s in sizes) + gap * (len(names) - 1)
    if total > BED or max(s[0] for s in sizes) > BED:
        sys.exit(f"auto-stack does not fit the {BED} mm bed: {names} need {total:.0f} mm; split the plate")
    y, out = (BED - total) / 2, {}
    for n, (w, d) in zip(names, sizes):
        out[n] = (BED / 2, y + d / 2)
        y += d + gap
    return out


def vertex_bounds(xml):
    v = [tuple(map(float, m)) for m in re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', xml)]
    return [min(p[i] for p in v) for i in range(3)], [max(p[i] for p in v) for i in range(3)]


def cli_export(machine, process, filaments, stls, out):
    cmd = [EXE, "--load-settings", path_of[machine] + ";" + path_of[process],
           "--load-filaments", ";".join(path_of[f] for f in filaments), "--export-3mf", out] + stls
    subprocess.run(cmd, check=True)


def patch(path, centres, machine, process, filaments, changed):
    zin = zipfile.ZipFile(path)
    files = {n: zin.read(n) for n in zin.namelist()}
    zin.close()
    model = files["3D/3dmodel.model"].decode()
    msets = files["Metadata/model_settings.config"].decode()

    names = dict(re.findall(r'<object id="(\d+)">\s*<metadata key="name" value="([^"]+)"', msets))
    comps = dict(re.findall(r'<object id="(\d+)"[^>]*>\s*<components>\s*<component p:path="([^"]+)"', model))
    for oid, name in names.items():
        m = list(map(float, re.search(rf'<object id="{oid}">.*?<metadata key="matrix" value="([^"]+)"',
                                      msets, re.S).group(1).split()))
        lo, hi = vertex_bounds(files[comps[oid].lstrip("/")].decode())
        lo = [lo[i] + m[4 * i + 3] for i in range(3)]
        hi = [hi[i] + m[4 * i + 3] for i in range(3)]
        cx, cy = centres[name]
        t = (cx - (lo[0] + hi[0]) / 2, cy - (lo[1] + hi[1]) / 2, -lo[2])
        model = re.sub(rf'(<item objectid="{oid}"[^>]*transform=")[^"]+"',
                       lambda mm: mm.group(1) + "1 0 0 0 1 0 0 0 1 %.4f %.4f %.4f\"" % t, model)
    files["3D/3dmodel.model"] = model.encode()

    instances = "".join(
        f'\n    <model_instance>\n      <metadata key="object_id" value="{oid}"/>\n'
        f'      <metadata key="instance_id" value="0"/>\n    </model_instance>' for oid in names)
    msets = re.sub(r"\s*<model_instance>.*?</model_instance>", "", msets, flags=re.S)
    anchor = '<metadata key="pick_file" value="Metadata/pick_1.png"/>'
    files["Metadata/model_settings.config"] = msets.replace(anchor, anchor + instances).encode()

    ps = json.loads(files["Metadata/project_settings.config"].decode())
    for name in (machine, process):
        for k, v in flatten(name).items():
            if k in ps and isinstance(ps[k], list) and not isinstance(v, list):
                v = [v] * len(ps[k])
            ps[k] = v
    # keys the CLI leaves out are nullable per-filament overrides; adding them crashes Bambu Studio
    ps.update({k: v for k, v in filament_block(filaments).items() if k in ps})
    ps.update(changed)
    ps["print_settings_id"], ps["printer_settings_id"] = process, machine
    ps["different_settings_to_system"] = [";".join(changed)] + [""] * len(filaments) + [""]
    files["Metadata/project_settings.config"] = json.dumps(ps, indent=4).encode()

    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for n, d in files.items():
            z.writestr(n, d)


def load_check(path):
    r = subprocess.run([EXE, "--export-3mf", os.path.join(os.environ.get("TEMP", "."), "bb_chk.3mf"), path])
    return r.returncode


def main():
    cfg = json.load(open(sys.argv[1], encoding="utf-8"))
    folder, nozzle = cfg["folder"], cfg.get("nozzle", "0.4")
    machine = f"Bambu Lab X2D {nozzle} nozzle"
    process = cfg.get("process") or PROCESS_FOR_NOZZLE[nozzle]
    part_fil = f'{cfg.get("part_filament", "Bambu PLA Basic")} @BBL X2D {nozzle} nozzle'
    sup_fil = f'{cfg.get("support_filament", "Bambu Support For PLA/PETG")} @BBL X2D {nozzle} nozzle'
    for n in (machine, process, part_fil, sup_fil):
        if n not in by_name:
            sys.exit(f"preset not found: {n!r} (check the name inside the profile json, not the file name)")

    for old in glob.glob(os.path.join(folder, "plate *.3mf")):
        os.remove(old)
    for plate in cfg["plates"]:
        objs = plate["objects"]
        centres = auto_stack(folder, objs) if isinstance(objs, list) else {k: tuple(v) for k, v in objs.items()}
        strength = plate.get("strength", cfg.get("strength", "lean"))
        changed = {**BASE_OVERRIDES, **PROFILES_BY_STRENGTH[strength], **cfg.get("overrides", {})}
        filaments = [part_fil]
        if plate.get("supports"):
            filaments.append(sup_fil)
            tx, ty = plate.get("tower", [98, 185])
            # interface-only on PLA trees detached in a real print; whole support in filament 2 is the default
            body = "1" if plate.get("support_material", cfg.get("support_material")) == "interface" else "2"
            changed.update({
                "enable_support": "1", "support_type": "tree(auto)", "support_on_build_plate_only": "1",
                "support_filament": body, "support_interface_filament": "2",
                "support_top_z_distance": "0", "support_interface_spacing": "0",
                "enable_prime_tower": "1", "wipe_tower_x": [str(tx)], "wipe_tower_y": [str(ty)],
            })
        changed.update(plate.get("overrides", {}))
        path = os.path.join(folder, plate["name"] + ".3mf")
        cli_export(machine, process, filaments, [os.path.join(folder, n) for n in centres], path)
        patch(path, centres, machine, process, filaments, changed)
        status = f"load {load_check(path)}" if "--check" in sys.argv else ""
        print("built", plate["name"], status)


if __name__ == "__main__":
    main()
