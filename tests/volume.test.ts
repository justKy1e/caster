import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { HalfFloatType, LinearFilter, RedFormat } from "three";
import { describe, expect, test } from "vitest";
import { selection, unpack } from "../src/sdf/volume";
import type { Level } from "../src/sdf/volume";

test("only an explicit 320 request opts into the large download", () => {
  const read = (query: string) => selection(new URLSearchParams(query));
  expect(read("")).toEqual({
    head: "napoleon",
    levels: [128, 256],
    stats: false,
  });
  expect(read("head=womans-head&stats=1&res=320")).toEqual({
    head: "womans-head",
    levels: [128, 320],
    stats: true,
  });
  expect(read("res=128").levels).toEqual([128]);
  expect(read("res=320extra&stats=true")).toMatchObject({
    levels: [128, 256],
    stats: false,
  });
});

describe.each(["napoleon", "womans-head"])("%s volumes", (head) => {
  test.each([128, 256, 320])(
    "decodes %i with the baked row stride and sign",
    async (size) => {
      const dir = "public/heads/" + head + "/";
      const meta = JSON.parse(await readFile(dir + "meta.json", "utf8"));
      const level: Level = meta.levels.find(
        (l: Level) => l.resolution === size,
      );
      const bytes = await readFile(dir + level.file);
      const progress: number[] = [];
      const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 1024));
          controller.enqueue(bytes.subarray(1024));
          controller.close();
        },
      });
      const texture = await unpack(stream, level, (f) => progress.push(f));
      expect(progress).toEqual([1024 / level.bytes, 1]);
      const [width, height, depth] = level.dimensions;
      expect((2 * width) % texture.unpackAlignment).toBe(0);
      expect(texture.image).toMatchObject({ width, height, depth });
      expect(texture.format).toBe(RedFormat);
      expect(texture.type).toBe(HalfFloatType);
      expect(texture.internalFormat).toBe("R16F");
      expect(texture.minFilter).toBe(LinearFilter);
      expect(texture.magFilter).toBe(LinearFilter);
      const sample = (z: number) => {
        const [i, j, k] = [0, 0, z].map((coord, axis) =>
          Math.floor((coord - level.gridBounds[0][axis]) / level.voxelSize),
        );
        return (texture.image.data as Uint16Array)[
          (k * height + j) * width + i
        ];
      };
      expect(sample(-8)).toBe(0xbe00); // IEEE binary16 -1.5 cm inside
      expect(sample(5)).toBe(0x3e00); // +1.5 cm outside
      texture.dispose();
    },
  );
});

test("rejects a gzip payload that does not fill the texture", async () => {
  const bytes = gzipSync(new Uint8Array(4));
  const level: Level = {
    dimensions: [3, 1, 1],
    resolution: 1,
    bytes: bytes.length,
    voxelSize: 1,
    file: "short.sdf",
    gridBounds: [
      [0, 0, 0],
      [3, 1, 1],
    ],
  };
  await expect(
    unpack(new Response(bytes).body!, level, () => {}),
  ).rejects.toThrow("Incomplete");
});
