vec2 intersectBox(vec3 origin, vec3 dir) {
  // Slab entry is the latest near plane, exit the earliest far plane.
  vec3 safe = mix(dir, vec3(1e-8), lessThan(abs(dir), vec3(1e-8)));
  vec3 a = (boxMin - origin) / safe;
  vec3 b = (boxMax - origin) / safe;
  vec3 lo = min(a, b), hi = max(a, b);
  return vec2(max(max(lo.x, lo.y), max(lo.z, 0.0)), min(min(hi.x, hi.y), hi.z));
}

float sourceDistance(vec3 q) {
  // Grid edges include sub-voxel padding. GL places texel i at (i + 0.5) / N.
  float d = textureLod(volume, (q - gridMin) * inverseExtent, 0.0).r;
#ifdef DISTORTED
  // Outside the positive walls, clamp-to-edge alone would extrude a thin
  // band forever. The distance to the source box is also a lower bound.
  vec3 outside = max(max(sourceMin-q,q-sourceMax),0.0);
  if (any(greaterThan(outside,vec3(0.0)))) d = min(band,max(d,length(outside)));
#endif
  return d;
}

float distanceAt(vec3 p) {
  return sourceDistance(inverseWarp(p));
}

// Return the last sample depth and sub-step correction separately. Applying
// the small correction to the position preserves precision at camera scale.
// Depth is -1 on leaving the box or -2 on exhausting the sample budget.
// The accepted source point is the next sample, including after a retry.
vec2 trace(vec3 origin,vec3 dir,out int samples) {
  vec2 bounds = intersectBox(origin,dir);
  float t = bounds.x;
  samples = 0;
  if (t > bounds.y) return vec2(-1.0,0.0);
  float lastDistance = 0.0, lastStep = 0.0;
#ifdef DISTORTED
  const int budget = 2048;
  vec3 q = inverseWarp(origin+dir*t);
  float rate = 1.0;
#else
  const int budget = 384;
#endif
  for (int i = 0; i < budget && t <= bounds.y; ++i) {
    samples++;
    // Stop within a fraction of a pixel, limited by the voxel pitch.
    float epsilon = min(0.05*voxel, max(0.005*voxel, 0.1*pixelAngle*t));
#ifdef DISTORTED
    float d = sourceDistance(q);
    // Match the original float32 hit tolerance at grazing incidence. Bound
    // it for very long stacks so even a huge L cannot inflate the surface.
    float roundoff = min(0.10*voxel,t*2.0e-7*stretch);
    epsilon = max(epsilon,max(voxel*0.02,roundoff));
#else
    float d = distanceAt(origin+dir*t);
#endif
    if (d < epsilon) {
      // Interpolate a crossing if a step passed through the surface.
      float offset = d < 0.0 ? lastStep * d / (lastDistance-d) : 0.0;
      return vec2(t,offset);
    }
    lastDistance = d;
#ifdef DISTORTED
    lastStep = advance(origin,dir,t,d,q,rate);
#else
    lastStep = d >= band ? band : max(0.95*d, 0.18*voxel);
#endif
    t += lastStep;
  }
  return vec2(t <= bounds.y ? -2.0 : -1.0,0.0);
}
