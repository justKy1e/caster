import { readFile } from "node:fs/promises";
import type { Browser } from "playwright";
import { expect } from "vitest";
import type { Metadata, Level } from "../src/sdf/volume";
import {
  activeWarps,
  readScene,
  type Point,
  type Warp,
} from "../src/state/scene";
import { planWarps } from "../src/warp/maps";
import { warpShader, warpData } from "../src/warp/shader";
import chord from "../shaders/chord.glsl?raw";
import trace from "../shaders/trace.glsl?raw";
import { renderProbes } from "./probes";

// The part A primary marcher. Keep its step, termination and interpolation
// independent of the chord implementation, using the same texture and rays.
const reference = `
float oldTrace(vec3 origin,vec3 dir,out int count){
  vec2 bounds = intersectBox(origin,dir);
  float t = bounds.x;
  float lastDistance = 0.0, lastStep = 0.0;
  count=0;
  int budget=int(ceil(1024.0*stretch));
  for(int i=0;i<budget && t<=bounds.y;++i) {
    count++;
    float d=distanceAt(origin+dir*t);
    float epsilon=min(0.05*voxel,max(0.005*voxel,0.1*pixelAngle*t));
    epsilon=max(epsilon,max(voxel*0.02,t*2.0e-7*stretch));
    if(d<epsilon) {
      if(d<0.0) t+=lastStep*d/(lastDistance-d);
      return t;
    }
    lastDistance=d;
    lastStep=(d>=band ? band : 0.95*d)/stretch;
    t+=lastStep;
  }
  return t<=bounds.y ? -2.0:-1.0;
}`;

function comparison(meta: Metadata, level: Level, stack: Warp[]) {
  const { bounds, stretch } = planWarps(meta.bounds, stack);
  const vec = (p: number[]) =>
    "vec3(" + p.map((x) => x.toExponential(10)).join(",") + ")";
  return `
    precision highp sampler3D;
    uniform sampler3D volume;
    const float band=${meta.band}, voxel=${level.voxelSize}, stretch=${stretch.toExponential(10)};
    const float pixelAngle=0.00049;
    const vec3 boxMin=${vec(bounds[0])}, boxMax=${vec(bounds[1])};
    const vec3 sourceMin=${vec(meta.bounds[0])}, sourceMax=${vec(meta.bounds[1])};
    const vec3 gridMin=${vec(level.gridBounds[0])};
    const vec3 inverseExtent=1.0/(${vec(level.gridBounds[1])}-gridMin);
    ${warpShader(stack)}
    ${chord}
    ${trace}
    ${reference}
    vec4 probeValue(vec3 p) {
      // p.xy is a point on the image plane, p.z the azimuth in radians.
      vec3 eye=vec3(sin(p.z),0.0,cos(p.z));
      vec3 right=vec3(eye.z,0.0,-eye.x);
      vec3 origin=vec3(0,-1.5,-8.5)+eye*105.0;
      vec3 dir=normalize(right*p.x+vec3(0,p.y,0)-eye*105.0);
      int slow,fast;
      float previous=oldTrace(origin,dir,slow);
      vec2 hit=trace(origin,dir,fast);
      float current=hit.x+hit.y;
      return vec4(previous,current,float(slow),float(fast));
    }`;
}

function compare(points: Point[], pixels: number[]) {
  let hits = 0,
    misses = 0,
    extra = 0,
    worst = 0,
    slow = 0,
    fast = 0,
    maxSlow = 0,
    maxFast = 0;
  let worstPoint: Point | undefined;
  for (let i = 0; i < points.length; i++) {
    const [old, depth, a, b] = pixels.slice(i * 4, i * 4 + 4);
    if (![old, depth, a, b].every(Number.isFinite))
      throw new Error("Non-finite result at " + points[i]);
    if (old === -2 || depth === -2)
      throw new Error("Ray budget exhausted at " + points[i]);
    slow += a;
    fast += b;
    maxSlow = Math.max(maxSlow, a);
    maxFast = Math.max(maxFast, b);
    if (old >= 0) {
      hits++;
      if (depth < 0) misses++;
      if (Math.abs(old - depth) > worst) {
        worst = Math.abs(old - depth);
        worstPoint = points[i];
      }
    } else if (depth >= 0) extra++;
  }
  console.log({
    rays: points.length,
    hits,
    misses,
    extra,
    worst,
    worstPoint,
    oldMean: slow / points.length,
    mean: fast / points.length,
    maxSlow,
    maxFast,
  });
  expect(hits).toBeGreaterThan(100);
  expect(misses).toBe(0);
  expect(extra).toBe(0);
  expect(worst).toBeLessThanOrEqual(0.02);
  expect(fast).toBeLessThan(slow);
}

export async function compareMarchers(browser: Browser) {
  const points: Point[] = [];
  for (const azimuth of [0, 42])
    for (let y = -16; y < 16; y++)
      for (let x = -18; x < 18; x++)
        points.push([x + 0.5, y + 0.5, (azimuth * Math.PI) / 180]);

  for (const head of ["napoleon", "womans-head"]) {
    const dir = "public/heads/" + head + "/";
    const meta: Metadata = JSON.parse(
      await readFile(dir + "meta.json", "utf8"),
    );
    const level = meta.levels.find((l) => l.resolution === 256)!;
    const data = await readFile(dir + level.file, "base64");
    const page = await browser.newPage();
    const keys =
      head === "napoleon"
        ? ["twist-ripple-drag", "ripple", "nose-drag"]
        : ["twist-ripple-drag", "half-slice", "bend-pinch-slice", "band-twist"];
    const results = await page.evaluate(renderProbes, {
      volume: { data, dimensions: level.dimensions },
      points,
      blocks: keys.map((key) =>
        Array.from(warpData(activeWarps(readScene("#" + key, head)))),
      ),
      shaders: keys.map((key) =>
        comparison(meta, level, activeWarps(readScene("#" + key, head))),
      ),
    });
    await page.close();
    results.forEach((pixels, i) => {
      console.log(head, keys[i]);
      compare(points, pixels);
    });
  }
}
