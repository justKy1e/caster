"""Offline inspection plots from decoded voxels. No source mesh is used here."""

from matplotlib.figure import Figure
from matplotlib.ticker import MultipleLocator
import numpy as np

INK = "#1b2933"
MUTED = "#526470"
TEAL = "#12676a"
RUST = "#9b461f"


def relief(field, view):
    """Shade the finite-difference normal at each column's first sign change."""
    if view == "Front":
        columns = field[::-1]
    elif view == "Side":
        columns = field.transpose(2, 1, 0)
    else:
        columns = field[:, :, ::-1]

    k = np.argmax(columns <= 0, axis=0)
    row, col = np.nonzero(k)
    edge = k[row, col]
    a = columns[edge - 1, row, col]
    b = columns[edge, row, col]
    t = a / (a - b)

    def component(axis):
        g = np.gradient(columns, axis=axis)
        return (1 - t) * g[edge - 1, row, col] + t * g[edge, row, col]

    normal = np.stack([component(2), component(1), -component(0)])
    normal /= np.maximum(np.linalg.norm(normal, axis=0), 1e-8)
    brightness = np.clip(0.28 + np.array([-0.42, 0.47, 0.55]) @ normal, 0.12, 1)
    image = np.empty((*k.shape, 3))
    image[:] = [0.15, 0.18, 0.20]
    image[row, col] = brightness[:, None] * [1, 0.98, 0.93]
    return image


def panel(fig, left, top, xlim, ylim, title, plane):
    """Lay out all five plots at the same physical scale on the page."""
    width, height = abs(xlim[1] - xlim[0]), ylim[1] - ylim[0]
    ax = fig.add_axes([left / 96, 1 - (top + height) / 84, width / 96, height / 84])
    ax.set(xlim=xlim, ylim=ylim, aspect="equal")
    ax.set_title(title, loc="left", fontsize=13, color=INK, weight="bold", pad=9)
    ax.set_title(plane, loc="right", fontsize=10, color=MUTED, pad=9)
    for axis in (ax.xaxis, ax.yaxis):
        axis.set_major_locator(MultipleLocator(5))
        axis.set_minor_locator(MultipleLocator(1))
    ax.tick_params(which="both", colors=MUTED, labelsize=9, length=0, pad=5)
    ax.grid(which="minor", lw=0.35, color="#839098", alpha=0.34)
    ax.grid(which="major", lw=0.7, color="#8296a1", alpha=0.52)
    for edge in ax.spines.values():
        edge.set_color("#89979d")
        edge.set_linewidth(0.6)
    return ax


def section(ax, field, bounds, step, height, points):
    # Interpolate to the landmark plane, even between Y samples.
    index = (height - bounds[0, 1]) / step - 0.5
    j = int(np.floor(index))
    plane = field[:, j] * (1 - (index - j)) + field[:, j + 1] * (index - j)
    x = bounds[0, 0] + (np.arange(plane.shape[1]) + 0.5) * step
    z = bounds[0, 2] + (np.arange(plane.shape[0]) + 0.5) * step
    ax.imshow(plane, origin="lower", extent=[*bounds[:, 0], *bounds[:, 2]],
              cmap="BrBG_r", vmin=-2, vmax=2, interpolation="bilinear")
    ax.contour(x, z, plane, levels=[-1, -0.5, 0.5, 1], colors=INK,
               linewidths=0.55, alpha=0.55, linestyles="solid")
    ax.contour(x, z, plane, levels=[0], colors=INK, linewidths=1.4)
    for px, _, pz in points:
        ax.scatter(px, pz, s=50, color="#fa572b", edgecolor="white", linewidth=1.2, zorder=4)


