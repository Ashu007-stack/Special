import { useCallback, useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import RoseParticles from './RoseParticles';
import AmbientStreams from './AmbientStreams';
import MultilingualLoveField from './MultilingualLoveField';

/**
 * Adjusts camera position & FOV smoothly when viewport aspect changes
 * (portrait mobile vs landscape desktop) so the rose + stem remain centered.
 */
function ResponsiveCameraRig() {
  const camRef = useRef(null);
  const size = useThree((s) => s.size);

  useEffect(() => {
    const cam = camRef.current;
    if (!cam) return;
    const aspect = size.width / Math.max(1, size.height);
    if (aspect < 0.72) {
      cam.position.set(0, 0.2, 6.85);
      cam.fov = 46;
    } else if (aspect < 1.05) {
      cam.position.set(0, 0.24, 6.0);
      cam.fov = 45;
    } else {
      cam.position.set(0, 0.28, 5.45);
      cam.fov = 44;
    }
    cam.updateProjectionMatrix();
  }, [size.height, size.width]);

  return (
    <PerspectiveCamera
      ref={camRef}
      makeDefault
      position={[0, 0.28, 5.45]}
      fov={44}
      near={0.1}
      far={45}
    />
  );
}

export default function ParticleRoseScene({
  stage,
  quality,
  burstSignal,
  reducedMotion,
  onFormationComplete,
  onTriggerBurst,
  onContextLost,
}) {
  const pointerDownRef = useRef({ x: 0, y: 0, time: 0 });

  const handlePointerDown = useCallback((e) => {
    pointerDownRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
    };
  }, []);

  const handlePointerUp = useCallback(
    (e) => {
      if (stage !== 'experience') return;
      const dx = e.clientX - pointerDownRef.current.x;
      const dy = e.clientY - pointerDownRef.current.y;
      const elapsed = performance.now() - pointerDownRef.current.time;
      // Only trigger particle burst on a clean tap/click (not an orbit drag)
      if (dx * dx + dy * dy < 64 && elapsed < 320) {
        onTriggerBurst?.();
      }
    },
    [onTriggerBurst, stage]
  );

  return (
    <div
      className="canvas-stage"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <Canvas
        dpr={quality.dpr}
        gl={{
          antialias: !quality.isMobile,
          alpha: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
        }}
        onCreated={({ gl }) => {
          gl.setClearColor('#000000', 1);
          const canvas = gl.domElement;
          const handleLost = (event) => {
            event.preventDefault();
            onContextLost?.();
          };
          canvas.addEventListener('webglcontextlost', handleLost, false);
        }}
      >
        <color attach="background" args={['#000000']} />
        <ResponsiveCameraRig />

        <AmbientStreams
          stage={stage}
          quality={quality}
          reducedMotion={reducedMotion}
        />

        <RoseParticles
          stage={stage}
          quality={quality}
          burstSignal={burstSignal}
          reducedMotion={reducedMotion}
          onFormationComplete={onFormationComplete}
        />

        <MultilingualLoveField
          visible={stage === 'experience'}
          isMobile={quality.isMobile}
          reducedMotion={reducedMotion}
        />

        <OrbitControls
          enabled={stage !== 'opening'}
          enablePan={false}
          enableZoom={true}
          enableDamping={true}
          dampingFactor={0.055}
          rotateSpeed={quality.isMobile ? 0.65 : 0.75}
          zoomSpeed={0.6}
          minDistance={3.0}
          maxDistance={9.2}
          minPolarAngle={Math.PI * 0.18}
          maxPolarAngle={Math.PI * 0.82}
          target={[0, 0.04, 0]}
        />
      </Canvas>
    </div>
  );
}
