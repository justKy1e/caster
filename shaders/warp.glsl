// C1 unit ramp h(t) = 3t² - 2t³. The signed width also supports a
// descending envelope, for which GLSL smoothstep would be undefined.
float ramp(float a, float b, float x) {
  float u = clamp((x-a)/(b-a), 0.0, 1.0);
  return u*u*(3.0-2.0*u);
}

// Native GLSL sin/cos precision varies by driver. Reduce to [-pi/2,pi/2],
// then evaluate x - x³/3! + ... - x¹¹/11! (remainder below 6e-8).
const float halfPi = 1.5707963267948966;
float sine(float angle) {
  float x = angle - (4.0*halfPi)*round(angle/(4.0*halfPi));
  x = 2.0*clamp(x,-halfPi,halfPi)-x;
  float u = x*x;
  float p = 1.0/362880.0 - u/39916800.0;
  p = u*p - 1.0/5040.0;
  p = u*p + 1.0/120.0;
  p = u*p - 1.0/6.0;
  return x*(1.0 + u*p);
}

// Three low-frequency plane waves with seed-dependent phase. The length
// of each wave vector before scaling is sqrt(5). Displace edges in cm.
float edgeNoise(vec3 p,vec3 phase,float k,float amplitude) {
  vec3 a=vec3(p.x+2.0*p.z,p.y-2.0*p.x,p.z+2.0*p.y)*k+phase;
  return amplitude*(sine(a.x)+sine(a.y)+sine(a.z))/3.0;
}

// Each mask uses signed clearance into the selected region. The two
// height ramps multiply so a thin band has no crease down its centre.
float heightMask(float y,float bottom,float top,float softness) {
  return ramp(0.0,softness,y-bottom)*ramp(0.0,softness,top-y);
}

vec3 twist(vec3 p, int axis, vec3 pivot, float bottom, float top, float angle) {
  // Rotate the perpendicular plane through -theta * (2h - 1).
  if (angle == 0.0) return p;
  int i = (axis+1)%3, j = (axis+2)%3;
  float a = -angle*(2.0*ramp(bottom,top,p[axis])-1.0);
  vec2 v = vec2(p[i]-pivot[i],p[j]-pivot[j]);
  float c = sine(a + halfPi), s = sine(a);
  vec2 q = mat2(c,s,-s,c) * v;
  p[i] = pivot[i]+q.x;
  p[j] = pivot[j]+q.y;
  return p;
}

vec3 ripple(vec3 p, float amplitude, float frequency, float phase, float bottom, float top) {
  // x' = x - A h(y) sin(2 pi y / wavelength + phase).
  p.x -= amplitude*ramp(bottom,top,p.y)*sine(frequency*p.y+phase);
  return p;
}

float falloff(vec3 d, float radius) {
  // w = max(0,1-r²/R²)² joins zero with zero slope at R.
  float u = max(0.0,1.0-dot(d,d)/(radius*radius));
  return u*u;
}

vec3 drag(vec3 p, vec3 center, vec3 direction, float distanceCm, float radius) {
  // The perpendicular displacement d - n (n . d) is unchanged by dragging.
  vec3 d = p-center;
  vec3 perpendicular = d-direction*dot(direction,d);
  return p-direction*distanceCm*falloff(perpendicular,radius);
}

vec3 bend(vec3 p, int i, int j, float pivot, float radius, float angle, float strength) {
  // Arc sagitta R - sqrt(R²-s²) with a tangent tail of slope tan(angle).
  float t = abs(p[j]-pivot);
  float s = min(t,radius*sin(angle));
  float rise = s*s/(radius+sqrt(radius*radius-s*s));
  p[i] -= strength*(rise+(t-s)*tan(angle));
  return p;
}

vec3 bulge(vec3 p, vec3 center, float amount, float radius) {
  // r' = r(1 - amount * w). Negative amounts pinch.
  vec3 d = p-center;
  return p-d*amount*falloff(d,radius);
}

vec3 sliceOffset(vec3 p, float offset, float height, float halfWidth, float softness) {
  // x' = x - offset (1 - h((|y - height| - halfWidth) / softness)).
  float edge = abs(p.y-height)-halfWidth;
  p.x -= offset*(1.0-ramp(0.0,softness,edge));
  return p;
}
