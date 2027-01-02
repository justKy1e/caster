import { Data3DTexture, HalfFloatType, LinearFilter, RedFormat } from "three";

type Point = [number, number, number];
type Box = [Point, Point];

export type Head = {
  id: string;
  name: string;
  meta: string;
  credit: { artist: string; date: string; medium: string; collection: string };
  source: string;
};

export type Level = {
  resolution: number;
  dimensions: Point;
  gridBounds: Box;
  voxelSize: number;
  file: string;
  bytes: number;
};

export type Metadata = {
  bounds: Box;
  band: number;
  landmarks: { mouthCenter: Point };
  levels: Level[];
};

export function selection(params: URLSearchParams) {
  const res = params.get("res");
  return {
    head: params.get("head") ?? "napoleon",
    levels: res === "128" ? [128] : [128, res === "320" ? 320 : 256],
    stats: params.get("stats") === "1",
  };
}

async function request(url: URL) {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Could not load ${url.pathname} (${response.status}).`);
  return response;
}

export async function catalog(): Promise<Head[]> {
  const url = new URL(
    import.meta.env.BASE_URL + "heads/manifest.json",
    document.baseURI,
  );
  const { heads } = await (await request(url)).json();
  return heads.map((head: Head) => ({
    ...head,
    meta: new URL(head.meta, url).href,
  }));
}

export async function metadata(head: Head): Promise<Metadata> {
  const meta = await (await request(new URL(head.meta))).json();
  if (
    meta.encoding !== "R16F" ||
    meta.byteOrder !== "little-endian" ||
    meta.compression !== "gzip"
  ) {
    throw new Error("Unsupported head file format.");
  }
  return meta;
}

export async function unpack(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  level: Level,
  onProgress: (fraction: number) => void,
) {
  let loaded = 0;
  const count = new TransformStream<
    Uint8Array<ArrayBuffer>,
    Uint8Array<ArrayBuffer>
  >({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      onProgress(loaded / level.bytes);
      controller.enqueue(chunk);
    },
  });
  const raw = stream
    .pipeThrough(count)
    .pipeThrough(new DecompressionStream("gzip"));
  const data = await new Response(raw).arrayBuffer();
  const [width, height, depth] = level.dimensions;
  if (
    loaded !== level.bytes ||
    data.byteLength !== 2 * width * height * depth
  ) {
    throw new Error("Incomplete head volume. Reload to try again.");
  }

  // Preserve the half-float bits. X runs fastest, with no padding between rows.
  const texture = new Data3DTexture(
    new Uint16Array(data),
    width,
    height,
    depth,
  );
  texture.format = RedFormat;
  texture.type = HalfFloatType;
  texture.internalFormat = "R16F";
  texture.unpackAlignment = 1;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export async function loadVolume(
  head: Head,
  level: Level,
  onProgress: (fraction: number) => void,
) {
  const response = await request(new URL(level.file, head.meta));
  if (!response.body) throw new Error("Empty head volume.");
  return unpack(response.body, level, onProgress);
}
