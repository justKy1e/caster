precision highp float;

in vec3 position;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform vec4 tile;
out vec3 ray;

void main() {
  // At unit depth the projection diagonal is the reciprocal half-window.
  vec2 windowSize = 1.0 / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  // Multiply by the inverse view rotation (the transpose for a rigid camera).
  // Reconstruct full-image NDC = tile centre + local NDC * tile fraction.
  vec2 ndc = tile.xy + position.xy * tile.zw;
  ray = vec3(ndc * windowSize, -1.0) * mat3(viewMatrix);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
