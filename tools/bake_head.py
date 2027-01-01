"""Bake full-resolution scan meshes into cell-centred, narrow-band SDFs."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import igl
import numpy as np
from scipy import ndimage
import trimesh

ROOT = Path(__file__).resolve().parents[1]
SCANS = ROOT / "scans"
HEADS = json.loads(Path(__file__).with_name("heads.json").read_text(encoding="utf-8"))
LEVELS = (128, 256, 320)
BOUNDS = np.array([[-12, -18, -23], [12, 15, 6]], dtype=float)
BAND = 1.5
KEYS = ("leftEye", "rightEye", "noseTip", "mouthCenter", "chin")


def alignment(landmarks):
    """Return a proper rotation, a single scale and the raw eye midpoint."""
    points = np.array([landmarks[k] for k in KEYS], dtype=float)
    if points.shape != (5, 3) or not np.isfinite(points).all():
        raise ValueError("Expected five finite XYZ landmarks")
    left, right, nose, mouth, chin = points
    origin = (left + right) / 2
    separation = np.linalg.norm(left - right)
    if separation == 0:
        raise ValueError("Eye centres coincide")

    # The subject's left is +X when viewed from +Z. Only pitch remains free.
    x = (left - right) / separation
    up = origin - (mouth + chin) / 2
    up -= np.dot(up, x) * x
    if np.linalg.norm(up) < 1e-8 * separation:
        raise ValueError("Mouth and chin do not define an upright direction")
    y = up / np.linalg.norm(up)
    z = np.cross(x, y)
    if np.dot(nose - origin, z) <= 0:
        raise ValueError("Nose tip is behind the eyes (Z <= 0). Check for swapped leftEye and rightEye.")
    return np.stack([x, y, z]), 6.4 / separation, origin


def load_head(path, landmarks):
    rotation, scale, center = alignment(landmarks)
    # A GLB may have multiple transformed nodes. Concatenate in scene space.
    mesh = trimesh.load_mesh(path, process=False)
    if mesh.is_empty or not np.isfinite(mesh.vertices).all():
        raise ValueError(f"Invalid mesh: {path}")
    vertices = (np.asarray(mesh.vertices) - center) @ rotation.T * scale
    faces = np.asarray(mesh.faces, dtype=np.int64)
    transform = np.eye(4)
    transform[:3, :3] = rotation * scale
    transform[:3, 3] = -rotation @ center * scale
    marks = {k: ((landmarks[k] - center) @ rotation.T * scale).tolist() for k in KEYS}
    return vertices, faces, transform, marks


def grid(res):
    """Preserve cubic voxels by padding each shorter axis symmetrically."""
    lo, hi = BOUNDS
    step = float(max(hi - lo) / res)
    dims = np.ceil((hi - lo) / step).astype(int)
    center = (hi + lo) / 2
    edges = np.stack([center - dims * step / 2, center + dims * step / 2])
    axes = tuple(start + step * (np.arange(n) + 0.5) for start, n in zip(edges[0], dims))
    return step, edges, axes


def scan_distance(vertices, faces, axes, limit):
    """Query the full mesh once per grid to reuse libigl's acceleration trees."""
    x, y, z = axes
    points = np.empty((len(z), len(y), len(x), 3))
    points[..., 0] = x
    points[..., 1] = y[:, None]
    points[..., 2] = z[:, None, None]
    queries = points.reshape(-1, 3)
    signed, _, closest, _ = igl.signed_distance(
        queries, vertices, faces, igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER,
        -limit, limit,
    )
    # The winding estimate affects the magnitude slightly. Use its sign and
    # the exact distance to the closest triangle, in centimetres.
    known = np.isfinite(signed)
    delta = queries[known] - closest[known]
    signed[known] = np.copysign(np.linalg.norm(delta, axis=1), signed[known])
    field = signed.reshape(points.shape[:-1])
    # libigl 2.6.3 returns NaN outside the query band. Each unknown region
    # is separated from the other sign by multiple layers of known samples.
    missing = ~known.reshape(field.shape)
    inside = ndimage.binary_propagation(field < 0, mask=missing)
    field[missing] = np.where(inside[missing], -limit, limit)
    return field


def smooth_max(a, b, width):
    """Rounded SDF intersection. Exactly max(a,b) outside the blend."""
    overlap = np.maximum(width - np.abs(a - b), 0)
    return np.maximum(a, b) + overlap**2 / (4 * width)


def trim_neck(field, axes, cut):
    """Intersect the bust with a leaning, oval neck open above the jaw."""
    x, y, z = axes
    cx, cz = cut["centerAtYMinus12"]
    rx, rz = cut["radii"]
    lean = cut["lean"]
    width = cut["rounding"]

    # Flare more rapidly at the front to spare the jaw while removing
    # the raised collar at the back. Both halves meet tangentially.
    changed = np.zeros_like(field, dtype=bool)
    for j, height in enumerate(y):
        if height > cut["nape"] + 5:
            continue
        flare = cut["flare"] * (height - cut["waist"]) ** 2
        flare += cut["napeFlare"] * max(0, height - cut["nape"]) ** 2
        jaw = cut["jawFlare"] * max(0, height - cut["jaw"]) ** 2
        u = (x - cx) / (rx + flare)
        depth = z[:, None] - cz - lean * (height + 12)
        v = depth / (rz + flare + np.where(depth > 0, jaw, 0))
        rho = np.hypot(u, v)
        oval = (rho - 1) * (min(rx, rz) + flare)
        # The rim rises gently around the perimeter with a rounded transition.
        base = cut["bottom"] - height + 0.6 * rho**2
        neck = smooth_max(oval, base, width)
        changed[:, j] = neck > field[:, j] - cut["blend"]
        field[:, j] = smooth_max(field[:, j], neck, cut["blend"])
    redistance_cut(field, changed, axes)
    return np.clip(field, -BAND, BAND).astype("<f2")


