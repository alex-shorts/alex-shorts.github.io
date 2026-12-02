"""Creator files are the default MakerWorld import. The preview GLB is the fallback."""
import importlib.util
import io
import json
import shutil
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np

DESK = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("import_makerworld", DESK / "scripts" / "import_makerworld.py")
mod = importlib.util.module_from_spec(SPEC)
sys.modules["import_makerworld"] = mod
SPEC.loader.exec_module(mod)

DESIGN = {
    "title": "Test Clip",
    "summary": "A small clip for tests.",
    "license": "BY",
    "designCreator": {"name": "Ada Maker", "handle": "ada"},
    "defaultInstanceId": 5,
    "instances": [{"id": 5, "isDefault": True}],
}
LOGIN_NOTE = (
    "The STL/3MF download needs a MakerWorld login "
    "(design model: Please log in to download models.; instance 3MF: Please log in to download models.). "
    "This file is the public preview mesh, converted to STL."
)


def box_parts(x, y, z, size, offset=0):
    s = size
    verts = [
        (x, y, z), (x + s, y, z), (x + s, y + s, z), (x, y + s, z),
        (x, y, z + s), (x + s, y, z + s), (x + s, y + s, z + s), (x, y + s, z + s),
    ]
    tris = [
        (0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6),
        (0, 5, 1), (0, 4, 5), (1, 6, 2), (1, 5, 6),
        (2, 7, 3), (2, 6, 7), (3, 4, 0), (3, 7, 4),
    ]
    vxml = "".join(f'<vertex x="{a}" y="{b}" z="{c}"/>' for a, b, c in verts)
    txml = "".join(
        f'<triangle v1="{a + offset}" v2="{b + offset}" v3="{c + offset}"/>' for a, b, c in tris
    )
    return vxml, txml, len(verts)


def object_xml(oid, name, vxml, txml):
    label = f' name="{name}"' if name else ""
    return (
        f'<object id="{oid}" type="model"{label}>'
        f"<mesh><vertices>{vxml}</vertices><triangles>{txml}</triangles></mesh></object>"
    )


def pack_3mf(objects, items):
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
        f"<resources>{objects}</resources><build>{items}</build></model>"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("3D/3dmodel.model", xml)
    return buf.getvalue()


def two_object_3mf():
    body_v, body_t, _ = box_parts(0, 0, 0, 10)
    left_v, left_t, count = box_parts(0, 0, 0, 8)
    right_v, right_t, _ = box_parts(40, 0, 0, 4, count)
    objects = (
        object_xml("1", "Clip body", body_v, body_t)
        + object_xml("2", "Clip pair", left_v + right_v, left_t + right_t)
    )
    items = (
        '<item objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>'
        '<item objectid="2" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>'
    )
    return pack_3mf(objects, items)


def moved_component_3mf():
    vxml, txml, _ = box_parts(0, 0, 0, 6)
    objects = (
        '<object id="1" name="moved"><components>'
        '<component objectid="2" transform="1 0 0 0 1 0 0 0 1 10 0 0"/>'
        "</components></object>"
        + object_xml("2", "", vxml, txml)
    )
    items = '<item objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0"/>'
    return pack_3mf(objects, items)


def box_arrays(origin, size):
    x, y, z = origin
    s = size
    points = np.array([
        [x, y, z], [x + s, y, z], [x + s, y + s, z], [x, y + s, z],
        [x, y, z + s], [x + s, y, z + s], [x + s, y + s, z + s], [x, y + s, z + s],
    ], dtype=np.float64)
    faces = np.array([
        [0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6],
        [0, 5, 1], [0, 4, 5], [1, 6, 2], [1, 5, 6],
        [2, 7, 3], [2, 6, 7], [3, 4, 0], [3, 7, 4],
    ], dtype=np.int64)
    return points, faces


def merge_meshes(pieces):
    points = []
    faces = []
    cursor = 0
    for mesh_points, mesh_faces in pieces:
        points.append(mesh_points)
        faces.append(mesh_faces + cursor)
        cursor += len(mesh_points)
    return np.vstack(points), np.vstack(faces)


