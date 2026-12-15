import * as THREE from 'three';

function createRng(seed = 1337) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Evaluates the graceful 3D S-curve centerline of the rose stem.
 * s in [0, 1] goes from top (y = -0.14) down to bottom (y = -2.10).
 */
export function getStemPoint(s, target = new THREE.Vector3()) {
  const y = -0.14 - s * 1.96;
  const x = Math.sin(s * 2.45) * 0.1 - s * 0.03;
  const z = (Math.cos(s * 1.95) - 1.0) * 0.065;
  return target.set(x, y, z);
}

/**
 * Evaluates a point on a single 3D curved rose petal.
 * Tuned for classic tall, deeply cupped romantic garden-rose proportions.
 */
function samplePetalPoint(petalIdx, totalPetals, u, v, randJitter, outPos) {
  const t = petalIdx / Math.max(1, totalPetals - 1);
  const goldenAngle = 2.399963229728653;
  const baseTheta = petalIdx * goldenAngle + Math.sin(petalIdx * 3.17) * 0.08;

  // Classic tall cupped rose silhouette with a gently domed spiral inner crown
  const r0 = 0.025 + 0.16 * Math.pow(t, 1.3);
  const y0 = 0.24 - 0.32 * Math.pow(t, 1.05);
  const length = 0.86 + 0.36 * smoothstep(0.0, 1.0, t);
  const halfAngle = 0.48 + 0.52 * Math.pow(t, 0.78);
  // Steep inner bud (~5 deg) opening gracefully to ~42 deg outer cupped petals
  const tiltAngle = 0.08 + 0.65 * Math.pow(t, 1.25);

  // Obovate / rounded rose petal width envelope
  const widthEnv =
    Math.sin(Math.pow(v, 0.7) * Math.PI * 0.88) *
    (0.28 + 0.72 * smoothstep(0.0, 0.25, v));

  const tipMask = smoothstep(0.65, 1.0, v);
  const tipCleft = 1.0 - 0.045 * Math.exp(-u * u * 16.0) * tipMask;

  const localTheta =
    baseTheta + u * halfAngle * widthEnv + randJitter * 0.01;

  // Transverse petal cupping (belly swells outward, side edges wrap inward)
  const belly =
    0.11 *
    (1.0 - u * u * 0.9) *
    Math.sin(v * Math.PI * 0.9) *
    (0.5 + 0.5 * t);

  // Inner bud curls inward at top; mid/outer petals arch and recurve at the upper lip
  const innerInwardCurl =
    (1.0 - smoothstep(0.0, 0.34, t)) * Math.pow(v, 2.1) * 0.14;
  const lipFactor = Math.pow(Math.max(0.0, (v - 0.68) / 0.32), 2.0);
  const outerLipCurl =
    smoothstep(0.22, 1.0, t) *
    lipFactor *
    (0.09 + 0.18 * t) *
    (0.55 + 0.45 * Math.cos(u * 1.4));

  const ruffle =
    0.022 *
    Math.sin(u * Math.PI * 2.4 + petalIdx * 1.9) *
    v *
    v *
    smoothstep(0.28, 1.0, t);

  const radial =
    r0 +
    length * Math.sin(tiltAngle) * Math.pow(v, 0.85) +
    belly -
    innerInwardCurl +
    outerLipCurl +
    ruffle;

  const verticalDropFromLip =
    smoothstep(0.24, 1.0, t) * lipFactor * (0.05 + 0.12 * t);

  const y =
    y0 +
    length * Math.cos(tiltAngle * 0.82) * Math.pow(v, 0.82) * tipCleft -
    verticalDropFromLip +
    0.035 * (1.0 - u * u) * Math.sin(v * Math.PI);

  const x = radial * Math.cos(localTheta);
  const z = radial * Math.sin(localTheta);

  outPos.set(x, y, z);
  return { t, radial, localTheta };
}

/**
 * Generates BufferGeometry typed arrays for the 3D particle rose
 * (layered petals + swirled heart + green sepals + curved stem + thorns + serrated leaves).
 */
