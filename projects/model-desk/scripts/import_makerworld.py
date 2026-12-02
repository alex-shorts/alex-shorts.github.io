#!/usr/bin/env python3
"""Import a MakerWorld model into Model Desk for personal use.

Creator files are the default for every import. From anywhere:

    python3 projects/model-desk/scripts/import_makerworld.py \\
        https://makerworld.com/en/models/13849 \\
        --files-dir /path/to/makerworld-13849

The link must look like makerworld.com/<language>/models/<id>. --files-dir
is the folder of creator 3MF, STL, and STEP files from a signed-in download.
This script does not log in. It prefers the 3MF objects, keeps each object or
loose shell as its own part, and copies the original 3MF in as the
downloadable plate. import.json records filesSource "creator".

The public preview GLB is only a fallback. It is used when --files-dir is
omitted or those files do not parse. import.json then records filesSource
"preview" and the reason, and the project page flags the mesh.

Author, license, and the personal-use note are written on the project either
way. Leave that attribution in place.

DracoPy and Pillow are listed in scripts/requirements.txt.
"""
from __future__ import annotations

import datetime
import html
import io
import json
import re
import struct
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import numpy as np

try:
    import DracoPy
except ImportError:  # pragma: no cover
    DracoPy = None

try:
    from PIL import Image, ImageDraw
except ImportError:  # pragma: no cover
    Image = None
    ImageDraw = None

ROOT = Path(__file__).resolve().parents[1]
UA = "ModelDeskImport/1.0 (personal use)"
MAKERWORLD_URL = re.compile(
    r"^https?://(?:www\.)?makerworld\.com/[^/?#]+/models/(\d+)(?:-[^/?#]*)?(?:[/?#]\S*)?$",
    re.IGNORECASE,
)
COLORS = ["#3f7fbf", "#e07a3d", "#3aa36b", "#d05a5a", "#8a6fd0", "#c9a227"]
PERSONAL_USE_NOTE = "Personal use only. Keep the author, license, and original link with this model."
MESH_SUFFIXES = {".3mf", ".stl", ".step", ".stp"}
LICENSE_NAMES = {
    "CC0": "CC0",
    "BY": "CC BY",
    "BY-SA": "CC BY-SA",
    "BY-NC": "CC BY-NC",
    "BY-ND": "CC BY-ND",
    "BY-NC-SA": "CC BY-NC-SA",
    "BY-NC-ND": "CC BY-NC-ND",
    "STANDARD DIGITAL FILE LICENSE": "Standard Digital File License",
}
COMPONENT = {
    5120: ("<i1", 1),
    5121: ("<u1", 1),
    5122: ("<i2", 2),
    5123: ("<u2", 2),
    5125: ("<u4", 4),
    5126: ("<f4", 4),
}
ACCESSOR_WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def fail(message: str, code: int = 1) -> None:
    print(message, file=sys.stderr)
    raise SystemExit(code)


def http_get(url: str, accept: str = "*/*") -> tuple[int, str, bytes]:
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            return response.status, response.headers.get("content-type", ""), response.read()
    except urllib.error.HTTPError as error:
        body = error.read() if error.fp else b""
        ctype = error.headers.get("content-type", "") if error.headers else ""
        return error.code, ctype, body


def parse_model_url(raw: str) -> tuple[str, str]:
    text = (raw or "").strip()
    match = MAKERWORLD_URL.match(text)
    if not match or len(text) > 500:
        fail(
            "Link must look like https://makerworld.com/en/models/12345 "
            "(makerworld.com/<language>/models/<id>)."
        )
    return text, match.group(1)


def login_note(status: int, body: bytes) -> str | None:
    text = body.decode("utf-8", "replace").strip()
    lowered = text.lower()
    if status not in (401, 403) and "log in" not in lowered and "missing_cookie" not in lowered:
        return None
    try:
        payload = json.loads(text)
    except json.JSONDecodeError:
        payload = None
    if isinstance(payload, dict):
        message = payload.get("error") or payload.get("message") or text
    else:
        message = text or f"HTTP {status}"
    message = re.sub(r"\s+", " ", str(message)).strip()
    if not message:
        message = f"HTTP {status}"
    return message[:300]


def catalog_summary(raw: str, title: str) -> str:
    text = strip_html(raw)
    text = re.sub(r"(?is)^boost me\b.*?(?:boost!|boost\.)\s*", "", text)
    if title and title.lower() in text.lower():
        text = text[text.lower().find(title.lower()):]
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > 180:
        text = text[:177].rsplit(" ", 1)[0] + "…"
    return text or "Imported mesh from MakerWorld."


def strip_html(value: str) -> str:
    text = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", value or "")
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def license_label(code: str) -> str:
    raw = (code or "").strip()
    if not raw:
        return "See the MakerWorld page"
    mapped = LICENSE_NAMES.get(raw.upper())
    if mapped:
        return mapped
    if raw.upper().startswith("CC"):
        return raw
    return raw


def slugify(title: str, model_id: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (title or "").lower()).strip("-")
    slug = slug[:48].strip("-")
    return slug or f"makerworld-{model_id}"


def safe_stem(name: str) -> str:
    stem = re.sub(r"\.(stl|3mf|glb)$", "", name or "", flags=re.IGNORECASE)
    stem = re.sub(r"[^\w .+-]+", " ", stem)
    stem = re.sub(r"\s+", " ", stem).strip(" .")
    return stem[:70] or "part"


def design_url(model_id: str) -> str:
    return f"https://makerworld.com/api/v1/design-service/design/{model_id}"


def load_design(model_id: str) -> dict:
    status, _, body = http_get(design_url(model_id), "application/json")
    if status != 200:
        fail(f"MakerWorld design API returned HTTP {status} for model {model_id}.")
    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        fail("MakerWorld design API did not return JSON.")
    if not isinstance(data, dict) or not data.get("title"):
        fail("MakerWorld design API returned no model.")
    return data


def choose_instance(design: dict) -> dict | None:
    instances = design.get("instances") or []
    if not instances:
        return None
    wanted = design.get("defaultInstanceId")
    for instance in instances:
        if instance.get("isDefault") or instance.get("id") == wanted:
            return instance
    return instances[0]


