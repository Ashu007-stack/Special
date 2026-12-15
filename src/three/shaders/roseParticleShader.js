export const roseVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uAssemble;      // 0 = Scene 1 seed/nebula, 1 = fully formed 3D rose
  uniform float uBurst;         // 0 = intact, >0 = outward particle dispersion
  uniform float uGlitch;        // 0 = clean, >0 = horizontal slice dispersion effect
  uniform float uPixelRatio;
  uniform float uBaseSize;
  uniform vec2 uPointer;

  attribute vec3 aStartPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  attribute float aOrder;
  attribute vec3 aNormal;
  attribute float aPartType;
  attribute float aIntensity;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vTwinkle;
  varying float vPartType;

  float easeOutCubic(float t) {
    float f = 1.0 - clamp(t, 0.0, 1.0);
    return 1.0 - f * f * f;
  }

  float easeInOutCubic(float t) {
    t = clamp(t, 0.0, 1.0);
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    vPartType = aPartType;

    float span = 0.34;
    float localProgress = clamp((uAssemble * (1.0 + span) - aOrder * 0.85) / span, 0.0, 1.0);
    float eased = easeInOutCubic(localProgress);

    // Scene 1: soft pulsing circular pink star-core centered on screen
    float isSeed = 1.0 - step(0.085, aOrder);
    float seedRad = fract(aSeed * 7.13) * 0.042;
    float seedAng = aSeed * 62.8318 + uTime * 0.6;
    vec3 seedPos = vec3(
      cos(seedAng) * seedRad,
      0.42 + sin(seedAng) * seedRad,
      (fract(aSeed * 19.7) - 0.5) * 0.03
    );

    vec3 originPos = mix(aStartPos, seedPos, isSeed);

    float swirlAngle = (1.0 - eased) * (3.0 + aSeed * 2.1) * (1.0 - isSeed * 0.6);
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    vec3 mixedPos = mix(originPos, position, eased);
    vec3 targetPos = mixedPos;

    if (eased > 0.001 && eased < 0.999) {
      float arcLift = sin(eased * 3.14159) * (0.3 + aSeed * 0.4);
      vec2 rotatedXZ = mat2(cs, -sn, sn, cs) * mixedPos.xz;
      targetPos.xz = mix(mixedPos.xz, rotatedXZ, (1.0 - eased) * 0.65);
      targetPos.y += arcLift * 0.22;
    }

    // Subtle living breath & shimmer
    float formedMask = smoothstep(0.55, 1.0, eased);
    float breath = sin(uTime * 1.15 + position.y * 1.6 + aSeed * 6.2831) * 0.011;
    targetPos += aNormal * breath * formedMask;

    float stemSway = sin(uTime * 0.9 + position.y * 0.8) * 0.022 * aPartType * formedMask;
    targetPos.x += stemSway;

    float ptrDist = length(targetPos.xy - uPointer * 1.5);
    float ptrInfluence = exp(-ptrDist * 1.35) * 0.05 * formedMask;
    targetPos += aNormal * ptrInfluence;

    // Pink particle burst / dispersion + smooth reassembly
    if (uBurst > 0.001) {
      float burstEase = easeOutCubic(uBurst);
      float burstAngle = burstEase * (1.7 + aSeed * 2.3);
      vec3 dir = normalize(aNormal + vec3(
        sin(aSeed * 43.12) * 0.45,
        cos(aSeed * 27.91) * 0.35 + 0.15,
        sin(aSeed * 19.73) * 0.45
      ));
      float burstRadius = burstEase * (1.35 + aSeed * 2.45);
      vec3 dispersed = targetPos + dir * burstRadius;
      float bcs = cos(burstAngle * 0.55);
      float bsn = sin(burstAngle * 0.55);
      dispersed.xz = mat2(bcs, -bsn, bsn, bcs) * dispersed.xz;
      targetPos = mix(targetPos, dispersed, burstEase);
    }

    // Glitch-like horizontal slice dispersion
    float glitchHighlight = 0.0;
    if (uGlitch > 0.001) {
      float sliceY = floor((targetPos.y + 3.0) * 9.0);
      float sliceHash = fract(sin(sliceY * 127.1 + floor(uTime * 14.0) * 311.7) * 43758.5453);
      float activeBand = step(0.62, sliceHash);
      float particleScatter = step(0.45, fract(aSeed * 17.3 + sliceHash));
      float dirSign = sliceHash > 0.8 ? 1.0 : -1.0;

      float shift = activeBand * uGlitch * dirSign * (0.24 + aSeed * 0.88) * (0.35 + particleScatter);
      targetPos.x += shift;
      targetPos.z += activeBand * uGlitch * (aSeed - 0.5) * 0.4;
      glitchHighlight = activeBand * uGlitch;
    }

    vec4 mvPosition = modelViewMatrix * vec4(targetPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.74 + 0.26 * sin(uTime * (2.0 + aSeed * 3.0) + aSeed * 31.4159);
    float burstSizeBoost = 1.0 + uBurst * 0.35;
    float seedPhase = 1.0 - smoothstep(0.0, 0.25, uAssemble);
    float seedBoost = mix(1.0, 2.5 + 0.55 * sin(uTime * 2.4), isSeed * seedPhase);

    float pointSize = aSize * uBaseSize * uPixelRatio * twinkle * burstSizeBoost * seedBoost;
    gl_PointSize = clamp(pointSize * (4.6 / max(1.2, -mvPosition.z)), 1.0, 40.0);

    float nebulaMask = mix(0.06, 1.0, smoothstep(0.02, 0.45, uAssemble));
    float baseVisibility = mix(aIntensity, 0.72, isSeed * seedPhase);
    float finalAlpha = mix(nebulaMask, 1.0, isSeed) * baseVisibility * (0.78 + 0.22 * twinkle);

    vec3 glitchColor = mix(aColor, vec3(1.0, 0.45, 0.82), glitchHighlight * 0.65);
    vColor = mix(glitchColor, vec3(1.0, 0.7, 0.88), uBurst * 0.28 * aSeed);
    vAlpha = finalAlpha;
    vTwinkle = twinkle;
  }
`;

export const roseFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vTwinkle;
  varying float vPartType;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv);
    if (dist > 0.5) discard;

    // Crisp luminous core + soft pink glow halo (controlled intensity prevents white blowout)
    float core = exp(-dist * dist * 38.0);
    float halo = exp(-dist * dist * 9.0) * 0.42;
    float radialMask = smoothstep(0.5, 0.14, dist);

    float intensity = (core + halo) * radialMask;
    // Keep colors saturated rose-pink rather than blowing out to white
    vec3 coreTint = mix(vColor, vec3(1.0, 0.78, 0.90), core * 0.28 * (1.0 - vPartType * 0.65));

    float alpha = intensity * vAlpha;
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(coreTint * (0.9 + 0.2 * vTwinkle), alpha);
  }
`;