export function generateRoseParticleData({
  petalCount = 24000,
  stemCount = 5200,
} = {}) {
  const rng = createRng(20260214);
  const totalCount = petalCount + stemCount;

  const positions = new Float32Array(totalCount * 3);
  const startPositions = new Float32Array(totalCount * 3);
  const colors = new Float32Array(totalCount * 3);
  const sizes = new Float32Array(totalCount);
  const seeds = new Float32Array(totalCount);
  const orders = new Float32Array(totalCount);
  const normals = new Float32Array(totalCount * 3);
  const partTypes = new Float32Array(totalCount); // 0 = petal, 1 = green stem/leaves
  const intensities = new Float32Array(totalCount); // per-particle alpha weight (prevents white blowout)

  // Deep velvety romantic pink palette
  const colDeepWine = new THREE.Color('#690633');
  const colRoseMagenta = new THREE.Color('#c91866');
  const colHotPink = new THREE.Color('#ff4fa3');
  const colSignaturePink = new THREE.Color('#ff69b4');
  const colSoftBlush = new THREE.Color('#ffadd6');

  const colStemDark = new THREE.Color('#134e2c');
  const colStemMid = new THREE.Color('#278c4b');
  const colStemBright = new THREE.Color('#5cd479');
  const colLeafTip = new THREE.Color('#8ef0a4');

  const tmpPos = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const tmpNormal = new THREE.Vector3();
  const stemCenter = new THREE.Vector3();
  const stemNext = new THREE.Vector3();
  const stemTangent = new THREE.Vector3();
  const stemBitangent = new THREE.Vector3();
  const stemNormalVec = new THREE.Vector3();

  // Vertical shift so bloom sits gracefully above center and stem clears bottom message
  const Y_OFFSET = 0.78;

  const writeParticle = (
    idx,
    pos,
    color,
    size,
    order,
    normalVec,
    partType,
    intensity = 0.5
  ) => {
    const i3 = idx * 3;
    positions[i3] = pos.x;
    positions[i3 + 1] = pos.y + Y_OFFSET;
    positions[i3 + 2] = pos.z;

    colors[i3] = color.r;
    colors[i3 + 1] = color.g;
    colors[i3 + 2] = color.b;

    sizes[idx] = size;
    seeds[idx] = rng();
    orders[idx] = clamp(order, 0, 1);
    partTypes[idx] = partType;
    intensities[idx] = intensity;

    tmpNormal.copy(normalVec);
    if (tmpNormal.lengthSq() < 1e-5) {
      tmpNormal.set(rng() - 0.5, rng() - 0.5, rng() - 0.5);
    }
    tmpNormal.normalize();
    normals[i3] = tmpNormal.x;
    normals[i3 + 1] = tmpNormal.y;
    normals[i3 + 2] = tmpNormal.z;

    // Dispersed nebula initial state
    const angle = rng() * Math.PI * 2;
    const elev = (rng() - 0.5) * Math.PI * 0.85;
    const dist = 3.0 + Math.pow(rng(), 0.65) * 6.5;
    startPositions[i3] = Math.cos(angle) * Math.cos(elev) * dist * 1.3;
    startPositions[i3 + 1] = Math.sin(elev) * dist * 0.85 + 0.25;
    startPositions[i3 + 2] = Math.sin(angle) * Math.cos(elev) * dist - 0.8;
  };

  let cursor = 0;

  // =========================================================================
  // 1. LAYERED ROSE PETALS + SWIRLED HEART BUD
  // =========================================================================
  const totalPetals = 42;
  const budCoreCount = Math.floor(petalCount * 0.04);
  const mainPetalParticles = petalCount - budCoreCount;

  // 1A. Tight swirled central bud core
  for (let i = 0; i < budCoreCount; i++) {
    const s = i / budCoreCount;
    const theta = s * Math.PI * 14.0 + rng() * 0.3;
    const h = 0.36 + Math.pow(s, 0.72) * 0.64;
    const r = 0.016 + Math.pow(s, 0.9) * 0.12 + (rng() - 0.5) * 0.012;

    tmpPos.set(Math.cos(theta) * r, h, Math.sin(theta) * r);
    tmpColor.copy(colDeepWine).lerp(colHotPink, 0.25 + s * 0.65);
    tmpNormal.set(tmpPos.x, 0.35, tmpPos.z);

    writeParticle(
      cursor++,
      tmpPos,
      tmpColor,
      0.75 + rng() * 0.5,
      0.04 + s * 0.12,
      tmpNormal,
      0.0,
      0.34
    );
  }

  // 1B. 42 overlapping curved 3D petals
  const weights = [];
  let weightSum = 0;
  for (let p = 0; p < totalPetals; p++) {
    const t = p / (totalPetals - 1);
    const w = 0.6 + 1.15 * t;
    weights.push(w);
    weightSum += w;
  }

  for (let p = 0; p < totalPetals; p++) {
    const isLast = p === totalPetals - 1;
    const countForPetal = isLast
      ? petalCount - cursor
      : Math.max(60, Math.round((weights[p] / weightSum) * mainPetalParticles));

    const petalT = p / (totalPetals - 1);

    for (let j = 0; j < countForPetal && cursor < petalCount; j++) {
      const mode = rng();
      let u;
      let v;
      let isRim = false;
      let isVein = false;

      if (mode < 0.44) {
        // Luminous petal rim & side margins (clearly separates overlapping petals!)
        isRim = true;
        if (rng() < 0.74) {
          u = (rng() * 2 - 1) * 0.98;
          v = 0.89 + Math.pow(rng(), 0.55) * 0.11;
        } else {
          const side = rng() < 0.5 ? -1 : 1;
          u = side * (0.85 + rng() * 0.15);
          v = 0.2 + rng() * 0.8;
        }
      } else if (mode < 0.62) {
        isVein = true;
        const veinIdx = Math.floor(rng() * 5) - 2;
        u = veinIdx * 0.32 + (rng() - 0.5) * 0.06;
        v = 0.12 + Math.pow(rng(), 0.75) * 0.86;
      } else {
        u = (rng() * 2 - 1) * 0.93;
        v = 0.06 + Math.pow(rng(), 0.68) * 0.88;
      }

      samplePetalPoint(p, totalPetals, u, v, rng() - 0.5, tmpPos);

      // Rich shadow gradient from petal base (deep wine) -> mid (#ff4fa3/#ff69b4) -> rim (#ffadd6)
      const verticalShade = smoothstep(0.05, 0.82, v);
      const outerShade = 0.35 + 0.65 * petalT;
      tmpColor
        .copy(colDeepWine)
        .lerp(colRoseMagenta, smoothstep(0.0, 0.48, v))
        .lerp(colHotPink, verticalShade * outerShade);

      let particleIntensity = 0.24 + 0.18 * verticalShade;
      if (isRim) {
        const rimGlow = smoothstep(0.86, 1.0, v) * 0.6 + Math.abs(u) * 0.25;
        tmpColor
          .lerp(colSignaturePink, 0.45)
          .lerp(colSoftBlush, clamp(rimGlow, 0, 0.85));
        particleIntensity = 0.52 + 0.28 * rimGlow;
      } else if (isVein) {
        tmpColor.lerp(colSignaturePink, 0.25 * v);
        particleIntensity = 0.3 + 0.15 * v;
      }

      const size = isRim
        ? 0.82 + rng() * 0.68
        : isVein
          ? 0.68 + rng() * 0.48
          : 0.6 + rng() * 0.5;

      const order = 0.08 + petalT * 0.56 + v * 0.12 + (rng() - 0.5) * 0.04;
      tmpNormal.set(tmpPos.x, (tmpPos.y - 0.1) * 0.55 + 0.22, tmpPos.z);

      writeParticle(
        cursor++,
        tmpPos,
        tmpColor,
        size,
        order,
        tmpNormal,
        0.0,
        particleIntensity
      );
    }
  }

  // =========================================================================
  // 2. GREEN RECEPTACLE, 5 SEPALS, CURVED STEM, THORNS & COMPOUND LEAVES
  // =========================================================================
  const sepalCount = Math.floor(stemCount * 0.17);
  const receptacleCount = Math.floor(stemCount * 0.07);
  const mainStemBodyCount = Math.floor(stemCount * 0.34);
  const thornCount = Math.floor(stemCount * 0.05);
  const leafCount =
    stemCount - sepalCount - receptacleCount - mainStemBodyCount - thornCount;

  // 2A. Green Receptacle
  for (let i = 0; i < receptacleCount; i++) {
    const v = rng();
    const theta = rng() * Math.PI * 2;
    const radius = 0.055 + Math.sin(v * Math.PI * 0.85) * 0.125;
    const y = -0.18 + v * 0.18;

    tmpPos.set(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
    tmpColor.copy(colStemDark).lerp(colStemMid, 0.35 + v * 0.45);
    tmpNormal.set(tmpPos.x, -0.2, tmpPos.z);

    writeParticle(
      cursor++,
      tmpPos,
      tmpColor,
      0.78 + rng() * 0.45,
      0.56 + (1 - v) * 0.12,
      tmpNormal,
      1.0,
      0.55
    );
  }

  // 2B. 5 Pointed Green Sepals arching beneath petals
  for (let i = 0; i < sepalCount; i++) {
    const sepalIdx = i % 5;
    const baseAngle = sepalIdx * ((Math.PI * 2) / 5) + 0.25;
    const v = Math.pow(rng(), 0.72);
    const u = (rng() * 2 - 1) * (1.0 - Math.pow(v, 1.35)) * 0.88;

    const isEdge = Math.abs(u) > 0.55 * (1 - v) || v > 0.82;
    const radial = 0.11 + v * 0.44;
    const droop = -0.04 - Math.pow(v, 1.65) * 0.22 + Math.sin(v * Math.PI) * 0.05;
    const angle = baseAngle + u * 0.32;

    tmpPos.set(Math.cos(angle) * radial, -0.04 + droop, Math.sin(angle) * radial);
    tmpColor
      .copy(colStemDark)
      .lerp(colStemMid, 0.4 + v * 0.4)
      .lerp(colStemBright, isEdge ? 0.55 : 0.15);
    tmpNormal.set(tmpPos.x, -0.35, tmpPos.z);

    writeParticle(
      cursor++,
      tmpPos,
      tmpColor,
      isEdge ? 0.85 + rng() * 0.5 : 0.72 + rng() * 0.4,
      0.58 + v * 0.14,
      tmpNormal,
      1.0,
      isEdge ? 0.72 : 0.52
    );
  }

  // 2C. Curved Stem
  for (let i = 0; i < mainStemBodyCount; i++) {
    const s = Math.pow(rng(), 0.92);
    getStemPoint(s, stemCenter);
    getStemPoint(Math.min(1, s + 0.01), stemNext);

    stemTangent.subVectors(stemNext, stemCenter).normalize();
    stemNormalVec.set(1, 0, 0).cross(stemTangent).normalize();
    stemBitangent.crossVectors(stemTangent, stemNormalVec).normalize();

    const theta = rng() * Math.PI * 2;
    const radius = (0.058 - 0.018 * s) * (0.82 + rng() * 0.24);

    tmpPos
      .copy(stemCenter)
      .addScaledVector(stemNormalVec, Math.cos(theta) * radius)
      .addScaledVector(stemBitangent, Math.sin(theta) * radius);

    const frontLight = clamp(0.5 + 0.5 * Math.sin(theta), 0, 1);
    tmpColor
      .copy(colStemDark)
      .lerp(colStemMid, 0.35 + frontLight * 0.45)
      .lerp(colStemBright, frontLight * 0.25);

    tmpNormal.subVectors(tmpPos, stemCenter);

    writeParticle(
      cursor++,
      tmpPos,
      tmpColor,
      0.74 + rng() * 0.45,
      0.62 + s * 0.28,
      tmpNormal,
      1.0,
      0.58
    );
  }

  // 2D. 5 Curved Rose Thorns
  const thornPositions = [0.18, 0.36, 0.52, 0.7, 0.86];
  for (let i = 0; i < thornCount; i++) {
    const tIdx = i % thornPositions.length;
    const s = thornPositions[tIdx];
    getStemPoint(s, stemCenter);

    const thornAngle = tIdx * 2.15 + 0.4;
    const v = Math.pow(rng(), 0.75);
    const localRad = 0.048 + v * 0.12;
    const widthSpread = (1 - v) * 0.028 * (rng() * 2 - 1);

    tmpPos.set(
      stemCenter.x +
        Math.cos(thornAngle) * localRad -
        Math.sin(thornAngle) * widthSpread,
      stemCenter.y + (1 - v) * 0.018 - v * v * 0.04,
      stemCenter.z +
        Math.sin(thornAngle) * localRad +
        Math.cos(thornAngle) * widthSpread
    );

    tmpColor.copy(colStemMid).lerp(colStemBright, 0.35 + v * 0.45);
    if (v > 0.7) tmpColor.lerp(colRoseMagenta, 0.42);
    tmpNormal.set(Math.cos(thornAngle), 0.1, Math.sin(thornAngle));

    writeParticle(
      cursor++,
      tmpPos,
      tmpColor,
      0.66 + rng() * 0.45,
      0.7 + s * 0.2,
      tmpNormal,
      1.0,
      0.62
    );
  }

  // 2E. 3 Compound Serrated Rose Leaves
  const leafConfigs = [
    { s: 0.28, yaw: 0.38, scale: 0.78, pitch: -0.22 },
    { s: 0.52, yaw: Math.PI - 0.32, scale: 0.96, pitch: -0.26 },
    { s: 0.75, yaw: -0.58, scale: 0.88, pitch: -0.3 },
  ];

  const writeLeaflet = (origin, dirAngle, pitch, len, wid, count, baseOrder) => {
    const dirX = Math.cos(dirAngle);
    const dirZ = Math.sin(dirAngle);
    const sideX = -dirZ;
    const sideZ = dirX;

    for (let i = 0; i < count && cursor < totalCount; i++) {
      const mode = rng();
      const v = Math.pow(rng(), 0.78);
      const env = Math.sin(Math.pow(v, 0.68) * Math.PI) * (1.0 - 0.12 * v);

      let u;
      let isMargin = false;
      let isVein = false;

      if (mode < 0.38) {
        isMargin = true;
        const side = rng() < 0.5 ? -1 : 1;
        const serration = 1.0 + 0.12 * Math.sin(v * Math.PI * 16.0);
        u = side * env * serration;
      } else if (mode < 0.58) {
        isVein = true;
        if (rng() < 0.45) {
          u = (rng() - 0.5) * 0.04;
        } else {
          const side = rng() < 0.5 ? -1 : 1;
          const veinBand = Math.floor(rng() * 5 + 1) / 6;
          const alongVein = rng();
          const localV = clamp(veinBand + alongVein * 0.16, 0.05, 0.95);
          const localEnv = Math.sin(Math.pow(localV, 0.68) * Math.PI);
          u = side * alongVein * localEnv * 0.92;

          const forward = localV * len;
          const lateral = u * wid;
          const fold = Math.abs(u) * 0.05;
          const arch = -Math.pow(localV, 1.8) * 0.12 + localV * pitch * len;

          tmpPos.set(
            origin.x + dirX * forward + sideX * lateral,
            origin.y + arch + fold,
            origin.z + dirZ * forward + sideZ * lateral
          );
          tmpColor.copy(colStemMid).lerp(colStemBright, 0.45 + localV * 0.35);
          tmpNormal.set(dirX * 0.5, 0.7, dirZ * 0.5);
          writeParticle(
            cursor++,
            tmpPos,
            tmpColor,
            0.78 + rng() * 0.45,
            baseOrder + localV * 0.1,
            tmpNormal,
            1.0,
            0.6
          );
          continue;
        }
      } else {
        u = (rng() * 2 - 1) * env * 0.96;
      }

      const forward = v * len;
      const lateral = u * wid;
      const dihedralFold = Math.abs(u) * 0.052;
      const arch = -Math.pow(v, 1.85) * 0.13 + v * pitch * len;

      tmpPos.set(
        origin.x + dirX * forward + sideX * lateral,
        origin.y + arch + dihedralFold,
        origin.z + dirZ * forward + sideZ * lateral
      );

      tmpColor
        .copy(colStemDark)
        .lerp(colStemMid, 0.35 + v * 0.45)
        .lerp(colStemBright, isMargin ? 0.58 : isVein ? 0.45 : 0.15);
      if (isMargin && v > 0.65) tmpColor.lerp(colLeafTip, 0.35);

      tmpNormal.set(dirX * 0.55, 0.65, dirZ * 0.55);

      writeParticle(
        cursor++,
        tmpPos,
        tmpColor,
        isMargin ? 0.84 + rng() * 0.48 : 0.72 + rng() * 0.4,
        baseOrder + v * 0.1,
        tmpNormal,
        1.0,
        isMargin ? 0.68 : 0.48
      );
    }
  };

  const perLeafBudget = Math.floor(leafCount / leafConfigs.length);
  leafConfigs.forEach((cfg, idx) => {
    const budget =
      idx === leafConfigs.length - 1 ? totalCount - cursor : perLeafBudget;
    getStemPoint(cfg.s, stemCenter);

    const petioleCount = Math.floor(budget * 0.12);
    const termCount = Math.floor(budget * 0.42);
    const latCount = Math.floor((budget - petioleCount - termCount) / 2);
    const lat2Count = budget - petioleCount - termCount - latCount;

    const dirX = Math.cos(cfg.yaw);
    const dirZ = Math.sin(cfg.yaw);
    const petioleLen = 0.24 * cfg.scale;
    const baseOrder = 0.68 + cfg.s * 0.16;

    for (let p = 0; p < petioleCount && cursor < totalCount; p++) {
      const pv = rng();
      tmpPos.set(
        stemCenter.x + dirX * pv * petioleLen,
        stemCenter.y + pv * cfg.pitch * petioleLen * 0.6 + (rng() - 0.5) * 0.014,
        stemCenter.z + dirZ * pv * petioleLen
      );
      tmpColor.copy(colStemDark).lerp(colStemMid, 0.55);
      tmpNormal.set(dirX, 0.4, dirZ);
      writeParticle(
        cursor++,
        tmpPos,
        tmpColor,
        0.72 + rng() * 0.4,
        baseOrder,
        tmpNormal,
        1.0,
        0.55
      );
    }

    const termOrigin = new THREE.Vector3(
      stemCenter.x + dirX * petioleLen,
      stemCenter.y + cfg.pitch * petioleLen * 0.6,
      stemCenter.z + dirZ * petioleLen
    );
    writeLeaflet(
      termOrigin,
      cfg.yaw,
      cfg.pitch,
      0.52 * cfg.scale,
      0.24 * cfg.scale,
      termCount,
      baseOrder + 0.04
    );

    const latOrigin = new THREE.Vector3(
      stemCenter.x + dirX * petioleLen * 0.55,
      stemCenter.y + cfg.pitch * petioleLen * 0.33,
      stemCenter.z + dirZ * petioleLen * 0.55
    );
    writeLeaflet(
      latOrigin,
      cfg.yaw + 0.92,
      cfg.pitch * 0.9,
      0.38 * cfg.scale,
      0.18 * cfg.scale,
      latCount,
      baseOrder + 0.02
    );
    writeLeaflet(
      latOrigin,
      cfg.yaw - 0.92,
      cfg.pitch * 0.9,
      0.38 * cfg.scale,
      0.18 * cfg.scale,
      lat2Count,
      baseOrder + 0.02
    );
  });

  return {
    count: cursor,
    positions,
    startPositions,
    colors,
    sizes,
    seeds,
    orders,
    normals,
    partTypes,
    intensities,
  };
}
