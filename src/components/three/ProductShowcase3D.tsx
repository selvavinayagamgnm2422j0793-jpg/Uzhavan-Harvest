import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  attachRoomEnvironment,
  buildCarrotGroup,
  buildGrainSheafGroup,
  buildMangoGroup,
  buildSpiceClusterGroup,
  buildTomatoGroup,
  createSoftShadowTexture,
  createStudioRenderer,
  detectSoftwareGl,
  disposeSceneResources,
  isWebGLAvailable,
  scheduleSoftwareSafeFrame,
  usePrefersReducedMotion,
} from './threeUtils';

interface ProductShowcase3DProps {
  categorySlug: string;
  label?: string;
}

export const ProductShowcase3D: React.FC<ProductShowcase3DProps> = ({
  categorySlug,
  label,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [webglOk, setWebglOk] = useState(true);
  const dragRef = useRef({ active: false, lastX: 0, targetRotY: 0.4, vel: 0 });

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglOk(false);
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = createStudioRenderer(container, isSoftwareGl, true);
    const scene = new THREE.Scene();
    const envTex = attachRoomEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 360) / (container.clientHeight || 280),
      0.1,
      40
    );
    camera.position.set(0, 1.35, 3.6);
    camera.lookAt(0, 0.1, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xc3d0be, 0.95));
    const key = new THREE.DirectionalLight(0xfff4da, 1.8);
    key.position.set(4, 6, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xaad6c8, 0.7);
    rim.position.set(-4, 2, -4);
    scene.add(rim);

    // Pedestal ring + soft grounding contact shadow
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.2, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0xeaf0e6, roughness: 0.52, metalness: 0.08 })
    );
    pedestal.position.y = -0.68;
    scene.add(pedestal);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshBasicMaterial({ map: createSoftShadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.59;
    scene.add(shadow);

    const subject = new THREE.Group();
    if (categorySlug.includes('grain') || categorySlug.includes('rice')) {
      subject.add(buildGrainSheafGroup());
    } else if (categorySlug.includes('spice') || categorySlug.includes('turmeric')) {
      subject.add(buildSpiceClusterGroup());
    } else if (categorySlug.includes('fruit')) {
      const m = buildMangoGroup();
      m.position.set(-0.32, 0.02, 0);
      const t = buildTomatoGroup();
      t.scale.set(0.75, 0.75, 0.75);
      t.position.set(0.42, -0.14, 0.18);
      subject.add(m, t);
    } else {
      const tom = buildTomatoGroup();
      tom.position.set(-0.28, -0.12, 0.08);
      const car = buildCarrotGroup();
      car.rotation.z = -0.45;
      car.position.set(0.44, 0.04, -0.12);
      subject.add(tom, car);
    }
    subject.position.y = 0.06;
    scene.add(subject);

    const onDown = (e: PointerEvent) => {
      dragRef.current.active = true;
      dragRef.current.lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.active) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      dragRef.current.targetRotY += dx * 0.012;
    };
    const onUp = () => {
      dragRef.current.active = false;
    };
    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 260;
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

      if (!dragRef.current.active && !reducedMotion) {
        dragRef.current.targetRotY += dt * 0.55;
      }
      subject.rotation.y = THREE.MathUtils.damp(subject.rotation.y, dragRef.current.targetRotY, 6, dt);
      subject.position.y = 0.08 + Math.sin(elapsed * 1.4) * 0.05;

      renderer.render(scene, camera);
      scheduleSoftwareSafeFrame(renderer, isSoftwareGl, tick, timerRef);
    };

    tick();

    return () => {
      timerRef.cancelled = true;
      cancelAnimationFrame(timerRef.id);
      window.clearTimeout(timerRef.id);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      container.removeEventListener('pointerdown', onDown);
      disposeSceneResources(scene, envTex);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [categorySlug, reducedMotion]);

  if (!webglOk) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#F1F3EE] text-xs text-[#56635A]">
        3D preview unavailable on this device
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#F1F3EE] rounded-lg overflow-hidden cursor-grab active:cursor-grabbing">
      <div ref={containerRef} className="w-full h-full" />
      <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] font-medium text-[#56635A]">
        {label ? `${label} · Drag to rotate` : 'Drag to rotate 3D showcase'}
      </p>
    </div>
  );
};

export default ProductShowcase3D;
