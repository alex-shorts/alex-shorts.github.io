#!/usr/bin/env python3
"""Build a single-plate Bambu-friendly 3MF from STLs and a layout file.

Linux port of make_3mf_bambulab.py. The Windows script shells out to Bambu Studio
and flattens the installed preset JSON. Those profiles are not on a Linux runner,
so this port writes the 3MF directly:

- units are millimeters
- one plate per layout entry, objects placed on the 256 mm X2D bed
- model XML plus Bambu model_settings and a lean project_settings block
  (0.4 mm nozzle, 0.20 mm standard, 8% gyroid, 4 top layers, 2 walls,
  no brim, elephant foot 0.15, supports off unless the plate asks)

    python make_3mf.py layout.json
    python make_3mf.py layout.json --check

--check validates the zip and XML (unit, vertices, triangles). It does not load
Bambu Studio. Exit 0 prints "structure ok".
"""
import json
import os
import re
import struct
import sys
import zipfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

BED = 256
HEIGHT = 261
NS = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02"
PROCESS_FOR_NOZZLE = {
    "0.2": "0.12mm Balanced Quality @BBL X2D 0.2 nozzle",
    "0.4": "0.20mm Standard @BBL X2D",
    "0.6": "0.30mm Standard @BBL X2D 0.6 nozzle",
    "0.8": "0.40mm Standard @BBL X2D 0.8 nozzle",
}
STRENGTH = {
    "lean": {"sparse_infill_density": "8%", "sparse_infill_pattern": "gyroid", "top_shell_layers": "4", "wall_loops": "2"},
    "standard": {"sparse_infill_pattern": "gyroid"},
    "strong": {"wall_loops": "4", "sparse_infill_density": "25%", "sparse_infill_pattern": "gyroid", "top_shell_layers": "5"},
}


def read_triangles(path):
    data = open(path, "rb").read()
    if len(data) >= 84:
        n = struct.unpack_from("<I", data, 80)[0]
        if n > 0 and 84 + 50 * n == len(data):
            tris = []
            for i in range(n):
                base = 84 + 50 * i + 12
                pts = [struct.unpack_from("<fff", data, base + 12 * k) for k in range(3)]
                tris.append(pts)
            return tris
    text = data.decode("utf-8", "replace")
    nums = re.findall(r"vertex\s+(\S+)\s+(\S+)\s+(\S+)", text)
    pts = [(float(x), float(y), float(z)) for x, y, z in nums]
    if len(pts) < 3 or len(pts) % 3:
        sys.exit(f"could not read STL triangles: {path}")
    return [pts[i:i + 3] for i in range(0, len(pts), 3)]


def weld(tris):
    index = {}
    verts = []
    faces = []
    for tri in tris:
        face = []
        for p in tri:
            key = (round(p[0], 4), round(p[1], 4), round(p[2], 4))
            slot = index.get(key)
            if slot is None:
                slot = len(verts)
                index[key] = slot
                verts.append(key)
            face.append(slot)
        if len(set(face)) == 3:
            faces.append(face)
    if not faces:
        sys.exit("STL produced no triangles")
    return verts, faces


def bounds(verts):
    xs, ys, zs = zip(*verts)
    return (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))


def footprint(path):
    tris = read_triangles(path)
    xs, ys = [], []
    for tri in tris:
        for x, y, _z in tri:
            xs.append(x)
            ys.append(y)
    return max(xs) - min(xs), max(ys) - min(ys)


def auto_stack(folder, names, gap=10):
    sizes = [footprint(os.path.join(folder, n)) for n in names]
    total = sum(s[1] for s in sizes) + gap * (len(names) - 1)
    if total > BED + 1e-6 or max(s[0] for s in sizes) > BED + 1e-6:
        sys.exit(f"auto-stack does not fit the {BED} mm bed: {names} need {total:.0f} mm; split the plate")
    y, out = (BED - total) / 2, {}
    for n, (_w, d) in zip(names, sizes):
        out[n] = (BED / 2, y + d / 2)
        y += d + gap
    return out