def redistance_cut(field, changed, axes):
    """Restore unit gradients after blending without touching uncut features."""
    x, y, z = axes
    # Smooth CSG preserves a zero set but not true distance. Reconstruct the
    # cut locally, with enough overlap to include the closest unmodified skin.
    mask = changed & (np.abs(field) <= BAND + 0.5)
    if not mask.any():
        return
    indices = np.nonzero(mask)
    end = int(indices[1].max()) + 2 + int(np.ceil((BAND + 0.5) / (y[1] - y[0])))
    segment = field[:, :end]
    nz, ny, nx = segment.shape
    positions = np.empty((*segment.shape, 3))
    positions[..., 0] = x
    positions[..., 1] = y[:ny, None]
    positions[..., 2] = z[:, None, None]
    verts, faces, _ = igl.marching_cubes(
        segment.ravel(), positions.reshape(-1, 3), nx, ny, nz
    )
    d2, _, _ = igl.point_mesh_squared_distance(positions[indices], verts, faces)
    field[indices] = np.copysign(np.sqrt(d2), field[indices])


def remove_isolated_samples(field):
    """Drop single-voxel specks left by sampling thin edges such as nostrils."""
    neighbours = ndimage.generate_binary_structure(3, 1)
    neighbours[1, 1, 1] = False
    # Only change the sign where all six face neighbours are outside.
    isolated = (field < 0) & ndimage.binary_erosion(field > 0, structure=neighbours)
    field[isolated] *= -1


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n",
                    encoding="utf-8")


def bake_level(vertices, faces, cut, res, out):
    step, edges, axes = grid(res)
    raw = scan_distance(vertices, faces, axes, BAND + cut["blend"])
    field = trim_neck(raw, axes, cut)
    remove_isolated_samples(field)
    if not np.isfinite(field).all() or field.min() >= 0:
        raise ValueError("Invalid field or no interior. Check the mesh and landmark units.")
    for axis in range(3):
        if field.take([0, -1], axis=axis).min() <= 0:
            raise ValueError(f"Surface reaches {'ZYX'[axis]} box boundary. Check the neck settings.")
    data = gzip.compress(field.tobytes(), compresslevel=9, mtime=0)
    digest = hashlib.sha256(data).hexdigest()
    name = f"{res}-{digest[:12]}.sdf"
    (out / name).write_bytes(data)
    print(f"  {name}   {len(data):,} bytes", flush=True)
    return {
        "resolution": res,
        "dimensions": list(field.shape[::-1]),
        "voxelSize": step,
        "gridBounds": edges.tolist(),
        "file": name,
        "bytes": len(data),
        "sha256": digest,
    }


def bake(head, mesh_path, marks, resolutions, destination):
    with TemporaryDirectory() as folder:
        if mesh_path.suffix.lower() == ".zip":
            with ZipFile(mesh_path) as archive:
                mesh_path = archive.extract(head["mesh"], folder)
        vertices, faces, transform, aligned = load_head(mesh_path, marks)

    print(f"{head['name']}   {len(faces):,} triangles", flush=True)
    destination.mkdir(parents=True, exist_ok=True)
    levels = [bake_level(vertices, faces, head["neck"], res, destination) for res in resolutions]
    info = {key: head[key] for key in ("id", "name", "credit", "source", "license")}
    write_json(destination / "meta.json", {
        **info,
        "triangleCount": len(faces),
        "meshToCanonical": transform.tolist(),
        "landmarks": aligned,
        "bounds": BOUNDS.tolist(),
        "units": "cm",
        "band": BAND,
        "encoding": "R16F",
        "byteOrder": "little-endian",
        "order": "x-fastest, then y, then z",
        "compression": "gzip",
        "levels": levels,
    })
    return {**info, "meta": head["id"] + "/meta.json"}


def read_landmarks(path):
    try:
        marks = json.loads(path.read_text(encoding="utf-8"))
        alignment(marks)
        return marks
    except (ValueError, KeyError, OSError) as exc:
        raise ValueError(f"{path}: {exc}") from exc


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mesh", type=Path, nargs="?", help="extracted mesh or its ZIP")
    parser.add_argument("landmarks", type=Path, nargs="?", help="matching JSON from calibration")
    parser.add_argument("--res", type=int, nargs="+", choices=LEVELS, default=LEVELS)
    parser.add_argument("--out", type=Path, help="single-head directory, or manifest root in batch mode")
    args = parser.parse_args()
    if bool(args.mesh) != bool(args.landmarks):
        parser.error("Supply both mesh and landmark paths, or neither to bake the full catalog.")
    root = ROOT / "public" / "heads"
    try:
        if args.mesh:
            marks = read_landmarks(args.landmarks)
            name = args.mesh.name.removesuffix(".zip")
            head = next((h for h in HEADS if h["mesh"] == name), None)
            if not head:
                parser.error("Add credits and neck settings for this mesh in tools/heads.json.")
            bake(head, args.mesh, marks, args.res, args.out or root / head["id"])
            return
        # Check both files before doing any expensive work or writing any levels.
        inputs = [(h, read_landmarks(SCANS / Path(h["mesh"]).with_suffix(".json"))) for h in HEADS]
        out = args.out or root
        catalog = [bake(h, SCANS / (h["mesh"] + ".zip"), marks, args.res, out / h["id"])
                   for h, marks in inputs]
        write_json(out / "manifest.json", {"heads": catalog})
    except (ValueError, OSError, KeyError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
