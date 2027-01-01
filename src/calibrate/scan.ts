import {
  Box3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LoadingManager,
  Mesh,
  MeshLambertMaterial,
  Vector3,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { PLYLoader } from "three/addons/loaders/PLYLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";

async function parseMesh(file: File): Promise<Object3D> {
  switch (file.name.split(".").pop()?.toLowerCase()) {
    case "obj":
      return new OBJLoader().parse(await file.text());
    case "stl": {
      const geometry = new STLLoader().parse(await file.arrayBuffer());
      // STL exporters sometimes supply zero facet normals.
      geometry.computeVertexNormals();
      return new Mesh(geometry);
    }
    case "ply": {
      const buffer = await file.arrayBuffer();
      const geometry = new PLYLoader().parse(buffer);
      // The loader can expand faces with per-face colours or UVs, so a
      // missing index alone doesn't tell us if this was a point cloud.
      if (!geometry.index) {
        const header = new TextDecoder()
          .decode(buffer.slice(0, 65536))
          .split("end_header")[0];
        if (!/^element\s+face\s+[1-9]/m.test(header))
          throw new Error("The PLY has no faces to pick.");
      }
      // PLY supports doubles, WebGL vertex attributes do not.
      for (const [key, attr] of Object.entries(geometry.attributes)) {
        if (attr.array instanceof Float64Array) {
          geometry.setAttribute(
            key,
            new Float32BufferAttribute(attr.array, attr.itemSize),
          );
        }
      }
      return new Mesh(geometry);
    }
    case "glb": {
      // A file selected on this device must never fetch sidecar files.
      const manager = new LoadingManager().setURLModifier((url) => {
        if (/^(data|blob):/i.test(url)) return url;
        throw new Error("Use a self-contained GLB.");
      });
      const gltf = await new GLTFLoader(manager).parseAsync(
        await file.arrayBuffer(),
        "",
      );
      return gltf.scene;
    }
    default:
      throw new Error("Choose an STL, OBJ, PLY or GLB.");
  }
}

export async function loadScan(file: File) {
  const source = await parseMesh(file);
  source.updateMatrixWorld(true);
  const surface = new Group();
  const material = new MeshLambertMaterial({
    color: 0xe0dfdb,
    side: DoubleSide,
  });

  // Keep each mesh in file coordinates, including nested GLB node transforms.
  // Imported lights, lines and cameras are not part of the pickable surface.
  source.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return;
    const geometry = node.geometry;
    const count =
      geometry.index?.count ?? geometry.getAttribute("position")?.count;
    if (!count || count < 3) return;
    if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(node.matrixWorld);
    surface.add(mesh);
  });
  surface.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(surface, true);
  const size = bounds.getSize(new Vector3()).length();
  if (!Number.isFinite(size) || size === 0)
    throw new Error("No usable mesh found.");
  return {
    name: file.name,
    surface,
    bounds,
    dispose() {
      for (const mesh of surface.children) {
        if (mesh instanceof Mesh) mesh.geometry.dispose();
      }
      material.dispose();
    },
  };
}

export type Scan = Awaited<ReturnType<typeof loadScan>>;
