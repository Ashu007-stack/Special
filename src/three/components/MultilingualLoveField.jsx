import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LOVE_PHRASES } from '../../config/experienceConfig';

function paintPhraseCanvas(canvas, phrase) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.direction = phrase.dir || 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fontSize = phrase.lang === 'bn' || phrase.lang === 'hi' ? 58 : 66;
  ctx.font = `400 ${fontSize}px "${phrase.font}", "Cormorant Garamond", "Noto Serif", Georgia, serif`;

  ctx.shadowColor = phrase.color;
  ctx.shadowBlur = 22;
  ctx.fillStyle = phrase.color;
  ctx.fillText(phrase.text, w / 2, h / 2);

  ctx.shadowBlur = 6;
  ctx.fillText(phrase.text, w / 2, h / 2);
  ctx.restore();
}

/**
 * 12 well-separated spatial slots around the rose (left flank, right flank,
 * upper crown arc, and outer background horizontal lanes) so phrases never
 * collide with each other or obscure the flower center.
 */
const PHRASE_SLOTS = [
  // Orbital 3D slots arranged around outer halo
  { mode: 'orbit', angle: 0.25, y: 1.45, dir: 1 },
  { mode: 'horiz', xStart: -0.7, y: 1.95, z: -1.6, dir: 1 },
  { mode: 'orbit', angle: 1.35, y: 0.72, dir: -1 },
  { mode: 'orbit', angle: 2.35, y: -0.25, dir: 1 },
  { mode: 'horiz', xStart: 0.55, y: -0.82, z: -1.9, dir: -1 },
  { mode: 'orbit', angle: 3.35, y: 1.38, dir: 1 },
  { mode: 'orbit', angle: 4.15, y: 0.22, dir: -1 },
  { mode: 'horiz', xStart: -0.25, y: 1.55, z: -2.1, dir: 1 },
  { mode: 'orbit', angle: 5.05, y: -0.68, dir: 1 },
  { mode: 'orbit', angle: 5.85, y: 0.92, dir: -1 },
  { mode: 'horiz', xStart: 0.15, y: -1.18, z: -1.75, dir: -1 },
  { mode: 'orbit', angle: 0.78, y: -0.95, dir: 1 },
];

export default function MultilingualLoveField({
  visible,
  isMobile,
  reducedMotion,
}) {
  const groupRef = useRef(null);
  const masterOpacityRef = useRef(0);
  const meshRefs = useRef([]);

  const items = useMemo(() => {
    const planeGeo = new THREE.PlaneGeometry(2.5, 0.625);

    return LOVE_PHRASES.map((phrase, idx) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 256;
      paintPhraseCanvas(canvas, phrase);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;

      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const slot = PHRASE_SLOTS[idx % PHRASE_SLOTS.length];
      const isLongPhrase =
        phrase.lang === 'hi' ||
        phrase.lang === 'bn' ||
        phrase.lang === 'ru' ||
        phrase.lang === 'de';
      const mobileScale = isLongPhrase ? 0.44 : 0.54;
      return {
        phrase,
        canvas,
        texture,
        material,
        geometry: planeGeo,
        slot,
        orbitSpeed: (0.075 + (idx % 3) * 0.018) * slot.dir,
        driftSpeed: (0.36 + (idx % 3) * 0.12) * slot.dir,
        phaseOffset: idx * 1.35,
        cycleDuration: 10.5 + (idx % 4) * 2.1,
        baseScale: phrase.scale * (isMobile ? mobileScale : 0.86),
      };
    });
  }, [isMobile]);

  useEffect(() => {
    let active = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!active) return;
        items.forEach((item) => {
          paintPhraseCanvas(item.canvas, item.phrase);
          item.texture.needsUpdate = true;
        });
      });
    }
    return () => {
      active = false;
    };
  }, [items]);

  useEffect(() => {
    const sharedGeo = items[0]?.geometry;
    return () => {
      items.forEach((item) => {
        item.texture.dispose();
        item.material.dispose();
      });
      sharedGeo?.dispose();
    };
  }, [items]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const targetMaster = visible ? 1.0 : 0.0;
    masterOpacityRef.current = THREE.MathUtils.lerp(
      masterOpacityRef.current,
      targetMaster,
      dt * 1.6
    );

    const master = masterOpacityRef.current;
    const motionMult = reducedMotion ? 0.2 : 1.0;
    const horizSpan = isMobile ? 3.2 : 9.2;
    const orbitRx = isMobile ? 0.92 : 2.65;
    const orbitRz = isMobile ? 0.95 : 1.85;

    items.forEach((item, idx) => {
      const mesh = meshRefs.current[idx];
      if (!mesh) return;

      const wave =
        0.5 +
        0.5 *
          Math.sin(
            (t * motionMult) / (item.cycleDuration * 0.16) + item.phaseOffset
          );
      const smoothVisibility = THREE.MathUtils.smoothstep(wave, 0.14, 0.68);
      const slot = item.slot;

      if (slot.mode === 'horiz') {
        const half = horizSpan * 0.5;
        const startX = slot.xStart * half;
        const rawX =
          ((((t * item.driftSpeed * motionMult + startX + half) % horizSpan) +
            horizSpan) %
            horizSpan) -
          half;

        const normEdge =
          1.0 - THREE.MathUtils.smoothstep(Math.abs(rawX), half * 0.62, half);

        mesh.position.set(
          rawX,
          slot.y + Math.sin(t * 0.45 * motionMult + idx) * 0.1,
          slot.z
        );
        mesh.rotation.set(0, Math.sin(t * 0.22 + idx) * 0.1, 0);
        item.material.opacity = master * smoothVisibility * normEdge * 0.88;
      } else {
        const angle = slot.angle + t * item.orbitSpeed * motionMult;
        const x = Math.cos(angle) * orbitRx;
        const z = Math.sin(angle) * orbitRz;
        const y = slot.y + Math.sin(t * 0.42 * motionMult + idx) * 0.12;

        // Keep center column over the rose flower & stem unobstructed
        const centerSafeRadius = isMobile ? 0.95 : 1.35;
        const inFront = z > -0.2;
        const centerMask = inFront
          ? 1.0 -
            THREE.MathUtils.smoothstep(Math.abs(x), centerSafeRadius, 0.25) *
              0.78
          : 1.0;

        mesh.position.set(x, y, z);
        mesh.rotation.y = Math.sin(t * 0.3 * motionMult + idx) * 0.35;
        mesh.rotation.x = Math.cos(t * 0.22 * motionMult + idx) * 0.08;
        mesh.rotation.z = Math.sin(t * 0.16 * motionMult + idx) * 0.04;

        const depthFade = THREE.MathUtils.clamp(
          0.55 + (z + orbitRz) / (orbitRz * 3.0),
          0.35,
          1.0
        );
        item.material.opacity =
          master * smoothVisibility * centerMask * depthFade * 0.92;
      }

      const pulseScale = item.baseScale * (0.96 + 0.06 * smoothVisibility);
      mesh.scale.set(pulseScale, pulseScale, 1);
    });
  });

  return (
    <group ref={groupRef}>
      {items.map((item, idx) => (
        <mesh
          key={item.phrase.lang}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          geometry={item.geometry}
          material={item.material}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