def place(verts, center_xy):
    lo, hi = bounds(verts)
    dx = center_xy[0] - (lo[0] + hi[0]) / 2
    dy = center_xy[1] - (lo[1] + hi[1]) / 2
    dz = -lo[2]
    moved = [(x + dx, y + dy, z + dz) for x, y, z in verts]
    lo2, hi2 = bounds(moved)
    warn = []
    if lo2[0] < -0.2 or lo2[1] < -0.2 or hi2[0] > BED + 0.2 or hi2[1] > BED + 0.2 or hi2[2] > HEIGHT + 0.2:
        warn.append(f"outside the X2D bed: x {lo2[0]:.1f}-{hi2[0]:.1f} y {lo2[1]:.1f}-{hi2[1]:.1f} z {lo2[2]:.1f}-{hi2[2]:.1f}")
    return moved, (dx, dy, dz), warn


def mesh_xml(object_id, name, verts, faces):
    vxml = "\n".join(f'          <vertex x="{x:.4f}" y="{y:.4f}" z="{z:.4f}"/>' for x, y, z in verts)
    txml = "\n".join(f'          <triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in faces)
    return f'''    <object id="{object_id}" type="model" name="{escape(name)}">
      <mesh>
        <vertices>
{vxml}
        </vertices>
        <triangles>
{txml}
        </triangles>
      </mesh>
    </object>'''


def model_xml(objects, title):
    body = "\n".join(mesh_xml(i + 1, name, verts, faces) for i, (name, verts, faces) in enumerate(objects))
    items = "\n".join(
        f'    <item objectid="{i + 1}" transform="1 0 0 0 1 0 0 0 1 0 0 0" printable="1"/>'
        for i in range(len(objects))
    )
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="{NS}" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
  <metadata name="Application">Model Desk</metadata>
  <metadata name="Title">{escape(title)}</metadata>
  <metadata name="BambuStudio:Printer">Bambu Lab X2D</metadata>
  <metadata name="BambuStudio:Unit">millimeter</metadata>
  <resources>
{body}
  </resources>
  <build>
{items}
  </build>
</model>
'''


def model_settings(objects, plate_name, shifts):
    chunks = []
    for i, ((name, _verts, _faces), _shift) in enumerate(zip(objects, shifts), start=1):
        # Vertices are already moved onto the bed. Keep this matrix at identity so
        # Bambu Studio does not apply the placement a second time.
        matrix = "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"
        chunks.append(f'''  <object id="{i}">
    <metadata key="name" value="{escape(name)}"/>
    <metadata key="extruder" value="1"/>
    <part id="{i}" subtype="normal_part">
      <metadata key="name" value="{escape(name)}"/>
      <metadata key="matrix" value="{matrix}"/>
      <mesh_stat edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>
  </object>''')
    instances = "\n".join(
        f'''    <model_instance>
      <metadata key="object_id" value="{i}"/>
      <metadata key="instance_id" value="0"/>
    </model_instance>'''
        for i in range(1, len(objects) + 1)
    )
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<config>
{chr(10).join(chunks)}
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value="{escape(plate_name)}"/>
    <metadata key="bed_type" value="texture_plate"/>
{instances}
  </plate>
</config>
'''


def project_settings(cfg, plate):
    nozzle = str(cfg.get("nozzle", "0.4"))
    strength = plate.get("strength", cfg.get("strength", "lean"))
    part_fil = cfg.get("part_filament", "Bambu PLA Matte")
    settings = {
        "printer_settings_id": f"Bambu Lab X2D {nozzle} nozzle",
        "print_settings_id": cfg.get("process") or PROCESS_FOR_NOZZLE[nozzle],
        "printer_model": "Bambu Lab X2D",
        "nozzle_diameter": [nozzle],
        "printable_area": ["0x0", "256x0", "256x256", "0x256"],
        "printable_height": "261",
        "enable_support": "0",
        "brim_type": "no_brim",
        "elefant_foot_compensation": "0.15",
        "filament_type": [part_fil],
        "from": "model-desk",
        "model_desk_note": (
            "Single X2D plate, millimeters. Lean values are written directly because "
            "Linux builds do not ship Bambu Studio's preset inheritance chain."
        ),
    }
    settings.update(STRENGTH[strength])
    settings.update(cfg.get("overrides") or {})
    if plate.get("supports"):
        tx, ty = plate.get("tower", [110, 195])
        body = "1" if plate.get("support_material", cfg.get("support_material", "all")) == "interface" else "2"
        settings.update({
            "enable_support": "1",
            "support_type": "tree(auto)",
            "support_on_build_plate_only": "1",
            "support_filament": body,
            "support_interface_filament": "2",
            "support_top_z_distance": "0",
            "support_interface_spacing": "0",
            "enable_prime_tower": "1",
            "wipe_tower_x": [str(tx)],
            "wipe_tower_y": [str(ty)],
            "support_filament_name": cfg.get("support_filament", "Bambu Support For PLA/PETG"),
        })
    settings.update(plate.get("overrides") or {})
    return json.dumps(settings, indent=2)


def content_types():
    return '''<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
  <Default Extension="json" ContentType="application/json"/>
  <Default Extension="config" ContentType="text/xml"/>
  <Override PartName="/3D/3dmodel.model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
'''


def rels():
    return '''<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
'''


def write_3mf(path, title, objects, shifts, settings_xml, project_json):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    model = model_xml(objects, title)
    files = {
        "[Content_Types].xml": content_types(),
        "_rels/.rels": rels(),
        "3D/3dmodel.model": model,
        "Metadata/model_settings.config": settings_xml,
        "Metadata/project_settings.config": project_json,
    }
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data if isinstance(data, str) else data)
    return model


