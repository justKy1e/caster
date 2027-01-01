import { describe, expect, test } from "vitest";
import { Raycaster, Vector3 } from "three";
import { landmarkFile, type Point } from "../src/calibrate/landmarks";
import { loadScan } from "../src/calibrate/scan";

describe("Landmark download", () => {
  const clicks: Point[] = [
    [12.345, 2, -3],
    [-1, 2, 3],
    [0, 0, 0],
    [2, 5, 6],
    [7, -2, 8],
  ];

  test("keeps the file stem and all five points in the scan's coordinate system", () => {
    const file = landmarkFile("Head scan.02.OBJ", clicks);
    expect(file.name).toBe("Head scan.02.json");
    expect(JSON.parse(file.json)).toEqual({
      leftEye: clicks[0],
      rightEye: clicks[1],
      noseTip: clicks[2],
      mouthCenter: clicks[3],
      chin: clicks[4],
    });
  });
  test("rejects incomplete and non-finite coordinates", () => {
    expect(() => landmarkFile("head.stl", clicks.slice(1))).toThrow();
    expect(() =>
      landmarkFile("head.stl", [...clicks.slice(1), [NaN, 2, 3]]),
    ).toThrow();
  });
});

// One triangle in a GLB scene with two nested transforms.
function triangleGLB() {
  const vertices = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const scene = JSON.stringify({
    asset: { version: "2.0" },
    buffers: [{ byteLength: vertices.byteLength }],
    bufferViews: [{ buffer: 0, byteLength: vertices.byteLength }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    nodes: [
      { translation: [2, 3, 4], children: [1] },
      { scale: [2, 2, 2], mesh: 0 },
    ],
    scenes: [{ nodes: [0] }],
    scene: 0,
  });
  const json = scene.padEnd(Math.ceil(scene.length / 4) * 4);
  const total = 28 + json.length + vertices.byteLength;
  return new File(
    [
      new Uint32Array([0x46546c67, 2, total, json.length, 0x4e4f534a]),
      json,
      new Uint32Array([vertices.byteLength, 0x004e4942]),
      vertices,
    ],
    "triangle.glb",
  );
}

const plyHeader = `ply
format ascii 1.0
element vertex 3
property double x
property double y
property double z
`;
const vertices = "2 3 4\n4 3 4\n2 5 4\n";

test.each([
  new File(["v 2 3 4\nv 4 3 4\nv 2 5 4\nf 1 2 3\n"], "triangle.OBJ"),
  new File(
    [
      `solid test
facet normal 0 0 1
outer loop
vertex 2 3 4
vertex 4 3 4
vertex 2 5 4
endloop
endfacet
endsolid test
`,
    ],
    "triangle.stl",
  ),
  new File(
    [
      plyHeader,
      "element face 1\nproperty list uchar int vertex_indices\nend_header\n",
      vertices,
      "3 0 1 2\n",
    ],
    "triangle.ply",
  ),
  triangleGLB(),
])(
  "ray picks an off-centre surface in $name without rescaling",
  async (file) => {
    const scan = await loadScan(file);
    expect(scan.bounds.min.toArray()).toEqual([2, 3, 4]);
    expect(scan.bounds.max.toArray()).toEqual([4, 5, 4]);
    const ray = new Raycaster(new Vector3(2.5, 3.5, 10), new Vector3(0, 0, -1));
    const [hit] = ray.intersectObject(scan.surface);
    expect(hit.point.toArray()).toEqual([2.5, 3.5, 4]);
    scan.dispose();
  },
);

test("rejects a point cloud instead of inventing faces", async () => {
  const cloud = new File([plyHeader, "end_header\n", vertices], "cloud.ply");
  await expect(loadScan(cloud)).rejects.toThrow("no faces");
});