class CreatorFileTests(unittest.TestCase):
    def test_personal_use_note_matches_todays_imports(self):
        cable = json.loads((DESK / "portable-cable-organizer-winder" / "import.json").read_text())
        ball = json.loads((DESK / "spherical-airless-basketball" / "import.json").read_text())
        self.assertEqual(mod.PERSONAL_USE_NOTE, cable["note"])
        self.assertEqual(mod.PERSONAL_USE_NOTE, ball["note"])

    def test_fixture_3mf_keeps_each_object_name(self):
        meshes = mod.read_3mf_bytes((DESK / "tests" / "fixtures" / "two-filament.3mf").read_bytes(), "fixture")
        self.assertEqual([mesh["name"] for mesh in meshes], ["blade", "handle"])

    def test_component_object_is_one_moved_part(self):
        meshes = mod.read_3mf_bytes(moved_component_3mf(), "plate")
        self.assertEqual(len(meshes), 1)
        self.assertEqual(meshes[0]["name"], "moved")
        self.assertAlmostEqual(float(meshes[0]["points"][:, 0].min()), 10.0)

    def test_creator_files_prefer_3mf_objects_and_keep_shells(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder, True)
        plate = two_object_3mf()
        (folder / "Clip.3mf").write_bytes(plate)
        decoy = folder / "loose-decoy.stl"
        points, faces = box_arrays((0, 0, 0), 3)
        mod.write_stl(decoy, points, faces)
        (folder / "source.step").write_text("ISO-10303-21;", encoding="utf-8")
        meshes, plates, error = mod.load_creator_files(folder)
        self.assertEqual(error, "")
        self.assertEqual([mesh["name"] for mesh in meshes], ["Clip body", "Clip pair"])
        self.assertEqual(plates, [("Clip.3mf", plate)])
        cleaned = mod.clean_meshes(meshes, "creator")
        self.assertEqual([part["name"] for part in cleaned], ["Clip body", "Clip pair", "Clip pair 2"])

    def test_zip_of_creator_files_uses_the_3mf(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder, True)
        plate = two_object_3mf()
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as archive:
            archive.writestr("Clip.3mf", plate)
            archive.writestr("loose-decoy.stl", b"solid decoy\nendsolid decoy\n")
        (folder / "download.zip").write_bytes(buf.getvalue())
        meshes, plates, error = mod.load_creator_files(folder)
        self.assertEqual(error, "")
        self.assertEqual([mesh["name"] for mesh in meshes], ["Clip body", "Clip pair"])
        self.assertEqual(plates[0][1], plate)

    def test_stl_palette_keeps_each_size_and_dedupes_zip_copies(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder, True)
        plate = two_object_3mf()
        (folder / "Medium.3mf").write_bytes(plate)
        for label in ("Small", "Medium", "Large"):
            mod.write_stl(folder / f"Winder - {label}.stl", *box_arrays((0, 0, 0), 4 + len(label)))
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as archive:
            for path in folder.glob("*.stl"):
                archive.writestr(path.name, path.read_bytes())
        (folder / "all.zip").write_bytes(buf.getvalue())
        meshes, plates, error = mod.load_stl_palette(folder)
        self.assertEqual(error, "")
        self.assertEqual(plates[0][0], "Medium.3mf")
        self.assertEqual(
            [mesh["name"] for mesh in meshes],
            ["Winder - Large", "Winder - Medium", "Winder - Small"],
        )

    def test_stl_only_folder_is_still_creator_files(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder, True)
        mod.write_stl(folder / "hook.stl", *box_arrays((0, 0, 0), 5))
        meshes, plates, error = mod.load_creator_files(folder)
        self.assertEqual(error, "")
        self.assertEqual(plates, [])
        self.assertEqual(meshes[0]["name"], "hook")
        self.assertEqual(mod.choose_files_source(folder, meshes, error), ("creator", ""))

    def test_unparsed_files_are_the_preview_fallback(self):
        folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, folder, True)
        (folder / "only.step").write_text("ISO-10303-21;", encoding="utf-8")
        meshes, plates, error = mod.load_creator_files(folder)
        self.assertEqual(meshes, [])
        self.assertEqual(plates, [])
        self.assertIn("STEP is not parsed", error)
        self.assertEqual(mod.choose_files_source(folder, meshes, error), ("preview", error))
        missing = folder / "nope"
        meshes, _, error = mod.load_creator_files(missing)
        self.assertEqual(meshes, [])
        self.assertIn("missing", error)
        self.assertEqual(
            mod.choose_files_source(None, [], ""),
            ("preview", "No creator files directory was given."),
        )

    def test_preview_split_drops_specks_and_creator_split_keeps_them(self):
        big = box_arrays((0, 0, 0), 10)
        points, faces = big
        for _ in range(3):
            points, faces = merge_meshes([(points, faces), big])
        points, faces = merge_meshes([(points, faces), box_arrays((80, 0, 0), 4)])
        preview = mod.split_loose_objects(points, faces, "body")
        creator = mod.split_loose_objects(points, faces, "body", min_faces=1, number_shells=True)
        self.assertEqual(len(preview), 1)
        self.assertEqual(len(creator), 2)
        self.assertEqual({part["name"] for part in creator}, {"body", "body 2"})

    def test_download_note_keeps_the_preview_wording(self):
        downloads = [
            {"label": "design model", "requiresLogin": True, "message": "Please log in to download models."},
            {"label": "instance 3MF", "requiresLogin": True, "message": "Please log in to download models."},
        ]
        self.assertEqual(mod.mesh_download_note("preview", downloads, "low_compression_glb", False), LOGIN_NOTE)
        self.assertEqual(
            mod.mesh_download_note("creator", downloads, "", True),
            "These are the creator's files. The original 3MF is the downloadable plate.",
        )

    def test_cli_accepts_files_dir(self):
        requested, files_dir, stl_palette, positional = mod.cli_options([
            "--files-dir", "/tmp/makerworld-13849",
            "https://makerworld.com/en/models/13849",
            "--id", "cable",
            "--stl-palette",
        ])
        self.assertEqual(files_dir, "/tmp/makerworld-13849")
        self.assertEqual(requested, "cable")
        self.assertTrue(stl_palette)
        self.assertEqual(positional, ["https://makerworld.com/en/models/13849"])
        with self.assertRaises(SystemExit):
            mod.cli_options(["--files-dir"])


class ImportUrlTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.old_root = mod.ROOT
        self.old_get = mod.http_get
        self.old_glb = mod.public_glb_zip
        mod.ROOT = self.tmp
        self.glb_calls = 0
        mod.http_get = self.fake_get
        mod.public_glb_zip = self.fake_glb

    def tearDown(self):
        mod.ROOT = self.old_root
        mod.http_get = self.old_get
        mod.public_glb_zip = self.old_glb
        shutil.rmtree(self.tmp, ignore_errors=True)

    def fake_get(self, url, accept="*/*"):
        if url.endswith("/model") or url.endswith("/f3mf"):
            return 403, "application/json", b'{"error":"Please log in to download models."}'
        if "/design-service/design/" in url:
            return 200, "application/json", json.dumps(DESIGN).encode()
        return 404, "text/plain", b"missing"

    def fake_glb(self, instance):
        self.glb_calls += 1
        dest = self.tmp / "preview-box.stl"
        mod.write_stl(dest, *box_arrays((0, 0, 0), 12))
        return dest.read_bytes(), "low_compression_glb"

    def test_files_dir_is_the_default_and_skips_the_preview(self):
        files = self.tmp / "makerworld-9990001"
        files.mkdir()
        plate = two_object_3mf()
        (files / "Clip.3mf").write_bytes(plate)
        mod.write_stl(files / "loose-decoy.stl", *box_arrays((0, 0, 0), 2))
        folder = mod.import_url("https://makerworld.com/en/models/9990001", None, files)
        record = json.loads((folder / "import.json").read_text())
        manifest = json.loads((folder / "manifest.json").read_text())
        self.assertEqual(self.glb_calls, 0)
        self.assertEqual(record["filesSource"], "creator")
        self.assertNotIn("filesSourceReason", record)
        self.assertEqual(record["note"], mod.PERSONAL_USE_NOTE)
        self.assertEqual(record["author"], "Ada Maker")
        self.assertEqual(record["license"], "CC BY")
        self.assertTrue(record["personalUseOnly"])
        self.assertEqual(record["mesh"], "creator 3MF")
        self.assertEqual(
            manifest["makerworld"]["download"],
            "These are the creator's files. The original 3MF is the downloadable plate.",
        )
        self.assertEqual(manifest["plates"], ["plates/Clip.3mf"])
        self.assertEqual((folder / "plates" / "Clip.3mf").read_bytes(), plate)
        names = [part["name"] for part in manifest["parts"]]
        self.assertEqual(names, ["Clip body", "Clip pair", "Clip pair 2"])
        readme = (folder / "README.md").read_text()
        self.assertIn("Ada Maker", readme)
        self.assertIn("CC BY", readme)
        self.assertIn("Keep this attribution with the model. Do not drop the author or the license.", readme)
        self.assertNotIn("loose-decoy", readme)

    def test_missing_files_dir_uses_the_flagged_preview(self):
        folder = mod.import_url("https://makerworld.com/en/models/9990001")
        record = json.loads((folder / "import.json").read_text())
        manifest = json.loads((folder / "manifest.json").read_text())
        self.assertEqual(self.glb_calls, 1)
        self.assertEqual(record["filesSource"], "preview")
        self.assertEqual(record["filesSourceReason"], "No creator files directory was given.")
        self.assertEqual(record["note"], mod.PERSONAL_USE_NOTE)
        self.assertEqual(record["license"], "CC BY")
        self.assertEqual(manifest["makerworld"]["download"], LOGIN_NOTE)
        self.assertEqual(manifest["plates"], [])
        self.assertTrue(any(item.get("used") and item.get("compressType") == "low_compression_glb" for item in record["downloads"]))

    def test_unparsed_files_dir_falls_back_to_the_preview(self):
        files = self.tmp / "bad"
        files.mkdir()
        (files / "only.step").write_text("ISO-10303-21;", encoding="utf-8")
        folder = mod.import_url("https://makerworld.com/en/models/9990001", "bad-clip", files)
        record = json.loads((folder / "import.json").read_text())
        self.assertEqual(self.glb_calls, 1)
        self.assertEqual(record["filesSource"], "preview")
        self.assertIn("STEP is not parsed", record["filesSourceReason"])
        self.assertEqual(record["note"], mod.PERSONAL_USE_NOTE)
        self.assertEqual(folder.name, "bad-clip")


if __name__ == "__main__":
    unittest.main()
