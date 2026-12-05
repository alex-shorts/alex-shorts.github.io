#!/usr/bin/env python3
"""Export every part of a parametric OpenSCAD model. Linux port of export_parts.ps1.

    python export_parts.py station.scad --version 15 --parts 0=base,1=lid --out stl

The model selects parts with an integer `part` variable. OpenSCAD is invoked with
--backend=manifold. Set OPENSCAD to the binary if it is not on PATH. Headless
machines run the command under xvfb-run when DISPLAY is unset.
"""
import argparse
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed


def openscad_bin():
    env = os.environ.get("OPENSCAD")
    if env:
        return env
    found = shutil.which("openscad")
    if found:
        return found
    sys.exit("openscad not found (set OPENSCAD or install a manifold build)")


def wrap(cmd):
    if os.environ.get("DISPLAY") or not shutil.which("xvfb-run"):
        return cmd
    return ["xvfb-run", "-a", *cmd]


def _supports_manifold(binary):
    proc = subprocess.run([binary, "--help"], capture_output=True, text=True)
    text = (proc.stdout or "") + (proc.stderr or "")
    return "--backend" in text


def export_one(scad, part, name, version, outdir):
    os.makedirs(outdir, exist_ok=True)
    dest = os.path.join(outdir, f"{name} v{version}.stl")
    binary = openscad_bin()
    base = [binary]
    if _supports_manifold(binary):
        base.append("--backend=manifold")
    cmd = wrap([
        *base,
        "-D", f"part={int(part)}",
        "--export-format=binstl",
        "-o", dest,
        scad,
    ])
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tail = (proc.stderr or proc.stdout or "").strip().splitlines()[-8:]
        raise RuntimeError(f"part {part} ({name}) failed\n" + "\n".join(tail))
    return dest


def export_parts(scad, version, parts, outdir, workers=3):
    """parts: dict of int -> name."""
    results = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = {
            pool.submit(export_one, scad, k, name, version, outdir): name
            for k, name in parts.items()
        }
        for fut in as_completed(futs):
            results.append(fut.result())
            print("exported", os.path.basename(results[-1]), flush=True)
    return results


def parse_parts(text):
    out = {}
    for item in text.split(","):
        item = item.strip()
        if not item:
            continue
        key, name = item.split("=", 1)
        out[int(key)] = name.strip()
    if not out:
        sys.exit("no parts given (example: 0=base,1=lid)")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("scad")
    ap.add_argument("--version", required=True)
    ap.add_argument("--parts", required=True, help="0=base,1=lid,...")
    ap.add_argument("--out", default="stl")
    ap.add_argument("--workers", type=int, default=3)
    a = ap.parse_args()
    export_parts(a.scad, a.version, parse_parts(a.parts), a.out, a.workers)


if __name__ == "__main__":
    main()
