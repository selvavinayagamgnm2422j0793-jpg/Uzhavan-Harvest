import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  attachRoomEnvironment,
  buildMangoGroup,
  buildTomatoGroup,
  createStudioRenderer,
  detectSoftwareGl,
  disposeSceneResources,
  isWebGLAvailable,
  scheduleSoftwareSafeFrame,
  usePrefersReducedMotion,
} from './threeUtils';

export const LoginFarmCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [webglOk, setWebglOk] = useState(true);

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglOk(false);
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = createStudioRenderer(container, isSoftwareGl, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xedf2ea);
    scene.fog = new THREE.FogExp2(0xedf2ea, 0.045);

    const envTex = attachRoomEnvironment(renderer, scene);
    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 1200) / (container.clientHeight || 720),
      0.1,
      60
    );
    camera.position.set(0, 1.5, 11.5);

    scene.add(new THREE.HemisphereLight(0xf6faf3, 0x86a37c, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1d4, 1.45);
    sun.position.set(6, 9, 8);
    scene.add(sun);

    // Floating botanical leaf discs (instanced)
    const leafGeo = new THREE.SphereGeometry(0.45, 10, 8);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
    const count = 22;
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const baseData: Array<{ x: number; y: number; z: number; spd: number; s: number }> = [];

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (3.8 + (i % 5) * 1.15);
      const y = -3.0 + ((i * 7) % 10) * 0.72;
      const z = -1.5 - (i % 4) * 1.8;
      const s = 0.65 + (i % 4) * 0.2;
      baseData.push({ x, y, z, spd: 0.4 + (i % 5) * 0.12, s });
      dummy.position.set(x, y, z);
      dummy.scale.set(1.6 * s, 0.16 * s, 0.78 * s);
      dummy.rotation.set(i * 0.4, i * 0.7, i * 0.25);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.28 + (i % 4) * 0.03, 0.42, 0.34 + (i % 3) * 0.06);
      leaves.setColorAt(i, color);
    }
    leaves.computeBoundingSphere();
    scene.add(leaves);

    // Two subtle sculpted hero fruits flanking login form
    const tom = buildTomatoGroup();
    tom.position.set(-5.6, -1.2, 1.4);
    tom.scale.set(1.3, 1.3, 1.3);
    const man = buildMangoGroup();
    man.position.set(5.4, 1.4, 1.2);
    man.scale.set(1.35, 1.35, 1.35);
    scene.add(tom, man);

    // Low decorative golden grain ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.06, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0xc2b27b, roughness: 0.6, metalness: 0.25 })
    );
    ring.rotation.x = Math.PI / 2.2;
    ring.position.y = -2.4;
    scene.add(ring);

    const onResize = () => {
      const w = container.clientWidth || 1200;
      const h = container.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const timerRef = { id: 0, cancelled: false };
    let last = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (timerRef.cancelled) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reducedMotion) elapsed += dt;

      for (let i = 0; i < count; i++) {
        const b = baseData[i];
        dummy.position.set(b.x, b.y + Math.sin(elapsed * b.spd + i) * 0.45, b.z);
        dummy.scale.set(1.6 * b.s, 0.16 * b.s, 0.78 * b.s);
        dummy.rotation.set(elapsed * 0.2 + i, elapsed * 0.3 + i, Math.sin(elapsed * 0.5 + i) * 0.4);
        dummy.updateMatrix();
        leaves.setMatrixAt(i, dummy.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;

      tom.position.y = -1.2 + Math.sin(elapsed * 0.9) * 0.32;
      tom.rotation.y = elapsed * 0.4;
      man.position.y = 1.4 + Math.cos(elapsed * 0.85) * 0.32;
      man.rotation.y = -elapsed * 0.35;
      ring.rotation.z = elapsed * 0.08;

      renderer.render(scene, camera);
      scheduleSoftwareSafeFrame(renderer, isSoftwareGl, tick, timerRef);
    };

    tick();

    return () => {
      timerRef.cancelled = true;
      cancelAnimationFrame(timerRef.id);
      window.clearTimeout(timerRef.id);
      window.removeEventListener('resize', onResize);
      disposeSceneResources(scene, envTex);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion]);

  if (!webglOk) {
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-[#EAF2EC] via-[#F8F8F5] to-[#E6EBE0]" />
    );
  }

  return <div ref={containerRef} className="absolute inset-0 w-full h-full pointer-events-none" />;
};

export default LoginFarmCanvas;
