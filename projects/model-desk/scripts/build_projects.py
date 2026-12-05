#!/usr/bin/env python3
"""Rebuild Model Desk projects whose manifest points at a parametric .scad file.

For each projects/model-desk/*/manifest.json with a "source" and "parts" list:
export STLs, run check_mesh.py, render preview PNGs, build 3MF plates from
layout.json, and stamp generatedAt on the manifest.

Fails the process when a mesh is not manifold, does not fit the bed, or floats
below z = -0.05. Bare (overhang) regions are printed and left for a person;
45 degree stair steps are expected on this printer.
"""
import datetime
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from export_parts import _supports_manifold, export_parts, openscad_bin, wrap  # noqa: E402
from make_3mf import build as build_3mf  # noqa: E402


RENDERS = [
    (
        "renders/assembled.png",
        ["-D", "part=9", "--imgsize=1280,800", "--colorscheme=Tomorrow",
         "--camera=0,0,0,62,0,28,0", "--viewall", "--autocenter", "--projection=perspective"],
    ),
    (
        "renders/top.png",
        ["-D", "part=9", "--imgsize=1000,700", "--colorscheme=Tomorrow",
         "--camera=0,0,0,0,0,0,0", "--viewall", "--autocenter", "--projection=ortho"],
    ),
]


def run_check(stls):
    cmd = [sys.executable, str(ROOT / "scripts" / "check_mesh.py"), *map(str, stls)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    out = (proc.stdout or "") + (proc.stderr or "")
    print(out, end="" if out.endswith("\n") or not out else "\n")
    if proc.returncode != 0:
        sys.exit(f"check_mesh.py exited {proc.returncode}")
    bad = []
    for line in out.splitlines():
        if "TOO BIG" in line:
            bad.append(line.strip())
        if "manifold" in line and "NoError" not in line:
            bad.append(line.strip())
        match = re.search(r"min z ([-0-9.]+)", line)
        if match and float(match.group(1)) < -0.05:
            bad.append(line.strip())
    if bad:
        sys.exit("mesh check failed:\n" + "\n".join(bad))


def preview_file(project, scad, manifest):
    """Earrings and other heavy previews blow past OpenSCAD's CSG normalizer.

    Those manifests set ``render`` to ``parts`` and the picture is the
    exported STLs in their rest pose. The parametric file stays the source.
    """
    if manifest.get("render") != "parts":
        return scad
    lines = []
    for part in manifest.get("parts", []):
        color = part.get("color", "#888888")
        mesh = (project / part["file"]).resolve().as_posix()
        lines.append(f'color("{color}") import("{mesh}");')
    dest = project / "renders" / "_preview.scad"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return dest


def render(project, scad, part_preview, manifest):
    preview = 9 if part_preview is None else int(part_preview)
    source = preview_file(project, scad, manifest)
    for rel, args in RENDERS:
        dest = project / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        cmd_args = [f"part={preview}" if arg == "part=9" else arg for arg in args]
        binary = openscad_bin()
        base = [binary]
        if _supports_manifold(binary):
            base.append("--backend=manifold")
        cmd = wrap([
            *base, *cmd_args, "-o", str(dest), str(source),
        ])
        print("render", rel, "part", preview, flush=True)
        subprocess.run(cmd, check=True)


def stamp(manifest_path, manifest):
    manifest["generatedAt"] = datetime.date.today().isoformat()
    text = json.dumps(manifest, indent=2) + "\n"
    manifest_path.write_text(text)


def build_project(manifest_path):
    project = manifest_path.parent
    manifest = json.loads(manifest_path.read_text())
    if manifest.get("origin") == "makerworld" or manifest.get("kind") == "mesh":
        print("skip imported mesh", project.name)
        return
    if not manifest.get("source") or not manifest.get("parts"):
        print("skip", project.name)
        return
    scad = project / manifest["source"]
    if not scad.is_file():
        sys.exit(f"missing source {scad}")
    version = manifest["version"]
    parts = {}
    for part in manifest["parts"]:
        if "part" not in part or not part.get("stlName"):
            continue
        parts[int(part["part"])] = part["stlName"]
    outdir = project / "stl"
    print(f"== {manifest.get('name', project.name)} v{version} ==", flush=True)
    export_parts(str(scad), version, parts, str(outdir))
    stls = sorted(outdir.glob(f"* v{version}.stl"))
    run_check(stls)
    render(project, scad, manifest.get("previewPart", 9), manifest)
    layout = project / manifest.get("layout", "layout.json")
    if layout.is_file():
        build_3mf(str(layout), check=True)
    stamp(manifest_path, manifest)


def main():
    manifests = sorted(ROOT.glob("*/manifest.json"))
    if not manifests:
        sys.exit(f"no manifests under {ROOT}")
    wanted = set(sys.argv[1:])
    for path in manifests:
        if wanted and path.parent.name not in wanted:
            continue
        build_project(path)


if __name__ == "__main__":
    main()
