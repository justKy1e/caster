import { WebGLRenderTarget } from "three";
import type { createPlaster } from "../render/plaster";

// Work in CSS viewport pixels so the output size is independent of display
// density and of the temporary half-resolution interaction buffer.
export async function savePng(
  canvas: HTMLCanvasElement,
  plaster: ReturnType<typeof createPlaster>,
  name: string,
) {
  const output = document.createElement("canvas");
  const width = (output.width = canvas.clientWidth * 2);
  const height = (output.height = canvas.clientHeight * 2);
  const context = output.getContext("2d", { alpha: false });
  if (!context) throw new Error("Cannot create the PNG canvas.");
  const target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  // Overlap beyond FXAA's longest neighbour search. Crop the border after
  // filtering, then flip WebGL's bottom-up rows into the 2D canvas.
  const size = 1536,
    margin = 24;
  try {
    for (let y = 0; y < height; y += size)
      for (let x = 0; x < width; x += size) {
        const w = Math.min(size, width - x),
          h = Math.min(size, height - y);
        const left = Math.min(x, margin),
          top = Math.min(y, margin);
        const tw = left + w + Math.min(margin, width - x - w);
        const th = top + h + Math.min(margin, height - y - h);
        const pixels = plaster.tile(
          x - left,
          y - top,
          tw,
          th,
          width,
          height,
          target,
        );
        const image = context.createImageData(w, h);
        for (let j = 0; j < h; j++) {
          const start = 4 * ((th - 1 - top - j) * tw + left);
          image.data.set(pixels.subarray(start, start + 4 * w), j * w * 4);
        }
        for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
        context.putImageData(image, x, y);
      }
  } finally {
    target.dispose();
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    output.toBlob(resolve, "image/png"),
  );
  if (!blob)
    throw new Error(
      "PNG is too large for this browser. Try a smaller viewport.",
    );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `caster-${name}-${new Date().toISOString().slice(0, 10)}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
