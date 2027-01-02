precision highp float;
precision highp sampler3D;

in vec3 ray;
out vec4 color;

uniform vec3 cameraPosition;
uniform mat4 viewMatrix;
uniform sampler3D volume;
uniform vec3 boxMin, boxMax, gridMin, inverseExtent;
uniform float voxel, band, pixelAngle;
uniform bool moving;
uniform vec3 sourceMin, sourceMax;
uniform float stretch;

// WARP_LIBRARY

const vec3 background = vec3(0.22745, 0.23529, 0.24706);

vec2 intersectBox(vec3 origin, vec3 dir) {
  // Slab entry is the latest near plane, exit the earliest far plane.
  vec3 safe = mix(dir, vec3(1e-8), lessThan(abs(dir), vec3(1e-8)));
  vec3 a = (boxMin - origin) / safe;
  vec3 b = (boxMax - origin) / safe;
  vec3 lo = min(a, b), hi = max(a, b);
  return vec2(max(max(lo.x, lo.y), max(lo.z, 0.0)), min(min(hi.x, hi.y), hi.z));
}

float distanceAt(vec3 p) {
  // Grid edges include sub-voxel padding. GL places texel i at (i + 0.5) / N.
  vec3 q = inverseWarp(p);
  float d = textureLod(volume, (q - gridMin) * inverseExtent, 0.0).r;
#ifdef DISTORTED
  // Outside the positive walls, clamp-to-edge alone would extrude a thin
  // band forever. The distance to the source box is also a lower bound.
  vec3 outside = max(max(sourceMin-q,q-sourceMax),0.0);
  if (any(greaterThan(outside,vec3(0.0)))) d = min(band,max(d,length(outside)));
#endif
  return d;
}

// A cubic B-spline factorises into two weighted linear samples per axis.
// Use it only for the gradient, keeping the original zero set for the rays.
float smoothDistance(vec3 p) {
  // Warp each world-space normal probe before reconstructing the volume.
  vec3 index = (inverseWarp(p) - gridMin) / voxel - 0.5;
  vec3 f = fract(index), g = 1.0 - f;
  // The four basis weights are (1-f)^3, 4-6f^2+3f^3, 4-6g^2+3g^3, f^3, all / 6.
  vec3 w0 = g*g*g / 6.0;
  vec3 w1 = (4.0 - 6.0*f*f + 3.0*f*f*f) / 6.0;
  vec3 w3 = f*f*f / 6.0;
  vec3 low = w0 + w1, high = 1.0 - low;
  // Pair (-1,0) and (1,2), normalising each pair for hardware interpolation.
  vec3 cell = floor(index) + 0.5;
  vec3 a = (cell - w0 / low) * voxel * inverseExtent;
  vec3 b = (cell + 1.0 + w3 / high) * voxel * inverseExtent;
  return mix(
    mix(mix(textureLod(volume, a, 0.0).r, textureLod(volume, vec3(b.x,a.yz), 0.0).r, high.x),
        mix(textureLod(volume, vec3(a.x,b.y,a.z), 0.0).r, textureLod(volume, vec3(b.xy,a.z), 0.0).r, high.x), high.y),
    mix(mix(textureLod(volume, vec3(a.xy,b.z), 0.0).r, textureLod(volume, vec3(b.x,a.y,b.z), 0.0).r, high.x),
        mix(textureLod(volume, vec3(a.x,b.yz), 0.0).r, textureLod(volume, b, 0.0).r, high.x), high.y),
    high.z);
}

vec3 normalAt(vec3 p, out float slope) {
  // The four tetrahedral directions sum to zero. Their outer products sum
  // to 4I, so the weighted sum gives 4h times the gradient to first order.
  vec3 gradient = vec3(0.0);
  float h = voxel * (moving ? 0.65 : 0.24);
#ifdef DISTORTED
  // Narrow the stencil over compressed features, keeping room for float error.
  h /= min(4.0,sqrt(stretch));
#endif
  const vec3 offsets[4] = vec3[4](vec3(1,1,1),vec3(1,-1,-1),vec3(-1,1,-1),vec3(-1,-1,1));
  for (int i = 0; i < 4; ++i) {
    vec3 q = p + offsets[i] * h;
    gradient += offsets[i] * (moving ? distanceAt(q) : smoothDistance(q));
  }
  // Only shading needs the local conversion from source cm to world cm.
  // Marching always uses the conservative bound for the entire stack.
  slope = 1.0;
#ifdef DISTORTED
  slope = max(length(gradient)/(4.0*h),0.1);
#endif
  return normalize(gradient);
}