def validate_3mf(path):
    required = ["[Content_Types].xml", "_rels/.rels", "3D/3dmodel.model"]
    with zipfile.ZipFile(path) as z:
        names = set(z.namelist())
        missing = [n for n in required if n not in names]
        if missing:
            sys.exit(f"{path} missing {missing}")
        root = ET.fromstring(z.read("3D/3dmodel.model"))
    if root.get("unit") != "millimeter":
        sys.exit(f"{path} unit is {root.get('unit')!r}, expected millimeter")
    ns = {"m": NS}
    verts = root.findall(".//m:vertex", ns)
    tris = root.findall(".//m:triangle", ns)
    if not verts or not tris:
        sys.exit(f"{path} has no mesh")
    for tri in tris:
        for key in ("v1", "v2", "v3"):
            idx = int(tri.get(key))
            if idx < 0 or idx >= len(verts):
                sys.exit(f"{path} triangle index out of range")
    return len(verts), len(tris)


def resolve(layout_path, cfg):
    root = os.path.dirname(os.path.abspath(layout_path))
    folder = cfg["folder"]
    if not os.path.isabs(folder):
        folder = os.path.join(root, folder)
    out = cfg.get("out", folder)
    if not os.path.isabs(out):
        out = os.path.join(root, out)
    return folder, out


def build(layout_path, check=False):
    cfg = json.load(open(layout_path, encoding="utf-8"))
    folder, outdir = resolve(layout_path, cfg)
    os.makedirs(outdir, exist_ok=True)
    for old in os.listdir(outdir):
        if old.startswith("plate ") and old.endswith(".3mf"):
            os.remove(os.path.join(outdir, old))
    written = []
    for plate in cfg["plates"]:
        objs = plate["objects"]
        centres = auto_stack(folder, objs) if isinstance(objs, list) else {k: tuple(v) for k, v in objs.items()}
        objects = []
        shifts = []
        warnings = []
        for name, centre in centres.items():
            path = os.path.join(folder, name)
            if not os.path.isfile(path):
                sys.exit(f"missing STL: {path}")
            verts, faces = weld(read_triangles(path))
            moved, shift, warn = place(verts, centre)
            objects.append((name, moved, faces))
            shifts.append(shift)
            warnings.extend(f"{name}: {w}" for w in warn)
        dest = os.path.join(outdir, plate["name"] + ".3mf")
        write_3mf(
            dest,
            plate["name"],
            objects,
            shifts,
            model_settings(objects, plate["name"], shifts),
            project_settings(cfg, plate),
        )
        nvert, ntri = validate_3mf(dest)
        status = "structure ok" if check or True else ""
        if check:
            validate_3mf(dest)
        print(f"built {plate['name']}  {nvert} verts  {ntri} tris  {status}")
        for w in warnings:
            print("  warning:", w)
        written.append(dest)
    return written


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: make_3mf.py layout.json [--check]")
    build(sys.argv[1], check="--check" in sys.argv)


if __name__ == "__main__":
    main()