def attempt_raw_downloads(model_id: str, instance: dict | None) -> tuple[bytes | None, list[dict]]:
    """Try the public STL/3MF downloads. Anonymous calls are usually login-walled."""
    notes = []
    targets = [(f"{design_url(model_id)}/model", "design model")]
    if instance and instance.get("id"):
        targets.append(
            (
                f"https://makerworld.com/api/v1/design-service/instance/{instance['id']}/f3mf",
                "instance 3MF",
            )
        )
    payload = None
    for url, label in targets:
        status, ctype, body = http_get(url)
        locked = login_note(status, body)
        if locked:
            notes.append({
                "label": label,
                "url": url,
                "requiresLogin": True,
                "status": status,
                "message": locked,
            })
            print(f"{label}: login required ({locked})")
            continue
        if status == 200 and body and not body.lstrip().startswith(b"{") and sniff(body) != "unknown":
            notes.append({
                "label": label,
                "url": url,
                "requiresLogin": False,
                "status": status,
                "contentType": ctype,
                "bytes": len(body),
            })
            payload = body
            print(f"{label}: public file, {len(body)} bytes")
            break
        notes.append({
            "label": label,
            "url": url,
            "requiresLogin": False,
            "status": status,
            "message": f"No mesh (HTTP {status})",
        })
        print(f"{label}: HTTP {status}, not a mesh")
    return payload, notes


def sniff(data: bytes) -> str:
    if len(data) >= 84:
        count = struct.unpack_from("<I", data, 80)[0]
        if count and 84 + 50 * count == len(data):
            return "stl"
    if data[:5].lower() == b"solid" and b"facet" in data[:2000].lower():
        return "stl"
    if data[:4] == b"glTF":
        return "glb"
    if data[:2] == b"PK":
        return "zip"
    return "unknown"


def as_faces(faces) -> np.ndarray:
    array = np.asarray(faces)
    if array.size == 0:
        return np.zeros((0, 3), dtype=np.int64)
    if array.ndim == 2 and array.shape[1] == 3:
        return array.astype(np.int64, copy=False)
    return array.reshape(-1, 3).astype(np.int64, copy=False)


def as_points(points) -> np.ndarray:
    array = np.asarray(points, dtype=np.float64)
    if array.size == 0:
        return np.zeros((0, 3), dtype=np.float64)
    return array.reshape(-1, 3)


def read_accessor(gltf: dict, blob: bytes, index: int) -> np.ndarray:
    accessor = gltf["accessors"][index]
    view = gltf["bufferViews"][accessor["bufferView"]]
    dtype, width = COMPONENT[accessor["componentType"]]
    comps = ACCESSOR_WIDTH[accessor["type"]]
    count = accessor["count"]
    stride = view.get("byteStride") or width * comps
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    if stride == width * comps:
        raw = blob[start:start + count * stride]
        array = np.frombuffer(raw, dtype=np.dtype(dtype)).reshape(count, comps)
        return array.astype(np.float64, copy=False)
    out = np.empty((count, comps), dtype=np.float64)
    for i in range(count):
        offset = start + i * stride
        out[i] = np.frombuffer(blob[offset:offset + width * comps], dtype=np.dtype(dtype), count=comps)
    return out


def matrix_of(node: dict) -> np.ndarray:
    if "matrix" in node:
        return np.array(node["matrix"], dtype=np.float64).reshape(4, 4).T
    translation = node.get("translation") or [0, 0, 0]
    rotation = node.get("rotation") or [0, 0, 0, 1]
    scale = node.get("scale") or [1, 1, 1]
    x, y, z, w = rotation
    rot = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ], dtype=np.float64)
    mat = np.eye(4)
    mat[:3, :3] = rot * np.array(scale, dtype=np.float64)
    mat[:3, 3] = translation
    return mat


