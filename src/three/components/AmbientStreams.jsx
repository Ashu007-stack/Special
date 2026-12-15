import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ambientFragmentShader,
  ambientVertexShader,
} from '../shaders/ambientStreamShader';

function createRng(seed = 9001) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Surroundings particle system:
 * - Floating ambient pink particles at varied depths
 * - Horizontal particle streams moving L->R and R->L
 * - Subtle green particles rising around the rose stem
 */
export default function AmbientStreams({ stage, quality, reducedMotion }) {
  const materialRef = useRef(null);
  const { gl, size } = useThree();

  const horizontalSpan = quality.isMobile ? 9.5 : 15.5;

  const geometry = useMemo(() => {
    const rng = createRng(424242);
    const ambientCount = quality.ambientParticles;
    const streamCount = quality.streamParticles;
    const stemMoteCount = quality.stemMoteParticles;
    const total = ambientCount + streamCount + stemMoteCount;

    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const seeds = new Float32Array(total);
    const speeds = new Float32Array(total);
    const modes = new Float32Array(total);

    const pinkPalette = [
      new THREE.Color('#ff69b4'),
      new THREE.Color('#ff94cb'),
      new THREE.Color('#ffb8dc'),
      new THREE.Color('#e62e84'),
      new THREE.Color('#fff0f7'),
    ];

    const greenPalette = [
      new THREE.Color('#4ade80'),
      new THREE.Color('#86efac'),
      new THREE.Color('#22c55e'),
    ];

    let idx = 0;

    // 1. Ambient floating pink particles
    for (let i = 0; i < ambientCount; i++) {
      const i3 = idx * 3;
      positions[i3] = (rng() - 0.5) * horizontalSpan * 0.95;
      positions[i3 + 1] = (rng() - 0.5) * 8.2;
      positions[i3 + 2] = (rng() - 0.5) * 7.5 - 0.5;

      const c = pinkPalette[Math.floor(rng() * pinkPalette.length)];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;

      sizes[idx] = 0.55 + Math.pow(rng(), 1.4) * 1.35;
      seeds[idx] = rng();
      speeds[idx] = 0.4 + rng() * 0.85;
      modes[idx] = 0.0;
      idx++;
    }

    // 2. Horizontal particle streams (L->R and R->L)
    for (let i = 0; i < streamCount; i++) {
      const i3 = idx * 3;
      const isLeftToRight = i % 2 === 0;
      positions[i3] = (rng() - 0.5) * horizontalSpan;
      // Concentrate streams gracefully across vertical lanes around & behind the rose
      positions[i3 + 1] = (rng() - 0.5) * 6.4;
      positions[i3 + 2] = (rng() - 0.55) * 6.0;

      const c = pinkPalette[Math.floor(rng() * pinkPalette.length)];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;

      sizes[idx] = 0.48 + Math.pow(rng(), 1.6) * 1.2;
      seeds[idx] = rng();
      speeds[idx] = 0.65 + rng() * 1.35;
      modes[idx] = isLeftToRight ? 1.0 : 2.0;
      idx++;
    }

    // 3. Subtle green particles around the stem
    for (let i = 0; i < stemMoteCount; i++) {
      const i3 = idx * 3;
      const angle = rng() * Math.PI * 2;
      const rad = 0.16 + rng() * 0.65;
      positions[i3] = Math.cos(angle) * rad;
      positions[i3 + 1] = -2.1 + rng() * 2.1;
      positions[i3 + 2] = Math.sin(angle) * rad;

      const c = greenPalette[Math.floor(rng() * greenPalette.length)];
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;

      sizes[idx] = 0.65 + rng() * 0.9;
      seeds[idx] = rng();
      speeds[idx] = 0.55 + rng() * 0.9;
      modes[idx] = 3.0;
      idx++;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aMode', new THREE.BufferAttribute(modes, 1));
    geo.computeBoundingSphere();
    return geo;
  }, [
    horizontalSpan,
    quality.ambientParticles,
    quality.stemMoteParticles,
    quality.streamParticles,
  ]);

  const shaderArgs = useMemo(
    () => ({
      vertexShader: ambientVertexShader,
      fragmentShader: ambientFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uActivity: { value: 0.14 },
        uGlitch: { value: 0 },
        uPixelRatio: { value: 1 },
        uBaseSize: { value: quality.isMobile ? 4.2 : 4.6 },
        uHorizontalSpan: { value: horizontalSpan },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    [horizontalSpan, quality.isMobile]
  );

  useEffect(() => {
    const mat = materialRef.current;
    return () => {
      geometry.dispose();
      mat?.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    mat.uniforms.uBaseSize.value = size.width < 768 ? 4.2 : 4.6;
  }, [gl, size.width]);

  useFrame((_, delta) => {
    const mat = materialRef.current;
    if (!mat) return;
    const dt = Math.min(delta, 0.05);
    const u = mat.uniforms;
    u.uTime.value += dt * (reducedMotion ? 0.25 : 1.0);

    const targetActivity =
      stage === 'opening' ? 0.14 : stage === 'forming' ? 0.68 : 1.0;
    u.uActivity.value = THREE.MathUtils.lerp(
      u.uActivity.value,
      targetActivity,
      0.035
    );
  });

  return (
    <points geometry={geometry}>
      <shaderMaterial ref={materialRef} args={[shaderArgs]} />
    </points>
  );
}
