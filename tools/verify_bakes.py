"""Check the public files independently of the raw-distance calculation."""

import argparse
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy import ndimage

from bake_head import BAND, BOUNDS, HEADS, KEYS, LEVELS, ROOT, SCANS

CATALOG = ROOT / "public" / "heads"
SHOTS = ROOT / "shots" / "bakes"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_alignment(info, recipe):
    source = SCANS / Path(recipe["mesh"]).with_suffix(".json")
    raw = json.loads(source.read_text())
    transform = np.array(info["meshToCanonical"])
    linear = transform[:3, :3]
    scale = 6.4 / np.linalg.norm(np.subtract(raw["leftEye"], raw["rightEye"]))
    rotation = linear / scale
    require(np.allclose(rotation.T @ rotation, np.eye(3)), "Non-uniform scale")
    require(np.isclose(np.linalg.det(rotation), 1), "Mirrored transform")
    marks = info["landmarks"]
    for key in KEYS:
        transformed = linear @ raw[key] + transform[:3, 3]
        require(np.allclose(marks[key], transformed), f"Stale landmark: {key}")
    require(np.allclose(marks["leftEye"], [3.2, 0, 0]), "Left eye misplaced")
    require(np.allclose(marks["rightEye"], [-3.2, 0, 0]), "Right eye misplaced")
    require(marks["noseTip"][2] > 0, "Nose behind the eyes")


def read_volume(folder, level):
    payload = (folder / level["file"]).read_bytes()
    digest = hashlib.sha256(payload).hexdigest()
    require(digest == level["sha256"] and digest[:12] in level["file"], "Content hash mismatch")
    require(len(payload) == level["bytes"], "Compressed size mismatch")
    dims = np.array(level["dimensions"])
    step = level["voxelSize"]
    bounds = np.array(level["gridBounds"])
    require(dims[1] == level["resolution"] and np.isclose(step * dims[1], 33), "Wrong resolution")
    require(np.allclose(bounds[1] - bounds[0], dims * step), "Non-cubic voxels")
    require(np.allclose(bounds.mean(0), BOUNDS.mean(0)), "Off-centre volume")
    padding = BOUNDS[0] - bounds[0]
    require(np.all((padding >= 0) & (padding < step / 2)), "Incorrect padding")
    packed = np.frombuffer(gzip.decompress(payload), dtype="<f2")
    field = packed.reshape(*dims[::-1]).astype(np.float32)
    require(np.isfinite(field).all() and np.max(np.abs(field)) <= BAND, "Invalid band")
    return field


def measure(field, level, marks):
    h = level["voxelSize"]
    start = np.array(level["gridBounds"][0])

    def sample(xyz):
        # Match trilinear sampling of cell-centred texture data.
        index = (np.array(xyz) - start) / h - 0.5
        return ndimage.map_coordinates(field, index[:, ::-1].T, order=1)

    distances = np.abs(sample([marks[k] for k in KEYS]))
    # Eye centres chosen for facial symmetry can sit off the carved irises.
    for key, distance in zip(KEYS, distances):
        limit = 0.2 if key in ("leftEye", "rightEye") else h
        require(
            distance <= limit,
            f"{key} is {distance:.4f} cm off the surface (limit {limit:.4f} cm)",
        )
    nose = np.array(marks["noseTip"])
    inside = sample([[0, 0, -8], [0, 4, -7], nose - [0, 0, 0.5]])
    outside = sample([[0, 0, 5], [0, 14.5, -7], nose + [0, 0, 0.5]])
    require(np.all(inside < 0) and np.all(outside > 0), f"Wrong sign: {inside}, {outside}")
    for axis in range(3):
        require(field.take([0, -1], axis=axis).min() > 0, "Surface touches a box wall")
    _, components = ndimage.label(field < 0)
    require(components == 1, f"Found {components} separate solids")

    # Include every voxel within one step, even at creases and the cut rim.
    near = np.abs(field) <= h
    lengths = np.sqrt(sum(g[near] ** 2 for g in np.gradient(field, h)))
    p05, median, p95 = np.percentile(lengths, [5, 50, 95])
    within = np.mean(np.abs(lengths - 1) <= 0.10)
    require(within >= 0.95, f"Only {within:.2%} of near-surface gradients within 10% of 1")
    return {
        "inside": inside[0], "outside": outside[0], "error": np.max(distances),
        "count": lengths.size, "p05": p05, "median": median, "p95": p95, "within": within,
    }


def verify_head(recipe, entry, plots):
    path = CATALOG / entry["meta"]
    info = json.loads(path.read_text(encoding="utf-8"))
    for key in ("id", "name", "source", "license", "credit"):
        require(info[key] == entry[key] == recipe[key], f"Mismatched {key}")
    require(info["bounds"] == BOUNDS.tolist() and info["band"] == BAND, "Wrong bounds or band")
    require(info["encoding"] == "R16F" and info["byteOrder"] == "little-endian", "Wrong encoding")
    check_alignment(info, recipe)
    require(tuple(row["resolution"] for row in info["levels"]) == LEVELS, "Missing or duplicate level")
    for level in info["levels"]:
        field = read_volume(path.parent, level)
        stats = measure(field, level, info["landmarks"])
        name = f"{info['id']}-{level['resolution']}"
        print(f"{name}: {level['bytes']:,} bytes, interior {stats['inside']:+.3f} cm, "
              f"exterior {stats['outside']:+.3f} cm, |grad| median {stats['median']:.5f}, "
              f"within 10%: {stats['within']:.2%}", flush=True)
        if plots:
            from bake_plots import proof_sheet
            proof_sheet(info, level, field, stats, SHOTS / (name + ".png"))
        yield info, level, stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-only", action="store_true", help="skip figures and report")
    args = parser.parse_args()
    manifest = json.loads((CATALOG / "manifest.json").read_text(encoding="utf-8"))
    entries = {h["id"]: h for h in manifest["heads"]}
    rows = []
    if not args.check_only:
        SHOTS.mkdir(exist_ok=True, parents=True)
    for recipe in HEADS:
        rows.extend(verify_head(recipe, entries[recipe["id"]], not args.check_only))
    if not args.check_only:
        from bake_plots import report
        report(rows, SHOTS / "README.md")


if __name__ == "__main__":
    main()
