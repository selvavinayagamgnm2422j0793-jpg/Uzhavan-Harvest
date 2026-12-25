import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const available = Boolean(gl);
    if (gl) {
      const loseExt = gl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();
    }
    return available;
  } catch {
    return false;
  }
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return reduced;
}

export function createStudioRenderer(
  container: HTMLElement,
  isSoftwareGl: boolean,
  alpha = false
): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(container.clientWidth || 640, container.clientHeight || 360);
  container.appendChild(renderer.domElement);
  return renderer;
}

export function attachRoomEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();
  return envTex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(20, 35, 22, 0.42)');
  grad.addColorStop(0.55, 'rgba(20, 35, 22, 0.14)');
  grad.addColorStop(1, 'rgba(20, 35, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFieldGroundTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4e7c44';
  ctx.fillRect(0, 0, size, size);

  // Subtle agricultural furrow stripes
  for (let i = 0; i < 64; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(116, 158, 78, 0.25)' : 'rgba(54, 92, 45, 0.24)';
    ctx.fillRect(0, (i / 64) * size, size, size / 64);
  }
  // Organic grain speckles
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % size;
    const y = (i * 197 + Math.floor(i / 7)) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(182, 198, 120, 0.14)' : 'rgba(32, 58, 30, 0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

export function scheduleSoftwareSafeFrame(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  cb: () => void,
  timerRef: { id: number; cancelled: boolean }
): void {
  if (timerRef.cancelled) return;
  if (!isSoftwareGl) {
    timerRef.id = requestAnimationFrame(cb);
    return;
  }
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (gl && typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (timerRef.cancelled) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        timerRef.id = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timerRef.id = window.setTimeout(cb, 80);
      }
    };
    timerRef.id = window.setTimeout(poll, 5);
  } else {
    timerRef.id = window.setTimeout(cb, 80);
  }
}

export function disposeSceneResources(scene: THREE.Scene, envTex?: THREE.Texture | null): void {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      });
    }
  });
  if (envTex) envTex.dispose();
}

export function buildTractorGroup(): { group: THREE.Group; wheels: THREE.Object3D[]; exhaustPuffs: THREE.Mesh[] } {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const exhaustPuffs: THREE.Mesh[] = [];

  const bodyPaint = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.34, metalness: 0.25 });
  const hoodAccent = new THREE.MeshStandardMaterial({ color: 0x2b7544, roughness: 0.32, metalness: 0.2 });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x28302a, roughness: 0.72, metalness: 0.6 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dfd8, roughness: 0.22, metalness: 0.9 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x222624, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd8a33a, roughness: 0.38, metalness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xcbe4dc, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.62 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd166, emissiveIntensity: 0.85, roughness: 0.2 });

  // Chassis base
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 2.2), chassisMat);
  chassis.position.set(0, 0.52, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Engine hood
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.62, 1.3), bodyPaint);
  hood.position.set(0, 0.96, 0.42);
  hood.castShadow = true;
  group.add(hood);

  // Grille trim & headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.48, 0.08), chassisMat);
  grille.position.set(0, 0.96, 1.07);
  group.add(grille);

  [-0.28, 0.28].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), lightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, 1.04, 1.09);
    group.add(lamp);
  });

  // Stripe accent
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.89, 0.11, 1.24), rimMat);
  stripe.position.set(0, 0.98, 0.42);
  group.add(stripe);

  // Rear cab floor + pillars + roof
  const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.5, 0.95), hoodAccent);
  cabBase.position.set(0, 0.95, -0.58);
  cabBase.castShadow = true;
  group.add(cabBase);

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.68, 0.82), glassMat);
  cabGlass.position.set(0, 1.52, -0.58);
  group.add(cabGlass);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.04), new THREE.MeshStandardMaterial({ color: 0xf4f5ef, roughness: 0.45, metalness: 0.1 }));
  cabRoof.position.set(0, 1.9, -0.58);
  cabRoof.castShadow = true;
  group.add(cabRoof);

  //Exhaust pipe
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.92, 10), chromeMat);
  exhaust.position.set(0.32, 1.62, 0.72);
  exhaust.castShadow = true;
  group.add(exhaust);

  const puffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.09 + i * 0.03, 10, 8), puffMat.clone());
    puff.position.set(0.32, 2.18 + i * 0.22, 0.72);
    group.add(puff);
    exhaustPuffs.push(puff);
  }

  // Rear Hitch
  const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.35), chassisMat);
  hitch.position.set(0, 0.46, -1.25);
  group.add(hitch);

  const createWheel = (radius: number, width: number, x: number, y: number, z: number) => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), rubberMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    w.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.03, 12), rimMat);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    const axleCap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.07, 8), chassisMat);
    axleCap.rotation.z = Math.PI / 2;
    w.add(axleCap);
    w.position.set(x, y, z);
    group.add(w);
    wheels.push(w);
  };

  createWheel(0.56, 0.34, -0.74, 0.56, -0.58);
  createWheel(0.56, 0.34, 0.74, 0.56, -0.58);
  createWheel(0.34, 0.22, -0.62, 0.34, 0.76);
  createWheel(0.34, 0.22, 0.62, 0.34, 0.76);

  return { group, wheels, exhaustPuffs };
}