// VISIBILITY

// A small variation in diffuse reflectance models the fine grain of plaster.
// Hash the cast's local coordinates so the grain follows the surface.
float grain(vec3 cell) {
  uvec3 q = uvec3(ivec3(floor(cell)));
  uint h = q.x*73856093u ^ q.y*19349663u ^ q.z*83492791u;
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  return float(h ^ (h >> 16u)) / 4294967295.0 - 0.5;
}

vec3 plaster(vec3 p, vec3 n, float footprint, float slope) {
  // A camera-relative studio rig keeps the key above and to the left.
  vec3 key = normalize(vec3(-0.86, 0.79, 0.65)) * mat3(viewMatrix);
  vec3 fill = normalize(vec3(0.65, 0.36, 1.0)) * mat3(viewMatrix);
  vec3 rim = normalize(vec3(0.87, 0.55, -0.82)) * mat3(viewMatrix);
  float ao = occlusion(p, n, slope);
  // Lambert cosine law, with 1/pi folded into the light strengths.
  float k = max(0.0, dot(n,key)), r = max(0.0,dot(n,rim));
  vec3 start = p + n * (0.38 * voxel / slope);
  if (!moving) {
    if (k > 0.0) k *= shadow(start, key, 0.32, slope);
    if (r > 0.0) r *= shadow(start, rim, 0.36, slope);
  }
  // Diffuse skylight and a small warm bounce from below. No specular lobe.
  float sky = 0.5 + 0.5 * (mat3(viewMatrix) * n).y;
  vec3 indirect = mix(vec3(0.040,0.031,0.025), vec3(0.10,0.114,0.132), sky);
  indirect += vec3(0.093,0.096,0.108) * max(0.0,dot(n,fill));
  vec3 direct = vec3(1.46,1.34,1.17) * k + vec3(0.86,0.93,1.0) * r;
  // Attenuate subpixel grain as the footprint grows in centimetres.
  float albedo = 1.0 + 0.07 * grain(inverseWarp(p)*63.0) * min(1.0, 0.024/footprint);
  return (indirect * ao + direct * mix(0.46, 1.0, ao)) * albedo;
}

vec3 displayColor(vec3 linear) {
  // Exponential shoulder y=1-exp(-x), then the piecewise sRGB transfer.
  vec3 v = 1.0 - exp(-linear);
  return mix(12.92*v, 1.055*pow(v, vec3(1.0/2.4))-0.055, greaterThan(v,vec3(0.0031308)));
}

void main() {
  vec3 dir = normalize(ray);
  vec2 bounds = intersectBox(cameraPosition,dir);
  float t = bounds.x;
  float lastDistance = 0.0, lastStep = 0.0;
  // Alpha holds the geometric coverage before antialiasing.
  color = vec4(background,0.0);
  int budget = 384;
#ifdef DISTORTED
  budget = int(ceil(1024.0 * stretch));
#endif
  for (int i = 0; i < budget && t <= bounds.y; ++i) {
    vec3 p = cameraPosition + dir*t;
    float d = distanceAt(p);
    // Stop within a fraction of the pixel footprint, limited by voxel pitch.
    float epsilon = min(0.05*voxel, max(0.005*voxel, 0.1*pixelAngle*t));
#ifdef DISTORTED
    // Stay above float round-off even on highly stretched, grazing rays.
    epsilon = max(epsilon, max(voxel*0.02, t*2.0e-7*stretch));
#endif
    if (d < epsilon) {
      // Linear zero crossing between the samples if the final step crossed a crest.
      if (d < 0.0) p += dir * (lastStep * d / (lastDistance - d));
      float slope;
      vec3 n = normalAt(p, slope);
      color = vec4(displayColor(plaster(p,n,pixelAngle*t,slope)),1.0);
      return;
    }
    lastDistance = d;
#ifdef DISTORTED
    // |D(W^-1(p))|/L is a safe step even at saturation. Never round it up.
    lastStep = (d >= band ? band : 0.95*d) / stretch;
#else
    // Only the original unwarped path uses a sub-voxel floor.
    lastStep = d >= band ? band : max(0.95*d, 0.18*voxel);
#endif
    t += lastStep;
  }
#ifdef DISTORTED
  // Distinguish an exhausted ray from a clean exit in the coverage test.
  if (t <= bounds.y) color.a = 0.5;
#endif
}