def transform_points(points: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    ones = np.ones((len(points), 1), dtype=np.float64)
    return np.concatenate([points, ones], axis=1) @ matrix.T[:, :3]


def decode_primitive(gltf: dict, blob: bytes, primitive: dict) -> tuple[np.ndarray, np.ndarray]:
    draco = (primitive.get("extensions") or {}).get("KHR_draco_mesh_compression")
    if draco:
        if DracoPy is None:
            fail("This mesh is Draco-compressed. Install DracoPy: python3 -m pip install DracoPy")
        view = gltf["bufferViews"][draco["bufferView"]]
        start = view.get("byteOffset", 0)
        chunk = blob[start:start + view["byteLength"]]
        decoded = DracoPy.decode(bytes(chunk))
        return as_points(decoded.points), as_faces(decoded.faces)
    attributes = primitive.get("attributes") or {}
    if "POSITION" not in attributes:
        return np.zeros((0, 3)), np.zeros((0, 3), dtype=np.int64)
    points = read_accessor(gltf, blob, attributes["POSITION"])[:, :3]
    if "indices" in primitive:
        faces = as_faces(read_accessor(gltf, blob, primitive["indices"]))
    else:
        faces = np.arange(len(points), dtype=np.int64).reshape(-1, 3)
    return points, faces


def glb_chunks(data: bytes) -> tuple[dict, bytes]:
    if data[:4] != b"glTF":
        fail("Public preview was not a GLB file.")
    offset = 12
    js = None
    blob = b""
    while offset + 8 <= len(data):
        length, kind = struct.unpack_from("<I4s", data, offset)
        chunk = data[offset + 8:offset + 8 + length]
        offset += 8 + length
        if kind == b"JSON":
            js = json.loads(chunk)
        elif kind == b"BIN\x00":
            blob = chunk
    if js is None:
        fail("GLB had no JSON chunk.")
    return js, blob


def to_millimeters(points: np.ndarray, extras: dict | None) -> np.ndarray:
    """glTF positions are meters. Trust dimensions_mm when the file is already millimeters."""
    if len(points) == 0:
        return points
    extent = points.max(axis=0) - points.min(axis=0)
    dims = None
    if extras and isinstance(extras.get("dimensions_mm"), dict):
        box = extras["dimensions_mm"]
        dims = np.array([float(box.get("x", 0)), float(box.get("y", 0)), float(box.get("z", 0))])
    if dims is not None and np.all(dims > 0):
        as_mm = np.sort(extent * 1000.0)
        as_is = np.sort(extent)
        target = np.sort(dims)
        if np.abs(as_is - target).sum() + 1e-3 < np.abs(as_mm - target).sum():
            return points
    return points * 1000.0


def yup_to_zup(points: np.ndarray) -> np.ndarray:
    if len(points) == 0:
        return points
    return np.column_stack([points[:, 0], -points[:, 2], points[:, 1]])


def meshes_from_glb(data: bytes, name: str) -> list[dict]:
    gltf, blob = glb_chunks(data)
    extras = (gltf.get("asset") or {}).get("extras") or {}
    nodes = gltf.get("nodes") or []
    meshes = []

    def walk(index: int, parent: np.ndarray) -> None:
        node = nodes[index]
        world = parent @ matrix_of(node)
        mesh_index = node.get("mesh")
        if mesh_index is not None:
            parts = []
            for primitive in gltf["meshes"][mesh_index].get("primitives") or []:
                points, faces = decode_primitive(gltf, blob, primitive)
                if len(points) and len(faces):
                    parts.append((points, faces))
            if parts:
                points = np.concatenate([item[0] for item in parts], axis=0)
                faces = []
                cursor = 0
                for item_points, item_faces in parts:
                    faces.append(item_faces + cursor)
                    cursor += len(item_points)
                meshes.append({
                    "name": node.get("name") or name,
                    "points": transform_points(points, world),
                    "faces": np.concatenate(faces, axis=0),
                })
        for child in node.get("children") or []:
            walk(child, world)

    scene = (gltf.get("scenes") or [{}])[gltf.get("scene") or 0]
    root = np.eye(4)
    for index in scene.get("nodes") or []:
        walk(index, root)
    up = str(extras.get("up_axis") or "y").lower()
    for mesh in meshes:
        mesh["points"] = to_millimeters(mesh["points"], extras)
        if up != "z":
            mesh["points"] = yup_to_zup(mesh["points"])
        mesh["name"] = clean_mesh_name(mesh["name"] or name)
    return [mesh for mesh in meshes if len(mesh["faces"])]


def clean_mesh_name(name: str) -> str:
    name = re.sub(r"_fil\d+$", "", name.strip())
    name = re.sub(r"\.(stl|3mf|glb)$", "", name, flags=re.IGNORECASE)
    return safe_stem(name)


def read_stl_bytes(data: bytes, name: str) -> list[dict]:
    if len(data) >= 84:
        count = struct.unpack_from("<I", data, 80)[0]
        if count and 84 + 50 * count == len(data):
            record = np.dtype([("n", "<f4", (3,)), ("v", "<f4", (3, 3)), ("a", "<u2")])
            rows = np.frombuffer(data, dtype=record, count=count, offset=84)
            points = rows["v"].reshape(-1, 3).astype(np.float64)
            faces = np.arange(count * 3, dtype=np.int64).reshape(-1, 3)
            return [{"name": name, "points": points, "faces": faces}]
    text = data.decode("utf-8", "replace")
    nums = re.findall(r"vertex\s+(\S+)\s+(\S+)\s+(\S+)", text, flags=re.IGNORECASE)
    if not nums:
        return []
    points = np.array([[float(a), float(b), float(c)] for a, b, c in nums], dtype=np.float64)
    faces = np.arange(len(points), dtype=np.int64).reshape(-1, 3)
    return [{"name": name, "points": points, "faces": faces}]


def read_3mf_settings_names(archive: zipfile.ZipFile) -> dict[str, str]:
    """Map object id -> display name from Bambu model_settings.config when present."""
    names: dict[str, str] = {}
    for item in archive.namelist():
        if not item.lower().endswith("model_settings.config"):
            continue
        import xml.etree.ElementTree as ET

        try:
            root = ET.fromstring(archive.read(item))
        except ET.ParseError:
            continue
        for element in root.iter():
            if local_tag(element) != "object":
                continue
            oid = element.attrib.get("id")
            if not oid:
                continue
            for meta in element:
                if local_tag(meta) == "metadata" and meta.attrib.get("key") == "name":
                    label = (meta.attrib.get("value") or "").strip()
                    if label:
                        names[oid] = safe_stem(Path(label).stem if "." in label else label)
                    break
    return names


def read_3mf_bytes(data: bytes, name: str) -> list[dict]:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        settings_names = read_3mf_settings_names(archive)
        models = [item for item in archive.namelist() if item.lower().endswith(".model")]
        # The root model lists the build items; object meshes may live in 3D/Objects/*.model.
        roots = [item for item in models if Path(item).name.lower() == "3dmodel.model"]
        found = []
        if roots:
            for item in roots:
                found.extend(read_3mf_xml(
                    archive.read(item),
                    Path(item).stem or name,
                    archive=archive,
                    settings_names=settings_names,
                ))
        else:
            for item in models:
                found.extend(read_3mf_xml(archive.read(item), Path(item).stem or name, settings_names=settings_names))
        if found:
            return found
        meshes = []
        for item in archive.namelist():
            if item.lower().endswith(".stl"):
                meshes.extend(read_stl_bytes(archive.read(item), Path(item).stem))
        return meshes


def local_tag(element) -> str:
    return element.tag.rsplit("}", 1)[-1]


def matrix_from_3mf(raw: str | None) -> np.ndarray:
    """3MF writes a 3×4 row-major matrix: nine rotation values, then translation."""
    matrix = np.eye(4)
    if not raw:
        return matrix
    nums = [float(part) for part in raw.split()]
    if len(nums) != 12:
        return matrix
    matrix[0] = [nums[0], nums[1], nums[2], nums[9]]
    matrix[1] = [nums[3], nums[4], nums[5], nums[10]]
    matrix[2] = [nums[6], nums[7], nums[8], nums[11]]
    return matrix


def apply_3mf_transform(points: np.ndarray, raw: str | None) -> np.ndarray:
    return transform_points(points, matrix_from_3mf(raw))


def mesh_arrays(mesh, scale: float) -> tuple[np.ndarray, np.ndarray]:
    points = []
    faces = []
    for child in mesh:
        kind = local_tag(child)
        if kind == "vertices":
            for vertex in child:
                if local_tag(vertex) != "vertex":
                    continue
                points.append([
                    float(vertex.attrib.get("x", 0)),
                    float(vertex.attrib.get("y", 0)),
                    float(vertex.attrib.get("z", 0)),
                ])
        elif kind == "triangles":
            for tri in child:
                if local_tag(tri) != "triangle":
                    continue
                faces.append([
                    int(tri.attrib.get("v1", 0)),
                    int(tri.attrib.get("v2", 0)),
                    int(tri.attrib.get("v3", 0)),
                ])
    if not points or not faces:
        return np.zeros((0, 3)), np.zeros((0, 3), dtype=np.int64)
    return np.array(points, dtype=np.float64) * scale, np.array(faces, dtype=np.int64)


def read_3mf_xml(data: bytes, name: str, archive: zipfile.ZipFile | None = None, settings_names: dict[str, str] | None = None) -> list[dict]:
    """One mesh per 3MF object. Component objects expand to the meshes they reference."""
    import xml.etree.ElementTree as ET

    root = ET.fromstring(data)
    unit = (root.attrib.get("unit") or "millimeter").lower()
    scale = {"micron": 0.001, "millimeter": 1.0, "centimeter": 10.0, "meter": 1000.0, "inch": 25.4, "foot": 304.8}.get(unit, 1.0)
    objects = {}
    settings_names = settings_names or {}

    def ingest(blob: bytes) -> None:
        piece = ET.fromstring(blob)
        piece_unit = (piece.attrib.get("unit") or unit).lower()
        piece_scale = {"micron": 0.001, "millimeter": 1.0, "centimeter": 10.0, "meter": 1000.0, "inch": 25.4, "foot": 304.8}.get(piece_unit, scale)
        for element in piece.iter():
            if local_tag(element) != "object":
                continue
            oid = element.attrib.get("id") or str(len(objects))
            points = None
            faces = None
            components = []
            for child in list(element):
                kind = local_tag(child)
                if kind == "mesh":
                    parsed_points, parsed_faces = mesh_arrays(child, piece_scale)
                    if len(parsed_faces):
                        points, faces = parsed_points, parsed_faces
                elif kind == "components":
                    for comp in child:
                        if local_tag(comp) != "component":
                            continue
                        cid = comp.attrib.get("objectid")
                        if cid:
                            components.append((cid, matrix_from_3mf(comp.attrib.get("transform"))))
            label = (element.attrib.get("name") or "").strip() or settings_names.get(oid, "")
            objects[oid] = {
                "name": label,
                "points": points,
                "faces": faces,
                "components": components,
            }

    ingest(data)
    if archive is not None:
        for item in archive.namelist():
            if item.lower().endswith(".model") and Path(item).name.lower() != "3dmodel.model":
                ingest(archive.read(item))
    if not objects:
        return []
    items = []
    for element in root.iter():
        if local_tag(element) == "item" and element.attrib.get("objectid"):
            items.append((element.attrib["objectid"], matrix_from_3mf(element.attrib.get("transform"))))
    meshes = []
    seen: set[str] = set()

    def emit(oid: str, parent: np.ndarray, inherited: str, stack: frozenset[str]) -> None:
        if oid in stack or oid not in objects:
            return
        obj = objects[oid]
        seen.add(oid)
        label = obj["name"] or settings_names.get(oid) or inherited or name
        if obj["points"] is not None:
            meshes.append({
                "name": clean_mesh_name(label),
                "points": transform_points(obj["points"], parent),
                "faces": obj["faces"],
            })
        nxt = stack | {oid}
        for cid, local in obj["components"]:
            emit(cid, parent @ local, label, nxt)

    if items:
        for oid, matrix in items:
            emit(oid, matrix, name, frozenset())
        for oid, obj in objects.items():
            if oid not in seen and obj["points"] is not None:
                emit(oid, np.eye(4), name, frozenset())
    else:
        for oid, obj in objects.items():
            if obj["points"] is not None:
                emit(oid, np.eye(4), name, frozenset())
    return meshes


def meshes_from_bytes(data: bytes, name: str) -> list[dict]:
    kind = sniff(data)
    if kind == "stl":
        return read_stl_bytes(data, name)
    if kind == "glb":
        return meshes_from_glb(data, name)
    if kind == "zip":
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            names = archive.namelist()
            glbs = [item for item in names if item.lower().endswith(".glb")]
            if glbs:
                meshes = []
                for item in glbs:
                    meshes.extend(meshes_from_glb(archive.read(item), Path(item).stem))
                return meshes
            if any(item.lower().endswith(".model") for item in names):
                return read_3mf_bytes(data, name)
            meshes = []
            for item in names:
                if item.lower().endswith(".stl"):
                    meshes.extend(read_stl_bytes(archive.read(item), Path(item).stem))
            if meshes:
                return meshes
            if any(item.lower().endswith(".3mf") for item in names):
                nested = []
                for item in names:
                    if item.lower().endswith(".3mf"):
                        nested.extend(read_3mf_bytes(archive.read(item), Path(item).stem))
                return nested
    return []


def public_glb_zip(instance: dict | None) -> tuple[bytes | None, str]:
    files = ((instance or {}).get("extention") or {}).get("extensionModelFileList") or []
    ranked = sorted(files, key=lambda item: 0 if item.get("compressType") == "low_compression_glb" else 1)
    for item in ranked:
        url = item.get("modelFile") or ""
        if not url.startswith("https://"):
            continue
        status, _, body = http_get(url)
        if status == 200 and body:
            label = item.get("compressType") or "public glb"
            print(f"public preview: {label}, {len(body)} bytes")
            return body, label
        print(f"public preview HTTP {status}")
    return None, ""


def split_loose_objects(points: np.ndarray, faces: np.ndarray, name: str, tol: float = 0.05, min_faces: int = 40, number_shells: bool = False) -> list[dict]:
    """One part per disconnected object. A print-in-place preview often packs them into one mesh."""
    if len(faces) == 0:
        return []
    welded_key = np.round(points / tol).astype(np.int64)
    _, inverse = np.unique(welded_key, axis=0, return_inverse=True)
    welded = inverse[faces]
    keep = (welded[:, 0] != welded[:, 1]) & (welded[:, 1] != welded[:, 2]) & (welded[:, 0] != welded[:, 2])
    welded = welded[keep]
    faces = faces[keep]
    if len(faces) == 0:
        return []
    count = int(inverse.max()) + 1
    parent = np.arange(count, dtype=np.int32)

    def find(node: int) -> int:
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = int(parent[node])
        return node

    def union(left: int, right: int) -> None:
        left, right = find(left), find(right)
        if left != right:
            parent[right] = left

    for face in welded:
        union(int(face[0]), int(face[1]))
        union(int(face[0]), int(face[2]))
    groups: dict[int, list[int]] = {}
    for index, face in enumerate(welded):
        groups.setdefault(find(int(face[0])), []).append(index)
    # The compressed preview leaves specks. Creator files keep every shell.
    groups = {root: indexes for root, indexes in groups.items() if len(indexes) >= min_faces}
    if not groups:
        return [{"name": name, "points": points, "faces": faces}]
    ordered = sorted(groups, key=lambda root: -len(groups[root]))
    parts = []
    for root in ordered:
        subset = faces[np.array(groups[root], dtype=np.int64)]
        used = np.unique(subset)
        remap = np.full(len(points), -1, dtype=np.int64)
        remap[used] = np.arange(len(used))
        parts.append({"name": name, "points": points[used], "faces": remap[subset]})
    if len(parts) == 1:
        return parts
    if number_shells:
        for index, part in enumerate(parts):
            if index:
                part["name"] = f"{name} {index + 1}"
        return parts
    blade = 1
    piece = 1
    for index, part in enumerate(parts):
        if index == 0:
            continue
        span = part["points"].max(axis=0) - part["points"].min(axis=0)
        ordered_span = sorted(float(value) for value in span)
        long = ordered_span[2]
        if long > 80 and long > 4 * max(ordered_span[0], 1e-6):
            part["name"] = f"{name} blade {blade}"
            blade += 1
        else:
            part["name"] = f"{name} piece {piece}"
            piece += 1
    return parts


def listed_source_files(design: dict) -> list[dict]:
    found = []

    def walk(items) -> None:
        for item in items or []:
            if item.get("isDir"):
                walk(item.get("children"))
            elif item.get("modelName"):
                found.append({
                    "name": item.get("modelName"),
                    "type": item.get("modelType") or "",
                    "bytes": item.get("modelSize") or 0,
                })

    walk((design.get("designExtension") or {}).get("model_files"))
    return found


def drop_degenerate(points: np.ndarray, faces: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    if len(faces) == 0:
        return points, faces
    tris = points[faces]
    area = np.linalg.norm(np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]), axis=1)
    keep = area > 1e-8
    faces = faces[keep]
    if len(faces) == 0:
        return np.zeros((0, 3)), faces
    used = np.unique(faces.reshape(-1))
    remap = np.full(len(points), -1, dtype=np.int64)
    remap[used] = np.arange(len(used))
    return points[used], remap[faces]