export function buildTomatoGroup(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 20, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xcf3828, roughness: 0.24, metalness: 0.04, clearcoat: 0.6 })
  );
  body.scale.set(1.06, 0.86, 1.06);
  body.castShadow = true;
  g.add(body);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x265e2e, roughness: 0.68 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), leafMat);
    leaf.position.set(Math.cos(a) * 0.14, 0.4, Math.sin(a) * 0.14);
    leaf.rotation.set(Math.PI / 2.2, 0, -a - Math.PI / 2);
    g.add(leaf);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), leafMat);
  stem.position.set(0, 0.47, 0);
  g.add(stem);
  return g;
}

export function buildMangoGroup(): THREE.Group {
  const g = new THREE.Group();
  const mango = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 20, 16),
    new THREE.MeshPhysicalMaterial({ color: 0xe69c1c, roughness: 0.32, metalness: 0.02, clearcoat: 0.45 })
  );
  mango.scale.set(0.88, 1.24, 0.8);
  mango.rotation.z = 0.22;
  mango.castShadow = true;
  g.add(mango);

  const leaf = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0x2d6a36, roughness: 0.62 })
  );
  leaf.scale.set(1.7, 0.18, 0.65);
  leaf.position.set(0.18, 0.52, 0);
  leaf.rotation.z = -0.35;
  g.add(leaf);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.035, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3e1d, roughness: 0.88 })
  );
  stem.position.set(-0.04, 0.54, 0);
  g.add(stem);
  return g;
}

export function buildCarrotGroup(): THREE.Group {
  const g = new THREE.Group();
  const root = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.96, 14),
    new THREE.MeshStandardMaterial({ color: 0xd96621, roughness: 0.72 })
  );
  root.rotation.x = Math.PI;
  root.castShadow = true;
  g.add(root);

  const leafyMat = new THREE.MeshStandardMaterial({ color: 0x357a3c, roughness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.38, 6), leafyMat);
    frond.position.set(Math.cos(a) * 0.08, 0.62, Math.sin(a) * 0.08);
    frond.rotation.z = Math.cos(a) * -0.35;
    frond.rotation.x = Math.sin(a) * 0.35;
    g.add(frond);
  }
  return g;
}

export function buildGrainSheafGroup(): THREE.Group {
  const g = new THREE.Group();
  const grainMat = new THREE.MeshStandardMaterial({ color: 0xdba942, roughness: 0.68, metalness: 0.08 });
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x7b4c24, roughness: 0.58, metalness: 0.12 });
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.44, 0.46, 20), bowlMat);
  bowl.position.set(0, -0.2, 0);
  bowl.castShadow = true;
  g.add(bowl);

  const riceMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 18, 12),
    new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.85 })
  );
  riceMound.scale.set(1, 0.48, 1);
  riceMound.position.set(0, 0.02, 0);
  g.add(riceMound);

  for (let i = 0; i < 5; i++) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.95, 6), grainMat);
    stalk.position.set((i - 2) * 0.12, 0.38, -0.08 + Math.abs(i - 2) * 0.04);
    stalk.rotation.z = (i - 2) * -0.14;
    g.add(stalk);
  }
  return g;
}

export function buildSpiceClusterGroup(): THREE.Group {
  const g = new THREE.Group();
  const turmericMat = new THREE.MeshStandardMaterial({ color: 0xd88e14, roughness: 0.82 });
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.42, metalness: 0.28 });
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.42, 0.36, 20), bowlMat);
  dish.position.set(0, -0.24, 0);
  dish.castShadow = true;
  g.add(dish);

  const powder = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.42, 20), turmericMat);
  powder.position.set(0, 0.1, 0);
  g.add(powder);

  const podMat = new THREE.MeshStandardMaterial({ color: 0x8f5b20, roughness: 0.72 });
  for (let i = 0; i < 3; i++) {
    const root = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 6, 10), podMat);
    root.rotation.set(Math.PI / 2.6, 0.3 * i, 0.6 * i - 0.5);
    root.position.set((i - 1) * 0.28, -0.02, 0.35);
    g.add(root);
  }
  return g;
}
