float occlusion(vec3 p, vec3 n, float slope) {
  // A free plane gives d = t * slope. Keep even that expected distance
  // inside the band so a tap fades to zero continuously at saturation.
  float blocked = 0.0;
  for (int i = 1; i <= 5; ++i) {
    float t = band * pow(float(i) / 5.0, 1.6) / max(1.0,slope);
    float d = distanceAt(p + n*t);
    if (d < band) blocked += clamp(1.0 - d / (t*slope), 0.0, 1.0);
  }
  return exp(-0.65 * blocked);
}

float shadow(vec3 p, vec3 light, float radius, float slope) {
  // Each empty sphere subtends slope d/t on the light cone of slope radius.
  // A saturated distance is only a safe step, never evidence of a blocker.
  float visibility = 1.0;
  float end = intersectBox(p, light).y;
  float t = voxel * 0.75 / slope;
#ifdef DISTORTED
  const int budget = 512;
  vec3 q = inverseWarp(p + light*t);
  float rate = 1.0;
#else
  const int budget = 48;
#endif
  for (int i = 0; i < budget && t < end; ++i) {
#ifdef DISTORTED
    float d = sourceDistance(q);
#else
    float d = distanceAt(p + light*t);
#endif
    if (d <= 0.0) return 0.0;
    if (d < band) {
      float clear = clamp(d / (radius*t), 0.0, 1.0);
      // Ease out before the clamp. A warped voxel can subtend a much
      // smaller part of the penumbra when an occluder is compressed.
      float fade = min(band*0.5,voxel*stretch);
      visibility = min(visibility, mix(clear, 1.0, smoothstep(band-fade,band,d)));
    }
#ifdef DISTORTED
    // Use raw clearance for the penumbra and the chord test for travel.
    if (visibility < 0.001) return 0.0;
    t += advance(p,light,t,d,q,rate);
#else
    t += max(d, voxel * 0.28);
#endif
  }
  return smoothstep(0.0, 1.0, visibility);
}