def lay_long_side_on_x(points: np.ndarray) -> np.ndarray:
    """Turn the part so a shelf row stays shallow enough for the 256 mm bed."""
    span = points.max(axis=0) - points.min(axis=0)
    if span[1] <= span[0]:
        return points
    turned = points.copy()
    turned[:, 0] = -points[:, 1]
    turned[:, 1] = points[:, 0]
    return turned


def arrange(parts: list[dict], bed: float = 256.0, gap: float = 8.0) -> None:
    cursor_x = gap
    cursor_y = gap
    row_depth = 0.0
    for part in parts:
        points = lay_long_side_on_x(part["points"])
        minimum = points.min(axis=0)
        maximum = points.max(axis=0)
        width = float(maximum[0] - minimum[0])
        depth = float(maximum[1] - minimum[1])
        if cursor_x + width > bed - gap and cursor_x > gap:
            cursor_y += row_depth + gap
            cursor_x = gap
            row_depth = 0.0
        shifted = points.copy()
        shifted[:, 0] += cursor_x - minimum[0]
        shifted[:, 1] += cursor_y - minimum[1]
        shifted[:, 2] -= shifted[:, 2].min()
        part["points"] = shifted
        cursor_x += width + gap
        row_depth = max(row_depth, depth)


def write_stl(path: Path, points: np.ndarray, faces: np.ndarray) -> None:
    triangles = points[faces].astype("<f4")
    edge_a = triangles[:, 1] - triangles[:, 0]
    edge_b = triangles[:, 2] - triangles[:, 0]
    normal = np.cross(edge_a, edge_b)
    length = np.linalg.norm(normal, axis=1)
    normal = normal / np.maximum(length[:, None], 1e-12)
    count = len(triangles)
    record = np.zeros(count, dtype=[("n", "<f4", (3,)), ("v", "<f4", (3, 3)), ("a", "<u2")])
    record["n"] = normal.astype("<f4")
    record["v"] = triangles
    header = b"Model Desk personal-use import".ljust(80, b"\0")
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as handle:
        handle.write(header)
        handle.write(struct.pack("<I", count))
        handle.write(record.tobytes())


