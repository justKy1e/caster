export const landmarks = [
  ["leftEye", "Left eye centre"],
  ["rightEye", "Right eye centre"],
  ["noseTip", "Nose tip"],
  ["mouthCenter", "Mouth centre"],
  ["chin", "Chin"],
] as const;

export type Point = [number, number, number];

export function landmarkFile(scanName: string, points: Point[]) {
  if (
    points.length !== landmarks.length ||
    !points.every((p) => p.every(Number.isFinite))
  ) {
    throw new Error("Mark all five points on the scan first.");
  }
  const data = Object.fromEntries(
    landmarks.map(([key], i) => [key, points[i]]),
  );
  return {
    name: scanName.replace(/\.[^.]+$/, "") + ".json",
    json: JSON.stringify(data, null, 2) + "\n",
  };
}
