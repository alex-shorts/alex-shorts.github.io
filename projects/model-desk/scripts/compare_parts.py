"""Check that new parts still fit parts Alex has already printed.

    python compare_parts.py <old dir or file> <new dir or file> [--tol 0.05]

Pairs files by name with the version suffix stripped ("lid v13.stl" <-> "lid v14.stl") and reports
bounding-box and volume changes. Any size change on a mating part (lid, divider, drawer, insert) means
it will not match a printed partner - stop and ask before shipping.
"""
import argparse, glob, os, re
import trimesh


def stem(path):
    return re.sub(r"\s*v\d+$", "", os.path.splitext(os.path.basename(path))[0]).strip().lower()


def collect(p):
    files = [p] if os.path.isfile(p) else glob.glob(os.path.join(p, "*.stl"))
    return {stem(f): f for f in files}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("old")
    ap.add_argument("new")
    ap.add_argument("--tol", type=float, default=0.05)
    a = ap.parse_args()
    old, new = collect(a.old), collect(a.new)
    changed = 0
    for name in sorted(set(old) | set(new)):
        if name not in old or name not in new:
            print(f"{name:28s} only in {'new' if name in new else 'old'}")
            continue
        o, n = trimesh.load(old[name]), trimesh.load(new[name])
        d = [round(y - x, 2) for x, y in zip(o.extents, n.extents)]
        dv = (n.volume - o.volume) / o.volume * 100
        same = all(abs(v) <= a.tol for v in d)
        changed += not same
        print(f"{name:28s} {'same size' if same else 'SIZE CHANGED ' + str(d)}   volume {dv:+.1f}%")
    print("all parts interchangeable" if not changed else f"{changed} part(s) changed size - check fit with printed parts")


if __name__ == "__main__":
    main()
