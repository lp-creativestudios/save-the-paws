import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  computeAboutCatFloorAnchors,
  evaluateCatChoreography,
  type CatPhase,
  type Point2D,
} from '../utils/catBehavior';
import { playCatMeow, unlockCatAudio } from '../utils/catAudio';
import { applyCatPose, loadPersianCatRig, type PersianCatRig } from '../utils/persianCatRig';

interface PersianCatStageProps {
  sectionRef: React.RefObject<HTMLElement | null>;
  targetSelector?: string;
}

const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _projHead = new THREE.Vector3();
const _tempFloor = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function screenPxToFloor(
  px: Point2D,
  width: number,
  height: number,
  camera: THREE.PerspectiveCamera,
  out: THREE.Vector3
): boolean {
  if (width <= 0 || height <= 0) return false;
  _ndc.set((px.x / width) * 2 - 1, -((px.y / height) * 2 - 1));
  _raycaster.setFromCamera(_ndc, camera);
  const hit = _raycaster.ray.intersectPlane(FLOOR_PLANE, out);
  return hit !== null;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export const PersianCatStage: React.FC<PersianCatStageProps> = ({
  sectionRef,
  targetSelector = '[data-testid="about-info-card"]',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const meowBubbleRef = useRef<HTMLDivElement | null>(null);
  const catHitBtnRef = useRef<HTMLButtonElement | null>(null);

  const [catPhase, setCatPhase] = useState<CatPhase>('walk_in');
  const [catVisible, setCatVisible] = useState(true);
  const [meowVisible, setMeowVisible] = useState(false);

  // Mutable animation refs read directly inside the render loop without re-mounting WebGL
  const activeElapsedRef = useRef(0);
  const triggeredAtRef = useRef<number | null>(null);
  const triggerSitFactorRef = useRef(0);
  const runStartFloorRef = useRef(new THREE.Vector3(0, 0, 1));
  const currentFloorRef = useRef(new THREE.Vector3(3, 0, 1));
  const currentSitRef = useRef(0);
  const currentPhaseRef = useRef<CatPhase>('walk_in');
  const lastBubbleVisibleRef = useRef(false);

  useEffect(() => {
    const unlock = () => unlockCatAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    const sectionEl = sectionRef.current;
    if (!container || !sectionEl) return;

    const isSoftwareGl = detectSoftwareGl();
    let width = sectionEl.clientWidth || window.innerWidth || 1280;
    let height = sectionEl.clientHeight || 640;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.86;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.pointerEvents = 'none';

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 60);
    camera.position.set(0, 2.45, 7.2);
    camera.lookAt(0, 0.45, 0);

    // 3-point warm/cool studio lighting matching the obsidian & gold palette with sculpted fur relief
    const hemiLight = new THREE.HemisphereLight(0xeae1cf, 0x16110c, 0.28);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 0.95);
    keyLight.position.set(-2.6, 5.6, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5c47a, 0.52);
    rimLight.position.set(3.4, 2.6, -2.8);
    scene.add(rimLight);

    // Soft grounded contact shadow underneath the cat
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(0.96, 0.96);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.004, 0);
    scene.add(contactShadow);

    // Floor world anchors derived from live DOM coordinates (right edge -> bottom-right of info card -> off-screen left)
    const startFloor = new THREE.Vector3(3.4, 0, 1.4);
    const sitFloor = new THREE.Vector3(1.7, 0, 1.4);
    const exitFloor = new THREE.Vector3(-3.6, 0, 1.4);
    let catScale = width < 768 ? 0.36 : 0.49;

    const syncAnchorsFromDom = () => {
      width = sectionEl.clientWidth || width;
      height = sectionEl.clientHeight || height;
      const isMobile = width < 768;
      catScale = isMobile ? 0.36 : 0.49;

      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);

      const sectionRect = sectionEl.getBoundingClientRect();
      const mapEl = sectionEl.querySelector<HTMLElement>(targetSelector);
      let mapRectRel: { left: number; top: number; width: number; height: number } | null = null;
      if (mapEl) {
        const mr = mapEl.getBoundingClientRect();
        mapRectRel = {
          left: mr.left - sectionRect.left,
          top: mr.top - sectionRect.top,
          width: mr.width,
          height: mr.height,
        };
      }

      const { startPx, sitPx, exitPx } = computeAboutCatFloorAnchors(
        width,
        height,
        mapRectRel,
        isMobile
      );

      if (screenPxToFloor(startPx, width, height, camera, _tempFloor)) {
        startFloor.copy(_tempFloor);
      }
      if (screenPxToFloor(sitPx, width, height, camera, _tempFloor)) {
        sitFloor.copy(_tempFloor);
      }
      if (screenPxToFloor(exitPx, width, height, camera, _tempFloor)) {
        exitFloor.copy(_tempFloor);
      }
    };

    syncAnchorsFromDom();

    // Intersection / scroll visibility tracking
    let sectionInView = false;

    const checkVisibilityFromRects = () => {
      const vh = window.innerHeight || 900;
      const sRect = sectionEl.getBoundingClientRect();
      sectionInView = sRect.bottom > 40 && sRect.top < vh - 40;
    };

    checkVisibilityFromRects();

    const observer = new IntersectionObserver(
      () => {
        checkVisibilityFromRects();
      },
      { threshold: [0, 0.15, 0.35, 0.6] }
    );
    observer.observe(sectionEl);

    const handleScrollOrResize = () => {
      syncAnchorsFromDom();
      checkVisibilityFromRects();
    };
    window.addEventListener('scroll', handleScrollOrResize, { passive: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });

    let rig: PersianCatRig | null = null;
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let totalClock = 0;
    let currentPhase: CatPhase = 'walk_in';
    let lastCatVisible = true;
    let smoothedYaw = -Math.PI / 2;

    loadPersianCatRig('/assets/models/Persian.glb')
      .then((loaded) => {
        if (disposed) {
          loaded.disposables.geometries.forEach((g) => g.dispose());
          loaded.disposables.materials.forEach((m) => m.dispose());
          loaded.disposables.textures.forEach((t) => t.dispose());
          return;
        }
        rig = loaded;
        scene.add(rig.group);
      })
      .catch(() => {
        // Silently degrade if GLB fails to load
      });

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.max((now - lastTime) / 1000, 0);
      const wallDt = Math.min(rawDt, 1.5);
      const poseDt = Math.min(rawDt, isSoftwareGl ? 0.25 : 0.05);
      lastTime = now;
      totalClock += poseDt;

      if (sectionInView) {
        activeElapsedRef.current += wallDt;
      } else {
        // Reset cleanly when the user scrolls completely away from About
        activeElapsedRef.current = 0;
        triggeredAtRef.current = null;
        triggerSitFactorRef.current = 0;
        smoothedYaw = -Math.PI / 2;
      }

      const state = evaluateCatChoreography(
        activeElapsedRef.current,
        triggeredAtRef.current,
        triggerSitFactorRef.current
      );

      currentPhaseRef.current = state.phase;
      currentSitRef.current = state.sitFactor;

      if (state.phase !== currentPhase) {
        currentPhase = state.phase;
        setCatPhase(state.phase);
      }
      if (state.isVisible !== lastCatVisible) {
        lastCatVisible = state.isVisible;
        setCatVisible(state.isVisible);
      }

      const meowShown = state.isVisible && state.meowActive;
      if (meowShown !== lastBubbleVisibleRef.current) {
        lastBubbleVisibleRef.current = meowShown;
        setMeowVisible(meowShown);
      }

      if (rig) {
        rig.group.visible = state.isVisible;
        contactShadow.visible = state.isVisible;

        if (state.isVisible) {
          // Determine world floor position:
          // - Before click/touch: walk_in smoothly from startFloor (right) -> sitFloor (in front of map)
          // - After click/touch: run from exact runStartFloor -> exitFloor (off-screen left)
          let catX: number;
          let catZ: number;
          if (triggeredAtRef.current !== null) {
            catX = THREE.MathUtils.lerp(
              runStartFloorRef.current.x,
              exitFloor.x,
              state.exitProgress
            );
            catZ = THREE.MathUtils.lerp(
              runStartFloorRef.current.z,
              exitFloor.z,
              state.exitProgress
            );
          } else {
            catX = THREE.MathUtils.lerp(startFloor.x, sitFloor.x, state.walkInProgress);
            catZ = THREE.MathUtils.lerp(startFloor.z, sitFloor.z, state.walkInProgress);
          }
          currentFloorRef.current.set(catX, 0, catZ);

          rig.group.position.set(catX, 0, catZ);
          rig.group.scale.setScalar(catScale);

          contactShadow.position.set(catX, 0.004, catZ);
          contactShadow.scale.setScalar(catScale * 1.15);

          // Directional body yaw for straightened (+Z) Persian rig:
          // - walk_in: walks nose-first leftward from right edge toward bottom-right of info card
          // - sitting: faces slightly inward/left toward viewer (-0.26 rad) showing serene symmetrical face & folded haunches
          // - startle_meow / run_exit: pivots briskly toward off-screen left exit
          const walkInYaw = Math.atan2(sitFloor.x - startFloor.x, sitFloor.z - startFloor.z);
          const exitYaw = Math.atan2(
            exitFloor.x - runStartFloorRef.current.x,
            exitFloor.z - runStartFloorRef.current.z
          );
          const sitYaw = -0.26;

          let desiredYaw = walkInYaw;
          if (state.phase === 'sitting') {
            desiredYaw = sitYaw;
          } else if (state.phase === 'startle_meow' || state.phase === 'run_exit' || state.phase === 'exited') {
            desiredYaw = exitYaw;
          }

          const turnSpeed = state.phase === 'startle_meow' || state.phase === 'run_exit' ? 14.0 : 6.5;
          const yawLerp = 1 - Math.exp(-turnSpeed * wallDt);
          smoothedYaw += shortestAngleDiff(smoothedYaw, desiredYaw) * yawLerp;
          const bodyYaw = smoothedYaw;

          rig.group.rotation.y = bodyYaw;

          const userCamYaw = Math.atan2(camera.position.x - catX, camera.position.z - catZ);
          applyCatPose(rig, state, totalClock, bodyYaw, userCamYaw);
          rig.group.updateMatrixWorld(true);

          // Project 3D cat head & mid-body cleanly to overlay DOM speech bubble & clickable hit box
          rig.headBone.getWorldPosition(_projHead);
          _projHead.y += catScale * 0.28;
          _projHead.project(camera);

          const screenX = (_projHead.x * 0.5 + 0.5) * width;
          const screenY = (-_projHead.y * 0.5 + 0.5) * height;

          if (meowBubbleRef.current) {
            const clampedX = Math.max(54, Math.min(width - 54, screenX));
            const clampedY = Math.max(24, Math.min(height - 36, screenY - 12));
            meowBubbleRef.current.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }

          if (catHitBtnRef.current) {
            const boxSize = Math.max(92, Math.round(catScale * 220));
            const btnX = Math.max(boxSize * 0.35, Math.min(width - boxSize * 0.35, screenX));
            const btnY = Math.max(boxSize * 0.35, Math.min(height - boxSize * 0.35, screenY + boxSize * 0.24));
            catHitBtnRef.current.style.width = `${boxSize}px`;
            catHitBtnRef.current.style.height = `${boxSize}px`;
            catHitBtnRef.current.style.transform = `translate3d(${btnX.toFixed(1)}px, ${btnY.toFixed(1)}px, 0) translate(-50%, -50%)`;
          }
        }
      }

      if (sectionInView || !rig) {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 40);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      observer.disconnect();
      window.removeEventListener('scroll', handleScrollOrResize);
      window.removeEventListener('resize', handleScrollOrResize);

      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();

      if (rig) {
        rig.disposables.geometries.forEach((g) => g.dispose());
        rig.disposables.materials.forEach((m) => m.dispose());
        rig.disposables.textures.forEach((t) => t.dispose());
      }

      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [sectionRef, targetSelector]);

  const handleCatTrigger = () => {
    // Allow triggering in BOTH walk_in AND sitting phases (ignore once already fleeing or exited)
    if (
      !catVisible ||
      triggeredAtRef.current !== null ||
      currentPhaseRef.current === 'exited'
    ) {
      return;
    }

    unlockCatAudio();
    playCatMeow(0.22);

    runStartFloorRef.current.copy(currentFloorRef.current);
    triggerSitFactorRef.current = currentSitRef.current;
    triggeredAtRef.current = activeElapsedRef.current;
    lastBubbleVisibleRef.current = true;
    setCatPhase('startle_meow');
    setMeowVisible(true);
  };

  const canInteract = catVisible && catPhase !== 'run_exit' && catPhase !== 'exited';

  return (
    <div
      data-testid="persian-cat-stage"
      data-phase={catPhase}
      data-visible={String(catVisible)}
      data-meow={String(meowVisible)}
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none"
    >
      <div ref={mountRef} className="pointer-events-none h-full w-full" />

      {/* Floating Meow callout synced above projected 3D cat head (solid obsidian surface, no backdrop-blur) */}
      <div
        ref={meowBubbleRef}
        aria-live="polite"
        className={`pointer-events-none absolute left-0 top-0 rounded-full border border-[#F4D57B]/85 bg-[#121216] px-3 py-1 text-xs md:text-sm font-semibold tracking-wide text-[#F4D57B] shadow-[0_10px_22px_-6px_rgba(0,0,0,0.92)] transition-opacity duration-150 ${
          catVisible && meowVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        Meow~
      </div>

      {/* Accessible hit button tracking the 3D cat during BOTH walking and sitting */}
      <button
        ref={catHitBtnRef}
        type="button"
        onClick={handleCatTrigger}
        disabled={!canInteract}
        aria-hidden={!canInteract}
        tabIndex={canInteract ? 0 : -1}
        aria-label="Pet Persian cat"
        className={`absolute left-0 top-0 touch-manipulation rounded-full bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F4D57B]/70 ${
          canInteract ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
        }`}
      />
    </div>
  );
};