def image_extension(data: bytes, content_type: str) -> str:
    if data.startswith(b"\xff\xd8"):
        return ".jpg"
    if data.startswith(b"\x89PNG"):
        return ".png"
    if data.startswith(b"RIFF") and b"WEBP" in data[:16]:
        return ".webp"
    lowered = content_type.lower()
    if "png" in lowered:
        return ".png"
    if "jpeg" in lowered or "jpg" in lowered:
        return ".jpg"
    if "webp" in lowered:
        return ".webp"
    return ".img"


def shrink_cover(data: bytes) -> tuple[bytes, str]:
    if Image is None:
        return data, image_extension(data, "")
    image = Image.open(io.BytesIO(data))
    image = image.convert("RGB")
    image.thumbnail((1400, 1400))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=82, optimize=True)
    return out.getvalue(), ".jpg"


def save_cover(design: dict, folder: Path) -> str | None:
    url = design.get("coverUrl") or ""
    if not url.startswith("https://"):
        pictures = ((design.get("designExtension") or {}).get("design_pictures") or [])
        if pictures:
            url = pictures[0].get("url") or ""
    if not url.startswith("https://"):
        return None
    status, ctype, body = http_get(url)
    if status != 200 or not body:
        print(f"cover image HTTP {status}")
        return None
    body, extension = shrink_cover(body) if Image is not None else (body, image_extension(body, ctype))
    relative = f"renders/cover{extension}"
    dest = folder / relative
    dest.parent.mkdir(parents=True, exist_ok=True)
    for old in dest.parent.glob("cover.*"):
        if old != dest:
            old.unlink()
    dest.write_bytes(body)
    return relative


def render_previews(parts: list[dict], folder: Path) -> list[str]:
    if Image is None:
        print("Pillow is not installed, so no shaded preview was drawn.")
        return []
    written = []
    for view, relative in (("iso", "renders/assembled.png"), ("top", "renders/top.png")):
        image = paint(parts, view)
        dest = folder / relative
        dest.parent.mkdir(parents=True, exist_ok=True)
        image.save(dest, "PNG")
        written.append(relative)
    return written