def proof_sheet(info, level, field, stats, path):
    fig = Figure(figsize=(16, 14), facecolor="#f9f8f4")
    step, res = level["voxelSize"], level["resolution"]
    bounds = np.array(level["gridBounds"])
    x, y, z = np.array(info["bounds"]).T
    marks = info["landmarks"]
    fig.text(0.05, 0.951, info["name"], fontsize=24, color=INK, weight="bold")
    fig.text(0.95, 0.963, f"CASTER    /    SDF    /    {res}", fontsize=13, color=TEAL,
             weight="bold", ha="right")
    fig.text(0.95, 0.942, "Centimetres    ·    1 cm grid    ·    5 cm divisions",
             fontsize=11, color=MUTED, ha="right")

    for name, left, axis, direction, label in [
        ("Front", 5, 0, 1, "X  /  Y"),
        ("Side", 33.5, 2, 1, "Z  /  Y"),
        ("Back", 67, 0, -1, "X  /  Y"),
    ]:
        ax = panel(fig, left, 10, (z if axis == 2 else x)[::direction], y, name, label)
        ax.imshow(relief(field, name), origin="lower", interpolation="bilinear",
                  extent=[*bounds[::direction, axis], *bounds[:, 1]])

    eyes = panel(fig, 5, 50, x, z, "Eyes", "Y = 0 cm")
    section(eyes, field, bounds, step, 0, [marks["leftEye"], marks["rightEye"]])
    tip = marks["noseTip"]
    nose = panel(fig, 67, 50, x, z, "Nose tip", f"Y = {tip[1]:.2f} cm")
    section(nose, field, bounds, step, tip[1], [tip])
    measurements(fig, info, level, stats)
    fig.text(0.05, 0.013, "Horizontal slices    /    X right, Z up    ·    Dots mark landmarks    ·    Contours every 0.5 cm",
             color=MUTED, fontsize=11)
    fig.text(0.80, 0.013, "Negative inside", color=TEAL, ha="right", weight="bold", fontsize=11)
    fig.text(0.95, 0.013, "Positive outside", color=RUST, ha="right", weight="bold", fontsize=11)
    fig.savefig(path, dpi=120)


def measurements(fig, info, level, stats):
    fig.text(0.35, 0.419, "Volume checks", fontsize=14, color=INK, weight="bold")
    size = level["bytes"] / 1_000_000
    rows = [
        ("Full mesh", f"{info['triangleCount']:,} triangles"),
        ("Grid  ·  X × Y × Z", " × ".join(map(str, level["dimensions"]))),
        ("Voxel edge", f"{level['voxelSize']:.5f} cm"),
        ("Gzip  ·  R16F", f"{size:.3f} MB"),
        ("Inside  ·  (0, 0, −8)", f"{stats['inside']:+.2f} cm"),
        ("Outside  ·  (0, 0, 5)", f"{stats['outside']:+.2f} cm"),
        ("Median gradient length", f"{stats['median']:.4f}"),
        ("5th to 95th percentile", f"{stats['p05']:.4f} – {stats['p95']:.4f}"),
        ("Within 10% of unit length", f"{stats['within']:.2%}"),
    ]
    for i, (label, value) in enumerate(rows):
        pos = 0.382 - 0.032 * i - (0.016 if i >= 4 else 0)
        fig.text(0.35, pos, label, color=MUTED, fontsize=11)
        color = RUST if i == 3 and size > 8 else INK
        fig.text(0.65, pos, value, ha="right", color=color, fontsize=11, weight="bold")
    fig.text(0.35, 0.073, f"{stats['count']:,} samples within one voxel of the surface",
             color=MUTED, fontsize=10)


def report(rows, path):
    lines = [
        "# Baked head checks", "",
        "Each link opens a gridded proof sheet made from the compressed volume. "
        "The top row shows the first zero crossing along each view axis, shaded by the measured gradient. "
        "The lower slices pass through the eyes and nose tip, with signed distances in centimetres.", "",
        "The download budget is 8,000,000 bytes per file. "
        "The 128 preview is a separate download.", "",
        "<!-- prettier-ignore -->",
        "| Head | Level | Gzip bytes | Over 8 MB | Grid X × Y × Z | Median gradient length | P05–P95 | Within 10% of 1 |",
        "| --- | ---: | ---: | --- | --- | ---: | --- | ---: |",
    ]
    for info, level, stats in rows:
        res = level["resolution"]
        grid = " × ".join(map(str, level["dimensions"]))
        above = "Yes" if level["bytes"] > 8_000_000 else "No"
        lines.append(
            f"| {info['name']} | [{res}]({info['id']}-{res}.png) | {level['bytes']:,} | {above} | "
            f"{grid} | {stats['median']:.5f} | {stats['p05']:.4f}–{stats['p95']:.4f} | {stats['within']:.2%} |"
        )
    lines += [
        "", "## Method", "",
        "Run `python tools/verify_bakes.py` to verify the hashes, inflate the `.sdf` files, "
        "check the eye frame and reproduce the figures. The gradient test uses centred differences "
        "in centimetres at every sample with absolute distance no greater than one voxel edge. "
        "It includes creases and the neck rim.", "",
        "Each volume has one connected negative region and positive values on all six walls. "
        "The interior probes are at (0, 0, −8), (0, 4, −7) and 0.5 cm behind the nose tip. "
        "The exterior probes are at (0, 0, 5), (0, 14.5, −7) and 0.5 cm in front of the nose tip. "
        "The nose, mouth and chin are within one voxel of the surface. "
        "Eye centres may be up to 0.2 cm off the surface. Woman’s Head uses eye points "
        "chosen for facial symmetry because the carved irises look sideways.", "",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")
