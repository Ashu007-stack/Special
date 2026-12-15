import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { generateRoseParticleData } from '../roseGeometry';
import {
  roseFragmentShader,
  roseVertexShader,
} from '../shaders/roseParticleShader';

/**
 * Core procedural 3D Particle Rose + Stem + Leaves.
 * Uses a single BufferGeometry & ShaderMaterial with zero React state updates inside useFrame.
 */
export default function RoseParticles({
  stage,
  quality,
  burstSignal,
  reducedMotion,
  onFormationComplete,
}) {
  const pointsRef = useRef(null);
  const materialRef = useRef(null);
  const { gl, size } = useThree();

  // Animation refs (never trigger React re-renders per frame)
  const animStateRef = useRef({
    assemble: 0,
    burst: 0,
    burstPhase: 'idle', // 'idle' | 'exploding' | 'reassembling'
    burstTimer: 0,
    nextAutoBurst: 11.5,
    glitchTimer: 4.5,
    glitchValue: 0,
    formationNotified: false,
    lastBurstSignal: burstSignal,
  });

  const data = useMemo(
    () =>
      generateRoseParticleData({
        petalCount: quality.petalParticles,
        stemCount: quality.stemParticles,
      }),
    [quality.petalParticles, quality.stemParticles]
  );

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(data.positions.subarray(0, data.count * 3), 3)
    );
    geo.setAttribute(
      'aStartPos',
      new THREE.BufferAttribute(
        data.startPositions.subarray(0, data.count * 3),
        3
      )
    );
    geo.setAttribute(
      'aColor',
      new THREE.BufferAttribute(data.colors.subarray(0, data.count * 3), 3)
    );
    geo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(data.sizes.subarray(0, data.count), 1)
    );
    geo.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(data.seeds.subarray(0, data.count), 1)
    );
    geo.setAttribute(
      'aOrder',
      new THREE.BufferAttribute(data.orders.subarray(0, data.count), 1)
    );
    geo.setAttribute(
      'aNormal',
      new THREE.BufferAttribute(data.normals.subarray(0, data.count * 3), 3)
    );
    geo.setAttribute(
      'aPartType',
      new THREE.BufferAttribute(data.partTypes.subarray(0, data.count), 1)
    );
    geo.setAttribute(
      'aIntensity',
      new THREE.BufferAttribute(data.intensities.subarray(0, data.count), 1)
    );
    geo.computeBoundingSphere();
    return geo;
  }, [data]);

  const shaderArgs = useMemo(
    () => ({
      vertexShader: roseVertexShader,
      fragmentShader: roseFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uAssemble: { value: 0 },
        uBurst: { value: 0 },
        uGlitch: { value: 0 },
        uPixelRatio: { value: 1 },
        uBaseSize: { value: quality.isMobile ? 4.4 : 4.9 },
        uPointer: { value: new THREE.Vector2(0, 0) },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    [quality.isMobile]
  );

  // Dispose GPU buffers & shaders on unmount
  useEffect(() => {
    const mat = materialRef.current;
    return () => {
      geometry.dispose();
      mat?.dispose();
    };
  }, [geometry]);

  // Keep pixelRatio & responsive point size synced on resize
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 2);
    mat.uniforms.uBaseSize.value = size.width < 768 ? 4.4 : 4.9;
  }, [gl, size.width]);

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;
    const dt = Math.min(delta, 0.05);
    const s = animStateRef.current;
    const uniforms = mat.uniforms;

    uniforms.uTime.value += dt * (reducedMotion ? 0.35 : 1.0);
    uniforms.uPointer.value.lerp(state.pointer, 0.08);

    // Trigger manual burst when user taps/clicks the rose in main experience
    if (burstSignal !== s.lastBurstSignal) {
      s.lastBurstSignal = burstSignal;
      if (stage === 'experience' && s.burstPhase === 'idle') {
        s.burstPhase = 'exploding';
        s.burstTimer = 0;
      }
    }

    // Scene progression: Opening (0) -> Forming (0..1) -> Experience (1)
    if (stage === 'opening') {
      s.assemble = 0;
    } else if (stage === 'forming' || stage === 'experience') {
      const targetAssemble = 1.0;
      const speed = reducedMotion ? 0.65 : 0.28;
      if (s.assemble < targetAssemble) {
        s.assemble = Math.min(targetAssemble, s.assemble + dt * speed);
        if (s.assemble >= 0.96 && !s.formationNotified) {
          s.formationNotified = true;
          onFormationComplete?.();
        }
      }
    }
    uniforms.uAssemble.value = s.assemble;

    // Periodic & interactive pink particle dispersion + smooth reassembly
    if (stage === 'experience' && !reducedMotion) {
      s.nextAutoBurst -= dt;
      if (s.nextAutoBurst <= 0 && s.burstPhase === 'idle') {
        s.burstPhase = 'exploding';
        s.burstTimer = 0;
        s.nextAutoBurst = 16.0;
      }

      if (s.burstPhase === 'exploding') {
        s.burstTimer += dt;
        const p = Math.min(1, s.burstTimer / 1.15);
        s.burst = Math.sin(p * Math.PI * 0.5) * 0.72;
        if (p >= 1) {
          s.burstPhase = 'reassembling';
          s.burstTimer = 0;
        }
      } else if (s.burstPhase === 'reassembling') {
        s.burstTimer += dt;
        const p = Math.min(1, s.burstTimer / 1.9);
        s.burst = 0.72 * (1 - (p * p * (3 - 2 * p)));
        if (p >= 1) {
          s.burst = 0;
          s.burstPhase = 'idle';
        }
      }

      // Subtle glitch-like horizontal dispersion pulses
      s.glitchTimer -= dt;
      if (s.glitchTimer <= 0) {
        s.glitchValue = 0.78;
        s.glitchTimer = 6.5 + Math.random() * 4.5;
      } else {
        s.glitchValue = Math.max(0, s.glitchValue - dt * 2.1);
      }
    } else {
      s.burst = 0;
      s.glitchValue = 0;
    }

    uniforms.uBurst.value = s.burst;
    uniforms.uGlitch.value = s.glitchValue;

    // Slow, graceful 3D rotation & organic presentation tilt
    if (pointsRef.current) {
      const rotSpeed = stage === 'opening' ? 0.05 : reducedMotion ? 0.04 : 0.16;
      pointsRef.current.rotation.y += dt * rotSpeed;
      // Subtle forward pitch so the viewer sees into the layered rose petals
      const targetTiltX =
        0.34 + (reducedMotion ? 0 : state.pointer.y * 0.08);
      const targetTiltZ = reducedMotion ? 0 : -state.pointer.x * 0.06;
      pointsRef.current.rotation.x = THREE.MathUtils.lerp(
        pointsRef.current.rotation.x,
        targetTiltX,
        0.04
      );
      pointsRef.current.rotation.z = THREE.MathUtils.lerp(
        pointsRef.current.rotation.z,
        targetTiltZ,
        0.04
      );
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <shaderMaterial ref={materialRef} args={[shaderArgs]} />
    </points>
  );
}
