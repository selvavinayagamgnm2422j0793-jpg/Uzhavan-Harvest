import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Orbit, Pause, Play, RotateCcw } from 'lucide-react';
import {
  attachRoomEnvironment,
  buildCarrotGroup,
  buildMangoGroup,
  buildTomatoGroup,
  buildTractorGroup,
  createFieldGroundTexture,
  createSoftShadowTexture,
  createStudioRenderer,
  detectSoftwareGl,
  disposeSceneResources,
  isWebGLAvailable,
  scheduleSoftwareSafeFrame,
  usePrefersReducedMotion,
} from './threeUtils';

interface FarmHeroSceneProps {
  fallbackImageUrl: string;
}

const _vec3 = new THREE.Vector3();
const _targetCam = new THREE.Vector3();

export const FarmHeroScene: React.FC<FarmHeroSceneProps> = ({ fallbackImageUrl }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [webglOk, setWebglOk] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [orbitMode, setOrbitMode] = useState(false);

  const playingRef = useRef(true);
  const orbitRef = useRef(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const resetCamRef = useRef(false);

  useEffect(() => {
    playingRef.current = playing && !reducedMotion;
  }, [playing, reducedMotion]);

  useEffect(() => {
    orbitRef.current = orbitMode;
  }, [orbitMode]);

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
    scene.background = new THREE.Color(0xdde9dd);
    scene.fog = new THREE.FogExp2(0xdde9dd, 0.028);

    const envTex = attachRoomEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 960) / (container.clientHeight || 520),
      0.1,
      120
    );
    camera.position.set(10.5, 6.2, 13.5);
    camera.lookAt(0, 1.0, 0);

    // Warm sun key light + cool sky/earth hemisphere fill
    const hemi = new THREE.HemisphereLight(0xf3f9ff, 0x566b47, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d4, 1.9);
    sun.position.set(14, 18, 10);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xaad6c8, 0.55);
    rim.position.set(-10, 8, -12);
    scene.add(rim);

    // Extended natural agricultural ground
    const groundTex = createFieldGroundTexture(renderer);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(42, 48),
      new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Soft curved dirt track loop for tractor (elevated +0.03 to avoid Z-fighting)
    const trackRadius = 6.2;
    const track = new THREE.Mesh(
      new THREE.RingGeometry(trackRadius - 0.95, trackRadius + 0.95, 56),
      new THREE.MeshStandardMaterial({ color: 0xa4855c, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    track.rotation.x = -Math.PI / 2;
    track.position.y = 0.03;
    track.receiveShadow = true;
    scene.add(track);

    // Gentle sunlit hillside backdrop
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x5c8b4e, roughness: 0.92 });
    const hill1 = new THREE.Mesh(new THREE.SphereGeometry(9, 28, 16), hillMat);
    hill1.scale.set(1.5, 0.34, 1.0);
    hill1.position.set(-9, -0.5, -13);
    scene.add(hill1);

    const hill2 = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 16), new THREE.MeshStandardMaterial({ color: 0x6f9e5a, roughness: 0.92 }));
    hill2.scale.set(1.4, 0.28, 1.1);
    hill2.position.set(11, -0.5, -14);
    scene.add(hill2);

    // Center Farm Barn + Silo + Rotating Windmill
    const farmstead = new THREE.Group();
    const barnWall = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.0, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x8d4a32, roughness: 0.85 })
    );
    barnWall.position.set(0, 1.0, 0);
    barnWall.castShadow = true;
    barnWall.receiveShadow = true;
    farmstead.add(barnWall);

    const barnRoof = new THREE.Mesh(
      new THREE.ConeGeometry(2.65, 1.25, 4),
      new THREE.MeshStandardMaterial({ color: 0x3b483d, roughness: 0.65, metalness: 0.2 })
    );
    barnRoof.rotation.y = Math.PI / 4;
    barnRoof.scale.set(1.22, 1, 0.92);
    barnRoof.position.set(0, 2.55, 0);
    barnRoof.castShadow = true;
    farmstead.add(barnRoof);

    const barnDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 1.35, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xf4f5ef, roughness: 0.72 })
    );
    barnDoor.position.set(0, 0.68, 1.21);
    farmstead.add(barnDoor);

    const silo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.68, 3.2, 18),
      new THREE.MeshStandardMaterial({ color: 0xd0d6cf, roughness: 0.36, metalness: 0.72 })
    );
    silo.position.set(2.45, 1.6, -0.3);
    silo.castShadow = true;
    farmstead.add(silo);

    const siloDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.38, metalness: 0.45 })
    );
    siloDome.position.set(2.45, 3.2, -0.3);
    farmstead.add(siloDome);

    farmstead.position.set(-1.1, 0, -1.2);
    scene.add(farmstead);

    // Windmill
    const windmill = new THREE.Group();
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.42, 4.4, 8),
      new THREE.MeshStandardMaterial({ color: 0xc2cbc2, roughness: 0.48, metalness: 0.6 })
    );
    tower.position.y = 2.2;
    tower.castShadow = true;
    windmill.add(tower);

    const rotor = new THREE.Group();
    rotor.position.set(0, 4.3, 0.25);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf5f5ee, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.55, 0.05), bladeMat);
      blade.position.y = 0.85;
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI) / 2;
      pivot.add(blade);
      rotor.add(pivot);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.25, 12), new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.4 }));
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    windmill.add(rotor);
    windmill.position.set(3.2, 0, -0.8);
    scene.add(windmill);

    // Instanced Trees around natural perimeter
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4728, roughness: 0.92 });
    const canopyGeo = new THREE.ConeGeometry(0.95, 2.2, 8);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const treeCount = 26;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.09;
      const r = 10.6 + (i % 4) * 2.1;
      const s = 0.85 + ((i * 17) % 10) * 0.04;
      dummy.position.set(Math.cos(angle) * r, 0.6 * s, Math.sin(angle) * r);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.y = 2.0 * s;
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.28 + (i % 5) * 0.015, 0.44, 0.28 + (i % 3) * 0.05);
      canopies.setColorAt(i, tint);
    }
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    scene.add(trunks, canopies);

    // Instanced golden paddy / wheat crop tufts inside inner ring
    const cropGeo = new THREE.ConeGeometry(0.14, 0.58, 5);
    const cropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
    const cropCount = 72;
    const crops = new THREE.InstancedMesh(cropGeo, cropMat, cropCount);
    for (let i = 0; i < cropCount; i++) {
      const row = Math.floor(i / 12);
      const col = i % 12;
      const x = -2.6 + col * 0.48;
      const z = 1.6 + row * 0.46;
      const s = 0.88 + ((i * 13) % 7) * 0.05;
      dummy.position.set(x, 0.26 * s, z);
      dummy.scale.set(s, s, s);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.updateMatrix();
      crops.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.14 + (row % 2) * 0.06, 0.62, 0.48 + (col % 3) * 0.03);
      crops.setColorAt(i, tint);
    }
    crops.computeBoundingSphere();
    scene.add(crops);

    // Animated composite Tractor
    const tractor = buildTractorGroup();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.2),
      new THREE.MeshBasicMaterial({ map: createSoftShadowTexture(), transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.05;
    tractor.group.add(shadowPlane);
    scene.add(tractor.group);

    // Floating 3D vegetables & fruits on outer flanks
    const tomato = buildTomatoGroup();
    tomato.position.set(7.6, 3.1, 4.4);
    const mango = buildMangoGroup();
    mango.position.set(-7.8, 3.4, 3.2);
    const carrot = buildCarrotGroup();
    carrot.position.set(5.4, 4.2, -5.2);
    scene.add(tomato, mango, carrot);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerRef.current.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    container.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 360;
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

      if (playingRef.current) {
        elapsed += dt;
      }

      // Move tractor around loop
      const angle = elapsed * 0.34;
      tractor.group.position.set(Math.cos(angle) * trackRadius, 0.03, Math.sin(angle) * trackRadius);
      tractor.group.rotation.y = -angle;
      if (playingRef.current) {
        tractor.wheels.forEach((w, idx) => {
          w.rotation.x += dt * (idx < 2 ? 3.0 : 4.8);
        });
      }
      tractor.exhaustPuffs.forEach((puff, i) => {
        const phase = (elapsed * 1.4 + i * 0.33) % 1;
        puff.position.y = 2.1 + phase * 1.1;
        const sc = 0.6 + phase * 1.25;
        puff.scale.set(sc, sc, sc);
        (puff.material as THREE.MeshStandardMaterial).opacity = (1 - phase) * 0.5;
      });

      // Windmill rotation
      rotor.rotation.z = -elapsed * 1.15;

      // Floating produce
      tomato.position.y = 3.1 + Math.sin(elapsed * 1.2) * 0.32;
      tomato.rotation.y = elapsed * 0.55;
      mango.position.y = 3.4 + Math.cos(elapsed * 1.05 + 1.0) * 0.35;
      mango.rotation.y = -elapsed * 0.45;
      carrot.position.y = 4.2 + Math.sin(elapsed * 1.3 + 2.2) * 0.28;
      carrot.rotation.y = elapsed * 0.65;

      // Damped camera orbit / parallax
      if (resetCamRef.current) {
        _targetCam.set(10.5, 6.2, 13.5);
        resetCamRef.current = false;
      } else if (orbitRef.current) {
        const oa = elapsed * 0.16;
        _targetCam.set(Math.cos(oa) * 16.5, 6.5, Math.sin(oa) * 16.5);
      } else {
        _targetCam.set(
          10.5 + pointerRef.current.x * 2.2,
          6.2 - pointerRef.current.y * 1.1,
          13.5
        );
      }
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCam.x, 3.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCam.y, 3.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCam.z, 3.2, dt);
      _vec3.set(0, 1.0, 0);
      camera.lookAt(_vec3);

      renderer.render(scene, camera);
      scheduleSoftwareSafeFrame(renderer, isSoftwareGl, tick, timerRef);
    };

    tick();

    return () => {
      timerRef.cancelled = true;
      cancelAnimationFrame(timerRef.id);
      window.clearTimeout(timerRef.id);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointermove', onPointerMove);
      disposeSceneResources(scene, envTex);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (!webglOk) {
    return (
      <img
        src={fallbackImageUrl}
        alt="Direct farm harvest showcase"
        className="w-full h-full object-cover"
      />
    );
  }

  return (
    <div className="relative w-full h-full select-none">
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1 rounded-lg bg-[#18221B]/85 px-2 py-1.5 text-white border border-white/15">
        <button
          type="button"
          onClick={() => setPlaying((v) => !v)}
          aria-label={playing ? 'Pause 3D farm animation' : 'Play 3D farm animation'}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded hover:bg-white/15 cursor-pointer"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={() => setOrbitMode((v) => !v)}
          aria-label="Toggle 3D camera orbit"
          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
            orbitMode ? 'bg-[#1E5631] text-white' : 'hover:bg-white/15'
          }`}
        >
          <Orbit className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Orbit</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOrbitMode(false);
            resetCamRef.current = true;
          }}
          aria-label="Reset camera view"
          className="p-1 rounded hover:bg-white/15 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export default FarmHeroScene;