def paint(parts: list[dict], view: str) -> "Image.Image":
    """Painter's preview. The STL the viewer loads stays full resolution."""
    width, height = 960, 640
    image = Image.new("RGB", (width, height), (243, 236, 223))
    draw = ImageDraw.Draw(image)
    light = np.array([0.2, -0.35, 0.91]) if view == "top" else np.array([0.35, -0.45, 0.82])
    light = light / np.linalg.norm(light)
    clouds = []
    for part in parts:
        points = part["points"]
        faces = part["faces"]
        if len(faces) > 18000:
            faces = faces[:: int(np.ceil(len(faces) / 18000))]
        if view == "top":
            screen = np.column_stack([points[:, 0], -points[:, 1]])
            depth = points[:, 2]
        else:
            yaw, pitch = np.deg2rad(32), np.deg2rad(28)
            cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
            x, y, z = points[:, 0], points[:, 1], points[:, 2]
            xr = cy * x + sy * y
            yr = -sy * x + cy * y
            screen = np.column_stack([xr, -(cp * yr - sp * z)])
            depth = sp * yr + cp * z
        clouds.append((screen, depth, faces))
    stacked = np.concatenate([item[0] for item in clouds], axis=0)
    minimum = stacked.min(axis=0)
    maximum = stacked.max(axis=0)
    span = np.maximum(maximum - minimum, 1e-6)
    scale = min((width - 56) / span[0], (height - 56) / span[1])
    origin = np.array([(width - span[0] * scale) / 2, (height - span[1] * scale) / 2])
    batch = []
    for index, part in enumerate(parts):
        screen, depth, faces = clouds[index]
        pixels = (screen - minimum) * scale + origin
        color = hex_rgb(COLORS[index % len(COLORS)])
        tris = part["points"][faces]
        normals = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        lengths = np.linalg.norm(normals, axis=1)
        normals = normals / np.maximum(lengths[:, None], 1e-12)
        tone = 0.42 + 0.58 * np.abs(normals @ light)
        flat = pixels[faces]
        mean_depth = depth[faces].mean(axis=1)
        for i in range(len(faces)):
            shade = tone[i]
            rgb = tuple(int(channel * shade) for channel in color)
            poly = [(float(flat[i, k, 0]), float(flat[i, k, 1])) for k in range(3)]
            batch.append((float(mean_depth[i]), rgb, poly))
    batch.sort(key=lambda item: item[0])
    for _, rgb, poly in batch:
        draw.polygon(poly, fill=rgb)
    return image


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def part_id(name: str, used: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "part"
    base = base[:40].strip("-") or "part"
    candidate = base
    number = 2
    while candidate in used:
        candidate = f"{base}-{number}"
        number += 1
    used.add(candidate)
    return candidate


def bounds(parts: list[dict]) -> tuple[list[float], list[float]]:
    cloud = np.concatenate([part["points"] for part in parts], axis=0)
    minimum = cloud.min(axis=0)
    maximum = cloud.max(axis=0)
    center = ((minimum + maximum) / 2).round(3).tolist()
    span = (maximum - minimum).round(3).tolist()
    return center, span


def clean_meshes(meshes: list[dict], files_source: str) -> list[dict]:
    cleaned = []
    creator = files_source == "creator"
    for mesh in meshes:
        points, faces = drop_degenerate(mesh["points"], mesh["faces"])
        if len(faces) == 0:
            continue
        cleaned.extend(split_loose_objects(
            points,
            faces,
            mesh["name"],
            min_faces=1 if creator else 40,
            number_shells=creator,
        ))
    return cleaned


def zip_payloads(data: bytes) -> list[tuple[str, str, bytes]]:
    found = []
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            parts = [part for part in info.filename.split("/") if part]
            if not parts or parts[0] == "__MACOSX":
                continue
            name = parts[-1]
            if name.startswith(".") or name.startswith("._"):
                continue
            suffix = Path(name).suffix.lower()
            if suffix in MESH_SUFFIXES:
                found.append((name, suffix, archive.read(info)))
    return found


def collect_payloads(directory: Path) -> tuple[list[tuple[str, str, bytes]], list[str]]:
    """Collect mesh files once. Loose files win over the same name inside a zip."""
    found: dict[str, tuple[str, str, bytes]] = {}
    errors = []
    for path in sorted(directory.rglob("*")):
        if not path.is_file() or path.name.startswith("."):
            continue
        suffix = path.suffix.lower()
        if suffix in MESH_SUFFIXES:
            key = path.name.lower()
            if key not in found:
                found[key] = (path.name, suffix, path.read_bytes())
        elif suffix == ".zip":
            try:
                for name, item_suffix, data in zip_payloads(path.read_bytes()):
                    key = name.lower()
                    if key not in found:
                        found[key] = (name, item_suffix, data)
            except zipfile.BadZipFile:
                errors.append(f"{path.name}: BadZipFile")
    payloads = sorted(found.values(), key=lambda item: item[0].lower())
    return payloads, errors


def meshes_from_payload(name: str, suffix: str, data: bytes) -> tuple[list[dict], str]:
    stem = safe_stem(Path(name).stem)
    if suffix in {".step", ".stp"}:
        return [], f"{name}: STEP is not parsed"
    try:
        if suffix == ".3mf":
            meshes = read_3mf_bytes(data, stem)
        elif suffix == ".stl":
            meshes = read_stl_bytes(data, stem)
        else:
            return [], f"{name}: unsupported file"
    except Exception as exc:
        return [], f"{name}: {exc.__class__.__name__}"
    if not meshes:
        return [], f"{name}: no mesh objects"
    return meshes, ""


def load_creator_files(directory: Path) -> tuple[list[dict], list[tuple[str, bytes]], str]:
    """Read creator 3MF, STL, and STEP files. 3MF objects win over loose STL and STEP."""
    directory = Path(directory)
    if not directory.is_dir():
        return [], [], f"Creator files directory is missing: {directory}"
    try:
        payloads, errors = collect_payloads(directory)
    except OSError as exc:
        return [], [], f"Creator files failed to parse ({exc})."
    if not payloads and not errors:
        return [], [], "Creator files directory has no 3MF, STL, or STEP files."
    meshes: list[dict] = []
    plates: list[tuple[str, bytes]] = []
    for name, suffix, data in payloads:
        if suffix != ".3mf":
            continue
        found, error = meshes_from_payload(name, suffix, data)
        if found:
            meshes.extend(found)
            plates.append((name, data))
        elif error:
            errors.append(error)
    if meshes:
        return meshes, plates, ""
    for name, suffix, data in payloads:
        if suffix != ".stl":
            continue
        found, error = meshes_from_payload(name, suffix, data)
        if found:
            meshes.extend(found)
        elif error:
            errors.append(error)
    if meshes:
        return meshes, [], ""
    for name, suffix, data in payloads:
        if suffix not in {".step", ".stp"}:
            continue
        _, error = meshes_from_payload(name, suffix, data)
        if error:
            errors.append(error)
    detail = "; ".join(errors) or "no mesh could be read"
    return [], [], f"Creator files failed to parse ({detail})."


def choose_files_source(files_dir: Path | None, creator_meshes: list, creator_error: str) -> tuple[str, str]:
    """Creator files are the default. The public preview is the flagged fallback.

    Returns (filesSource, reason). The reason is empty for creator files.
    """
    if creator_meshes:
        return "creator", ""
    if files_dir is None:
        return "preview", "No creator files directory was given."
    return "preview", creator_error or "Creator files failed to parse."


def mesh_download_note(files_source: str, downloads: list[dict], preview_kind: str, has_plate: bool) -> str:
    if files_source == "creator":
        if has_plate:
            return "These are the creator's files. The original 3MF is the downloadable plate."
        return "These are the creator's files."
    login_lines = [item for item in downloads if item.get("requiresLogin")]
    if login_lines:
        return (
            "The STL/3MF download needs a MakerWorld login ("
            + "; ".join(f"{item['label']}: {item['message']}" for item in login_lines)
            + "). This file is the public preview mesh, converted to STL."
        )
    if preview_kind:
        return f"Mesh came from the public {preview_kind}."
    return "Mesh came from the public model download."


def mesh_label_for(files_source: str, preview_kind: str, has_plate: bool) -> str:
    if files_source == "creator":
        return "creator 3MF" if has_plate else "creator STL"
    return preview_kind or "public download"


def copy_plates(folder: Path, plates: list[tuple[str, bytes]]) -> list[str]:
    dest_dir = folder / "plates"
    if dest_dir.exists():
        for old in dest_dir.glob("*.3mf"):
            old.unlink()
    dest_dir.mkdir(parents=True, exist_ok=True)
    used: set[str] = set()
    relative = []
    for name, data in plates:
        filename = Path(name).name or "plate.3mf"
        filename = re.sub(r"[^\w. +-]+", " ", filename).strip() or "plate.3mf"
        if not filename.lower().endswith(".3mf"):
            filename += ".3mf"
        candidate = filename
        number = 2
        while candidate.lower() in used:
            candidate = f"{filename[:-4]} {number}.3mf"
            number += 1
        used.add(candidate.lower())
        (dest_dir / candidate).write_bytes(data)
        relative.append(f"plates/{candidate}")
    return relative


def cli_options(args: list[str]) -> tuple[str | None, str | None, bool, list[str]]:
    requested = None
    files_dir = None
    stl_palette = False
    positional = []
    index = 0
    while index < len(args):
        token = args[index]
        if token == "--id":
            if index + 1 >= len(args):
                fail("--id needs a folder name")
            requested = args[index + 1]
            index += 2
            continue
        if token == "--files-dir":
            if index + 1 >= len(args):
                fail("--files-dir needs a directory of creator 3MF, STL, or STEP files")
            files_dir = args[index + 1]
            index += 2
            continue
        if token == "--stl-palette":
            stl_palette = True
            index += 1
            continue
        if token.startswith("--"):
            fail(f"Unknown option {token}")
        positional.append(token)
        index += 1
    return requested, files_dir, stl_palette, positional


def write_project(folder: Path, design: dict, page_url: str, model_id: str, parts: list[dict], downloads: list[dict], preview_kind: str, files_source: str = "preview", files_source_reason: str = "", plate_blobs: list | None = None, previous: dict | None = None) -> dict:
    author = (design.get("designCreator") or {})
    previous = previous or {}
    previous_manifest = previous.get("manifest") or {}
    previous_import = previous.get("import") or {}
    previous_credit = previous_manifest.get("makerworld") or {}
    author_name = (
        previous_credit.get("author")
        or previous_import.get("author")
        or author.get("name")
        or author.get("handle")
        or "MakerWorld maker"
    )
    author_handle = previous_credit.get("authorHandle") or author.get("handle") or ""
    license_code = (
        previous_credit.get("licenseCode")
        or previous_import.get("licenseCode")
        or (design.get("license") or "")
    ).strip()
    license_text = (
        previous_credit.get("license")
        or previous_import.get("license")
        or license_label(license_code)
    )
    summary = previous_manifest.get("summary") or catalog_summary(design.get("summary") or "", design.get("title") or "")
    title = previous_manifest.get("name") or design.get("title") or folder.name
    page = (previous_credit.get("url") or previous_import.get("url") or page_url).split("?")[0]
    plate_blobs = plate_blobs or []
    has_plate = files_source == "creator" and bool(plate_blobs)
    download_note = mesh_download_note(files_source, downloads, preview_kind, has_plate)
    today = datetime.date.today().isoformat()
    version = int(previous_manifest.get("version") or 0) + 1
    cover = save_cover(design, folder)
    renders = []
    if cover:
        renders.append(cover)
    # Keep a previous cover if MakerWorld did not return one this time.
    if not renders:
        for old in sorted((folder / "renders").glob("cover.*")) if (folder / "renders").exists() else []:
            renders.append(f"renders/{old.name}")
            break
    painted = render_previews(parts, folder)
    renders = [item for item in renders if not item.endswith(("/assembled.png", "/top.png"))] + painted
    used_ids = set()
    used_files = set()
    manifest_parts = []
    stl_dir = folder / "stl"
    if stl_dir.exists():
        for old in stl_dir.glob("*.stl"):
            old.unlink()
    for part in parts:
        name = part["name"]
        ident = part_id(name, used_ids)
        stem = safe_stem(name).lower()
        filename = f"{stem} v{version}.stl"
        suffix = 2
        while filename in used_files:
            filename = f"{stem} {suffix} v{version}.stl"
            suffix += 1
        used_files.add(filename)
        relative = f"stl/{filename}"
        write_stl(folder / relative, part["points"], part["faces"])
        manifest_parts.append({
            "id": ident,
            "name": name,
            "file": relative,
            "color": COLORS[len(manifest_parts) % len(COLORS)],
            "pos": [0, 0, 0],
            "rot": [0, 0, 0],
            "explode": [0, 0, 28 + 18 * len(manifest_parts)],
        })
    center, span = bounds(parts) if parts else ([0, 0, 0], [1, 1, 1])
    history = list(previous_manifest.get("history") or [])
    history_note = (
        "Replaced the public preview with the creator's files. " + download_note
        if previous_manifest and files_source == "creator"
        else "Imported for personal use. " + download_note
    )
    history.append({"version": version, "date": today, "note": history_note})
    manifest = {
        "id": folder.name,
        "name": title,
        "version": version,
        "printer": previous_manifest.get("printer") or "Bambu Lab X2D",
        "nozzle": previous_manifest.get("nozzle") or "0.4",
        "bed": previous_manifest.get("bed") or [256, 256, 261],
        "kind": "mesh",
        "origin": "makerworld",
        "makerworld": {
            "url": page,
            "modelId": int(model_id),
            "author": author_name,
            "authorHandle": author_handle,
            "license": license_text,
            "licenseCode": license_code,
            "personalUse": True,
            "download": download_note,
        },
        "summary": summary,
        "updated": today,
        "parts": manifest_parts,
        "plates": copy_plates(folder, plate_blobs) if files_source == "creator" else [],
        "renders": renders,
        "camera": {"target": center, "span": span},
        "history": history,
    }
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    record = {
        "source": "makerworld",
        "personalUseOnly": True,
        "url": page,
        "modelId": int(model_id),
        "title": manifest["name"],
        "author": author_name,
        "license": license_text,
        "licenseCode": license_code,
        "importedAt": previous_import.get("importedAt") or today,
        "updatedAt": today,
        "downloads": downloads or previous_import.get("downloads") or [],
        "mesh": mesh_label_for(files_source, preview_kind, has_plate),
        "filesSource": files_source,
    }
    if files_source == "preview":
        record["filesSourceReason"] = files_source_reason
    record["sourceFiles"] = listed_source_files(design) or previous_import.get("sourceFiles") or []
    record["note"] = PERSONAL_USE_NOTE
    (folder / "import.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    readme = f"""# {manifest['name']}

Imported from MakerWorld for personal use. This is a mesh, not a parametric model. Open it in the Model Desk editor to move, cut, combine, or add shapes. There are no parametric sliders.

- Maker: {author_name}
- License: {license_text}
- Link: {record['url']}

{download_note}

Keep this attribution with the model. Do not drop the author or the license.
"""
    (folder / "README.md").write_text(readme, encoding="utf-8")
    return {
        "id": folder.name,
        "name": manifest["name"],
        "summary": summary,
        "version": version,
        "thumb": f"{folder.name}/{renders[0]}" if renders else "",
        "source": "makerworld",
        "author": author_name,
        "license": license_text,
        "url": record["url"],
        "personalUse": True,
    }


def update_catalog(entry: dict) -> None:
    path = ROOT / "catalog.json"
    catalog = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"projects": []}
    projects = [item for item in catalog.get("projects") or [] if item.get("id") != entry["id"]]
    projects.append(entry)
    catalog["projects"] = projects
    path.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")


def pick_folder(title: str, model_id: str, requested: str | None) -> Path:
    slug = requested or slugify(title, model_id)
    slug = re.sub(r"[^a-z0-9-]+", "-", slug.lower()).strip("-")
    if not slug:
        slug = f"makerworld-{model_id}"
    folder = ROOT / slug
    marker = folder / "import.json"
    if folder.exists() and marker.exists():
        try:
            previous = json.loads(marker.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            previous = {}
        if str(previous.get("modelId")) not in ("", str(int(model_id))):
            folder = ROOT / f"{slug}-{model_id}"
    elif folder.exists() and not marker.exists():
        folder = ROOT / f"{slug}-{model_id}"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def load_stl_palette(directory: Path) -> tuple[list[dict], list[tuple[str, bytes]], str]:
    """Keep each STL as one selectable size. Still ship any 3MF as the plate."""
    directory = Path(directory)
    if not directory.is_dir():
        return [], [], f"Creator files directory is missing: {directory}"
    payloads, errors = collect_payloads(directory)
    plates = [(name, data) for name, suffix, data in payloads if suffix == ".3mf"]
    meshes = []
    for name, suffix, data in payloads:
        if suffix != ".stl":
            continue
        found, error = meshes_from_payload(name, suffix, data)
        if found:
            # One selectable part per size file. Do not split print-in-place shells here.
            for mesh in found:
                points, faces = drop_degenerate(mesh["points"], mesh["faces"])
                if len(faces):
                    meshes.append({"name": mesh["name"], "points": points, "faces": faces})
        elif error:
            errors.append(error)
    if meshes:
        return meshes, plates, ""
    detail = "; ".join(errors) or "no STL could be read"
    return [], plates, f"Creator STL palette failed to parse ({detail})."


def import_url(raw_url: str, requested_id: str | None = None, files_dir: Path | None = None, stl_palette: bool = False) -> Path:
    page_url, model_id = parse_model_url(raw_url)
    design = load_design(model_id)
    instance = choose_instance(design)
    raw, notes = attempt_raw_downloads(model_id, instance)
    creator_meshes: list[dict] = []
    plate_blobs: list[tuple[str, bytes]] = []
    creator_error = ""
    if files_dir is not None:
        if stl_palette:
            creator_meshes, plate_blobs, creator_error = load_stl_palette(files_dir)
        else:
            creator_meshes, plate_blobs, creator_error = load_creator_files(files_dir)
    files_source, reason = choose_files_source(files_dir, creator_meshes, creator_error)
    preview_kind = ""
    if files_source == "creator":
        meshes = creator_meshes
    else:
        meshes = []
        plate_blobs = []
        blob, kind = public_glb_zip(instance)
        if blob:
            meshes = meshes_from_bytes(blob, safe_stem(design.get("title") or "model"))
            preview_kind = kind or "public glb"
            notes.append({
                "label": "public instance GLB",
                "requiresLogin": False,
                "used": True,
                "compressType": kind,
            })
        if not meshes and raw:
            meshes = meshes_from_bytes(raw, safe_stem(design.get("title") or "model"))
            if meshes:
                preview_kind = "public STL/3MF download"
    if not meshes:
        detail = f" {reason}" if reason else ""
        fail("No public mesh was available, and the STL/3MF download needs a login." + detail, 2)
    cleaned = meshes if (files_source == "creator" and stl_palette) else clean_meshes(meshes, files_source)
    if not cleaned:
        fail("The mesh had no triangles.", 2)
    arrange(cleaned)
    folder = pick_folder(design.get("title") or "", model_id, requested_id)
    previous = {}
    if (folder / "manifest.json").exists():
        try:
            previous["manifest"] = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            previous["manifest"] = {}
    if (folder / "import.json").exists():
        try:
            previous["import"] = json.loads((folder / "import.json").read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            previous["import"] = {}
    entry = write_project(
        folder,
        design,
        page_url,
        model_id,
        cleaned,
        notes,
        preview_kind,
        files_source,
        reason,
        plate_blobs,
        previous,
    )
    update_catalog(entry)
    login = [item["message"] for item in notes if item.get("requiresLogin")]
    print(f"Imported {entry['name']}")
    print(f"  {entry['url']}")
    print(f"  {entry['license']} · {entry['author']}")
    print(f"  parts: {len(cleaned)}")
    print(f"  filesSource: {files_source}")
    if reason:
        print(f"  reason: {reason}")
    if login:
        print("  STL/3MF download needed login: " + "; ".join(login))
    else:
        print("  STL/3MF download was public")
    print(f"  folder: {folder.relative_to(ROOT)}")
    return folder


def run_checks() -> None:
    good = [
        "https://makerworld.com/en/models/13849",
        "https://makerworld.com/en/models/13849-portable-cable-organizer-winder",
        "https://www.makerworld.com/zh/models/1123776?from=search",
        "http://makerworld.com/de/models/7/",
    ]
    bad = [
        "https://makerworld.com/models/13849",
        "https://printables.com/model/13849",
        "https://evil.example/en/models/13849",
        "https://makerworld.com.evil/en/models/13849",
        "https://user:pass@makerworld.com/en/models/13849",
        "javascript:alert(1)",
        "",
    ]
    for url in good:
        match = MAKERWORLD_URL.match(url)
        if not match:
            fail(f"expected to accept {url}")
    for url in bad:
        if MAKERWORLD_URL.match(url or ""):
            fail(f"expected to reject {url}")
    print("url checks ok")


def main() -> None:
    args = sys.argv[1:]
    if not args or args[0] in {"-h", "--help"}:
        print(__doc__.strip())
        raise SystemExit(0 if args else 1)
    if args[0] == "--check":
        run_checks()
        return
    requested, files_dir, stl_palette, positional = cli_options(args)
    if len(positional) != 1:
        fail("Pass one MakerWorld model URL.")
    import_url(positional[0], requested, Path(files_dir) if files_dir else None, stl_palette=stl_palette)


if __name__ == "__main__":
    main()
