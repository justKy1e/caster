#ifdef DISTORTED
// Work in world cm. q is F(origin + t*dir), where F is the inverse stack.
// The 5% margin applies to the raw clearance, including saturated samples.
// Keep a unit floor on the estimate so a local contraction cannot launch
// a long jump over the next fold. Only a failed retry chain needs global L.
float advance(vec3 origin, vec3 dir, float t, float d,
              inout vec3 q, inout float rate) {
  float clearance = min(d,band);
  float h = clearance / max(1.0,rate);
  float limit = 0.95*clearance;
  for (int retry = 0; retry < 8; ++retry) {
    vec3 next = inverseWarp(origin + (t+h)*dir);
    float chord = length(next-q);
    if (chord <= limit) {
      rate = chord/h;
      q = next;
      return h;
    }
    // Predict a shorter step using the measured secant, leaving some slack.
    h *= 0.95*limit/chord;
  }
  h = limit / stretch;
  vec3 fallback = inverseWarp(origin + (t+h)*dir);
  rate = length(fallback-q)/h;
  q = fallback;
  return h;
}
#endif
