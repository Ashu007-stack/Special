export const ambientVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uActivity;     // 0.15 in Scene 1, ramps to 1.0 in Scene 3
  uniform float uGlitch;
  uniform float uPixelRatio;
  uniform float uBaseSize;
  uniform float uHorizontalSpan;

  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  attribute float aSpeed;
  attribute float aMode;       // 0 = ambient float, 1 = L->R stream, 2 = R->L stream, 3 = stem green motes

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float edgeFade = 1.0;

    if (aMode < 0.5) {
      // Mode 0: Slow romantic floating pink dust around the rose
      pos.x += sin(uTime * 0.28 * aSpeed + aSeed * 25.13) * 0.45;
      pos.y += cos(uTime * 0.34 * aSpeed + aSeed * 19.72) * 0.38;
      pos.z += sin(uTime * 0.22 * aSpeed + aSeed * 11.45) * 0.35;
      edgeFade = 0.45 + 0.55 * sin(uTime * (0.7 + aSeed) + aSeed * 6.2831);
    } else if (aMode < 2.5) {
      // Mode 1 (L->R) & Mode 2 (R->L): Horizontal cinematic particle streams
      float dir = aMode < 1.5 ? 1.0 : -1.0;
      float span = uHorizontalSpan;
      float halfSpan = span * 0.5;

      // Depth-based parallax speed
      float depthFactor = clamp(1.0 - (pos.z + 4.0) * 0.08, 0.55, 1.45);
      float travel = (pos.x + dir * uTime * aSpeed * 0.95 * depthFactor + halfSpan);
      float wrappedX = mod(travel, span) - halfSpan;

      pos.x = wrappedX;
      pos.y += sin(wrappedX * 0.65 + uTime * 0.9 + aSeed * 12.0) * 0.16;
      pos.z += cos(wrappedX * 0.4 + aSeed * 8.0) * 0.12;

      // Smooth fade in & out at horizontal bounds
      float normX = abs(wrappedX) / halfSpan;
      edgeFade = smoothstep(1.0, 0.72, normX);

      // Subtle glitch stretch on horizontal streams
      if (uGlitch > 0.01) {
        pos.x += dir * uGlitch * (0.35 + aSeed * 0.8);
      }
    } else {
      // Mode 3: Subtle green particles gently rising around the stem
      float cycle = mod(uTime * aSpeed * 0.28 + aSeed, 1.0);
      pos.y = mix(-2.2, 0.15, cycle);
      pos.x += sin(cycle * 6.2831 + aSeed * 15.0) * 0.18;
      pos.z += cos(cycle * 6.2831 + aSeed * 9.0) * 0.18;
      edgeFade = sin(cycle * 3.14159);
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.68 + 0.32 * sin(uTime * (1.8 + aSeed * 2.5) + aSeed * 40.0);
    float streamIntensity = aMode > 0.5 && aMode < 2.5 ? uActivity : mix(0.28, 1.0, uActivity);

    float pointSize = aSize * uBaseSize * uPixelRatio * twinkle;
    gl_PointSize = clamp(pointSize * (5.2 / max(1.4, -mvPosition.z)), 1.0, 34.0);

    vColor = aColor;
    vAlpha = edgeFade * streamIntensity * (0.45 + 0.45 * twinkle);
  }
`;

export const ambientFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    float core = exp(-dist * dist * 30.0);
    float halo = exp(-dist * dist * 7.5) * 0.5;
    float alpha = (core + halo) * smoothstep(0.5, 0.1, dist) * vAlpha;
    if (alpha < 0.005) discard;

    vec3 tint = mix(vColor, vec3(1.0, 0.95, 0.98), core * 0.4);
    gl_FragColor = vec4(tint, alpha);
  }
`;
