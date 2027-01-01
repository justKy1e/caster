"""Run with python -m unittest discover -s tools."""

import json
import unittest
from pathlib import Path

import numpy as np
from numpy.testing import assert_allclose

import bake_head as bake


class AlignmentTests(unittest.TestCase):
    def setUp(self):
        self.marks = [
            json.loads((bake.SCANS / Path(head["mesh"]).with_suffix(".json")).read_text())
            for head in bake.HEADS
        ]

    def test_eyes_origin_and_handedness(self):
        for marks in self.marks:
            rotation, scale, origin = bake.alignment(marks)
            assert_allclose(rotation @ rotation.T, np.eye(3), atol=1e-12)
            self.assertAlmostEqual(np.linalg.det(rotation), 1)
            left, right, nose, mouth, chin = (
                rotation @ (marks[k] - origin) * scale for k in bake.KEYS
            )
            assert_allclose(left, [3.2, 0, 0], atol=1e-12)
            assert_allclose(right, [-3.2, 0, 0], atol=1e-12)
            self.assertGreater(nose[2], 0)
            self.assertTrue(chin[1] < mouth[1] < nose[1] < 0)

    def test_swapped_eyes_are_an_error_for_either_head(self):
        for marks in self.marks:
            marks["leftEye"], marks["rightEye"] = marks["rightEye"], marks["leftEye"]
            with self.assertRaisesRegex(ValueError, "behind the eyes.*swapped"):
                bake.alignment(marks)

    def test_independent_of_scan_axes_scale_and_translation(self):
        marks = self.marks[0]
        # A cyclic permutation of XYZ is a rotation, with determinant +1.
        changed = {key: np.roll(value, 1) * 0.017 + [4, 6, 12] for key, value in marks.items()}
        r1, s1, c1 = bake.alignment(marks)
        r2, s2, c2 = bake.alignment(changed)
        for key in marks:
            assert_allclose(r1 @ (marks[key] - c1) * s1, r2 @ (changed[key] - c2) * s2,
                            atol=1e-11)

    def test_degenerate_points_fail_early(self):
        marks = self.marks[0]
        with self.assertRaisesRegex(ValueError, "coincide"):
            bake.alignment({**marks, "leftEye": marks["rightEye"]})
        with self.assertRaisesRegex(ValueError, "upright"):
            bake.alignment({**marks, "mouthCenter": marks["rightEye"], "chin": marks["leftEye"]})


class VolumeTests(unittest.TestCase):
    def test_only_isolated_interior_samples_change_sign(self):
        field = np.full((5, 5, 5), 0.1, dtype="<f2")
        field[1, 1, 1:3] = -0.04
        field[2, 2, 2] = -0.0036  # Only a diagonal connection to the pair.
        expected = field.copy()
        expected[2, 2, 2] = 0.0036
        bake.remove_isolated_samples(field)
        np.testing.assert_array_equal(field, expected)

    def test_grid_covers_shared_box_symmetrically(self):
        for res in bake.LEVELS:
            step, edges, axes = bake.grid(res)
            self.assertEqual(len(axes[1]), res)
            self.assertAlmostEqual(step, 33 / res)
            assert_allclose(edges.mean(axis=0), bake.BOUNDS.mean(axis=0))
            padding = bake.BOUNDS[0] - edges[0]
            self.assertTrue(np.all((padding >= 0) & (padding < step / 2)))
            for axis in axes:
                assert_allclose(np.diff(axis), step)

    def test_bounded_distances_saturate_with_correct_sign(self):
        # A box is an analytic distance test, independent of either scan.
        import trimesh
        box = trimesh.creation.box(extents=[4, 4, 4])
        axis = np.arange(-4, 4.1, 0.25)
        d = bake.scan_distance(box.vertices, box.faces, [axis] * 3, 1.5)
        assert_allclose(d[16, 16], np.clip(abs(axis) - 2, -1.5, 1.5), atol=1e-6)
