'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HQ_POS, sampleRoute, sumStock } from '@/lib/sim/catalog';
import type { GameState } from '@/lib/sim/types';
import {
  buildEnvironmentScenery,
  buildRenovationSite,
  buildSupplierYard,
  buildVehicleMesh,
  buildVirdelWarehouse,
  buildWorkerMesh,
  SiteVisualHandle,
  syncSiteMaterials,
  updateSiteVisual,
  VehicleHandle,
  WarehouseHandle,
  WorkerHandle,
} from './builders';
import { createWorldMaterials } from './textures';

export type WorldSelection =
  | { kind: 'site'; id: string }
  | { kind: 'supplier'; id: string }
  | { kind: 'hq'; id: 'hq' }
  | null;

interface ConstructionWorld3DProps {
  gameState: GameState;
  selected: WorldSelection;
  focusTarget: { x: number; z: number; nonce: number } | null;
  onSelect: (sel: WorldSelection) => void;
}

interface ProjectedPin {
  id: string;
  kind: 'site' | 'supplier' | 'hq';
  label: string;
  sublabel: string;
  x: number;
  y: number;
  visible: boolean;
  tone: 'neutral' | 'active' | 'blocked' | 'completed' | 'hq' | 'supplier';
}

const _projVec = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _panDelta = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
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

export default function ConstructionWorld3D({
  gameState,
  selected,
  focusTarget,
  onSelect,
}: ConstructionWorld3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<GameState>(gameState);
  const selectedRef = useRef<WorldSelection>(selected);
  const onSelectRef = useRef(onSelect);
  const focusReqRef = useRef<{ x: number; z: number; nonce: number } | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [pins, setPins] = useState<ProjectedPin[]>([]);

  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (focusTarget) {
      focusReqRef.current = focusTarget;
    }
  }, [focusTarget]);

  // Mount Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfdde8);
    scene.fog = new THREE.Fog(0xcfdde8, 86, 195);

    const camera = new THREE.PerspectiveCamera(30, width / height, 1, 260);
    camera.position.set(28, 36, 46);
    camera.lookAt(1, 0, -1);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      queueMicrotask(() => setContextLost(true));
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'virdel-3d-canvas');
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xaad0f0, 0x5c6d4d, 0.92);
    hemiLight.position.set(0, 45, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1db, 2.05);
    sunLight.position.set(34, 48, 28);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 125;
    const d = 44;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xcbe2f8, 0.45);
    rimLight.position.set(-34, 22, -26);
    scene.add(rimLight);

    const controls = new MapControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = false;
    controls.minDistance = 22;
    controls.maxDistance = 95;
    controls.minPolarAngle = Math.PI / 6;
    controls.maxPolarAngle = Math.PI / 2.45;
    controls.target.set(1, 0, -1);

    const mats = createWorldMaterials(renderer);
    const env = buildEnvironmentScenery(scene, mats);

    const warehouse: WarehouseHandle = buildVirdelWarehouse(mats);
    scene.add(warehouse.root);

    const supplierHandles = new Map<
      string,
      { root: THREE.Group; hitBox: THREE.Mesh; selectionRing: THREE.Mesh }
    >();
    const interactables: THREE.Object3D[] = [warehouse.hitBox];

    for (const sup of stateRef.current.suppliers) {
      const h = buildSupplierYard(sup, mats);
      scene.add(h.root);
      supplierHandles.set(sup.id, h);
      interactables.push(h.hitBox);
    }

    const siteHandles = new Map<string, SiteVisualHandle>();
    const lastSiteVisualKey = new Map<string, string>();
    for (const site of stateRef.current.sites) {
      const h = buildRenovationSite(site, mats);
      syncSiteMaterials(h, site, mats);
      scene.add(h.root);
      siteHandles.set(site.id, h);
      interactables.push(h.hitBox);
    }

    const vehicleHandles = new Map<string, VehicleHandle>();
    const workerHandles = new Map<string, WorkerHandle>();
    const workerAnimPositions = new Map<string, { x: number; z: number }>();

    const PARTICLE_COUNT = 36;
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xf4dca4,
      roughness: 0.7,
      transparent: true,
      opacity: 0.72,
    });
    const particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    particleMesh.frustumCulled = false;
    scene.add(particleMesh);
    const pDummy = new THREE.Object3D();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let scriptedFocusActive = false;
    let lastHandledFocusNonce = -1;
    let wasTitlePhase = stateRef.current.phase === 'title';

    controls.addEventListener('start', () => {
      scriptedFocusActive = false;
    });

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData as WorldSelection;
        if (data && data.kind) {
          onSelectRef.current(data);
        }
      } else {
        onSelectRef.current(null);
      }
    };

    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      const now = performance.now();
      if (now - lastHoverCheck < 75) return;
      lastHoverCheck = now;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const keysHeld = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      keysHeld.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysHeld.delete(e.code);
    };
    const clearKeys = () => keysHeld.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cw = Math.max(entry.contentRect.width, 320);
        const ch = Math.max(entry.contentRect.height, 240);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
      }
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastPinSync = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function syncDynamicEntities(dt: number, st: GameState) {
      warehouse.level2Wing.visible = st.warehouseLevel >= 2;
      warehouse.level3Wing.visible = st.warehouseLevel >= 3;
      const whTotal = sumStock(st.warehouseStock);
      warehouse.stockPallets.children.forEach((p, idx) => {
        p.visible = whTotal >= (idx + 1) * 2;
      });
      warehouse.selectionRing.visible = selectedRef.current?.kind === 'hq';

      for (const sup of st.suppliers) {
        const sh = supplierHandles.get(sup.id);
        if (sh) {
          sh.selectionRing.visible =
            selectedRef.current?.kind === 'supplier' && selectedRef.current.id === sup.id;
        }
      }

      for (const site of st.sites) {
        const handle = siteHandles.get(site.id);
        if (!handle) continue;
        const matKey = `${site.status}:${site.progress >= 45 ? 1 : 0}:${site.progress >= 60 ? 1 : 0}:${
          site.progress >= 72 ? 1 : 0
        }`;
        if (lastSiteVisualKey.get(site.id) !== matKey) {
          syncSiteMaterials(handle, site, mats);
          lastSiteVisualKey.set(site.id, matKey);
        }
        const hasEquip = st.equipment.some((e) => e.assignedSiteId === site.id && !e.broken);
        const isSel = selectedRef.current?.kind === 'site' && selectedRef.current.id === site.id;
        updateSiteVisual(handle, site, hasEquip, isSel, elapsed);
      }

      for (const veh of st.vehicles) {
        let vh = vehicleHandles.get(veh.id);
        if (!vh) {
          vh = buildVehicleMesh(veh.type, mats);
          vh.root.position.set(veh.currentPos.x, 0, veh.currentPos.z);
          scene.add(vh.root);
          vehicleHandles.set(veh.id, vh);
        }

        const dampK = 1 - Math.exp(-8 * dt);
        if (st.phase === 'title' && veh.id === 'veh-van-1') {
          const t = (elapsed * 0.055) % 1;
          const titleRoute = [
            { x: -11, z: 4 },
            { x: 18, z: 4 },
            { x: 18, z: -9 },
            { x: -11, z: -9 },
            { x: -11, z: 4 },
          ];
          const s = sampleRoute(titleRoute, t);
          vh.root.position.set(s.pos.x, 0, s.pos.z);
          vh.root.rotation.y = s.heading;
          vh.cargoGroup.visible = true;
          vh.wheels.forEach((w) => {
            w.rotation.x += dt * 4.5;
          });
        } else {
          vh.root.position.x += (veh.currentPos.x - vh.root.position.x) * dampK;
          vh.root.position.z += (veh.currentPos.z - vh.root.position.z) * dampK;
          if (veh.status !== 'parked' && veh.route.length >= 2) {
            const sampled = sampleRoute(veh.route, veh.routeProgress);
            vh.root.rotation.y = sampled.heading;
            vh.wheels.forEach((w) => {
              w.rotation.x += dt * 7;
            });
          } else {
            vh.root.rotation.y = 0;
          }
          vh.cargoGroup.visible = sumStock(veh.cargo) > 0;
        }
      }

      st.workers.forEach((w, idx) => {
        let wh = workerHandles.get(w.id);
        if (!wh) {
          wh = buildWorkerMesh(w.specialty, mats);
          const initX = HQ_POS.x - 1.5 + idx * 1.1;
          const initZ = HQ_POS.z + 3.6;
          wh.root.position.set(initX, 0, initZ);
          workerAnimPositions.set(w.id, { x: initX, z: initZ });
          scene.add(wh.root);
          workerHandles.set(w.id, wh);
        }

        if (w.status === 'absent') {
          wh.root.visible = false;
          return;
        }
        wh.root.visible = true;

        let gx = HQ_POS.x - 2.0 + (idx % 4) * 1.25;
        let gz = HQ_POS.z + 3.5 + Math.floor(idx / 4) * 1.1;

        if (w.assignedSiteId) {
          const site = st.sites.find((s) => s.id === w.assignedSiteId);
          if (site) {
            const angle = idx * 1.65 + 0.6;
            gx = site.worldPos.x + Math.cos(angle) * 3.1;
            gz = site.worldPos.z + Math.sin(angle) * 2.9;
          }
        }

        const cur = workerAnimPositions.get(w.id) || { x: gx, z: gz };
        const dx = gx - cur.x;
        const dz = gz - cur.z;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.15) {
          const speed = Math.min(dist, 9.5 * dt);
          cur.x += (dx / dist) * speed;
          cur.z += (dz / dist) * speed;
          wh.root.position.set(cur.x, 0, cur.z);
          wh.root.rotation.y = Math.atan2(dx, dz);
          const swing = Math.sin(elapsed * 11 + idx) * 0.55;
          wh.leftLeg.rotation.x = swing;
          wh.rightLeg.rotation.x = -swing;
          wh.rightArm.rotation.x = -swing * 0.6;
        } else {
          cur.x = gx;
          cur.z = gz;
          wh.root.position.set(cur.x, 0, cur.z);
          wh.leftLeg.rotation.x = 0;
          wh.rightLeg.rotation.x = 0;
          if (w.assignedSiteId) {
            const site = st.sites.find((s) => s.id === w.assignedSiteId);
            if (site) {
              wh.root.rotation.y = Math.atan2(site.worldPos.x - cur.x, site.worldPos.z - cur.z);
            }
            wh.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 7.5 + idx * 1.7) * 0.55;
            wh.body.position.y = Math.abs(Math.sin(elapsed * 7.5 + idx)) * 0.04;
          } else {
            wh.rightArm.rotation.x = Math.sin(elapsed * 1.6 + idx) * 0.08;
            wh.body.position.y = 0;
          }
        }
        workerAnimPositions.set(w.id, cur);
      });

      const activeWorkingSites = st.sites.filter(
        (s) => s.status === 'active' && s.blockedReason === null
      );
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        if (activeWorkingSites.length === 0) {
          pDummy.scale.set(0, 0, 0);
          pDummy.updateMatrix();
          particleMesh.setMatrixAt(i, pDummy.matrix);
          continue;
        }
        const site = activeWorkingSites[i % activeWorkingSites.length];
        const phase = (elapsed * 0.95 + i * 0.31) % 1;
        const angle = i * 2.1;
        const px = site.worldPos.x + Math.cos(angle) * (1.4 + phase * 1.1);
        const pz = site.worldPos.z + Math.sin(angle) * (1.4 + phase * 1.1);
        const py = 1.0 + phase * 3.8;
        const sc = Math.sin(phase * Math.PI) * 0.85;
        pDummy.position.set(px, py, pz);
        pDummy.scale.set(sc, sc, sc);
        pDummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        pDummy.updateMatrix();
        particleMesh.setMatrixAt(i, pDummy.matrix);
      }
      particleMesh.instanceMatrix.needsUpdate = true;
    }

    function updateCameraAndPins(dt: number, st: GameState) {
      if (st.phase === 'title') {
        wasTitlePhase = true;
        const angle = 0.58 + Math.sin(elapsed * 0.14) * 0.22;
        const radius = 44;
        camera.position.set(Math.sin(angle) * radius + 4, 28, Math.cos(angle) * radius + 4);
        controls.target.set(-5, 1, 0);
        camera.lookAt(controls.target);
        return;
      }

      if (wasTitlePhase) {
        wasTitlePhase = false;
        scriptedFocusActive = true;
        _targetGoal.set(1, 0, -1);
        _camGoal.set(28, 36, 46);
      }

      if (focusReqRef.current && focusReqRef.current.nonce !== lastHandledFocusNonce) {
        lastHandledFocusNonce = focusReqRef.current.nonce;
        scriptedFocusActive = true;
        _targetGoal.set(focusReqRef.current.x, 0, focusReqRef.current.z);
        _camGoal.set(focusReqRef.current.x + 22, 27, focusReqRef.current.z + 28);
      }

      if (scriptedFocusActive) {
        const alpha = 1 - Math.exp(-5.5 * dt);
        controls.target.lerp(_targetGoal, alpha);
        camera.position.lerp(_camGoal, alpha);
        if (
          controls.target.distanceTo(_targetGoal) < 0.15 &&
          camera.position.distanceTo(_camGoal) < 0.25
        ) {
          scriptedFocusActive = false;
        }
      }

      if (keysHeld.size > 0 && st.phase === 'playing') {
        scriptedFocusActive = false;
        camera.getWorldDirection(_forward);
        _forward.y = 0;
        _forward.normalize();
        _right.crossVectors(_forward, camera.up).normalize();
        _panDelta.set(0, 0, 0);
        const panSpeed = 24 * dt;
        if (keysHeld.has('KeyW') || keysHeld.has('ArrowUp')) _panDelta.addScaledVector(_forward, panSpeed);
        if (keysHeld.has('KeyS') || keysHeld.has('ArrowDown')) _panDelta.addScaledVector(_forward, -panSpeed);
        if (keysHeld.has('KeyD') || keysHeld.has('ArrowRight')) _panDelta.addScaledVector(_right, panSpeed);
        if (keysHeld.has('KeyA') || keysHeld.has('ArrowLeft')) _panDelta.addScaledVector(_right, -panSpeed);
        if (_panDelta.lengthSq() > 0) {
          controls.target.add(_panDelta);
          camera.position.add(_panDelta);
          controls.target.x = THREE.MathUtils.clamp(controls.target.x, -34, 34);
          controls.target.z = THREE.MathUtils.clamp(controls.target.z, -28, 28);
        }
      }

      controls.update();

      const now = performance.now();
      if (now - lastPinSync > 160 && st.phase === 'playing') {
        lastPinSync = now;
        const cw = container ? container.clientWidth : 1280;
        const ch = container ? container.clientHeight : 720;
        const nextPins: ProjectedPin[] = [];

        const projectPoint = (x: number, y: number, z: number) => {
          _projVec.set(x, y, z).project(camera);
          const inFrustum = _projVec.z >= -1 && _projVec.z <= 1;
          const sx = (_projVec.x * 0.5 + 0.5) * cw;
          const sy = (-_projVec.y * 0.5 + 0.5) * ch;
          const onScreen = inFrustum && sx > 44 && sx < cw - 44 && sy > 76 && sy < ch - 110;
          return { x: Math.round(sx), y: Math.round(sy), visible: onScreen };
        };

        const hqP = projectPoint(HQ_POS.x - 0.5, 5.8, HQ_POS.z);
        nextPins.push({
          id: 'hq',
          kind: 'hq',
          label: 'Dépôt Virdel',
          sublabel: `Niv. ${st.warehouseLevel} · Stock ${sumStock(st.warehouseStock)}/${st.warehouseCapacity}`,
          ...hqP,
          tone: 'hq',
        });

        for (const sup of st.suppliers) {
          const sp = projectPoint(sup.worldPos.x, 5.4, sup.worldPos.z);
          nextPins.push({
            id: sup.id,
            kind: 'supplier',
            label: sup.name,
            sublabel: sup.delayDaysRemaining > 0 ? `Retard ${sup.delayDaysRemaining}j` : 'Fournisseur',
            ...sp,
            tone: 'supplier',
          });
        }

        for (const site of st.sites) {
          const sp = projectPoint(site.worldPos.x, 8.2, site.worldPos.z);
          const tone: ProjectedPin['tone'] =
            site.status === 'completed'
              ? 'completed'
              : site.status === 'active'
                ? site.blockedReason
                  ? 'blocked'
                  : 'active'
                : 'neutral';
          const sublabel =
            site.status === 'completed'
              ? site.finalInvoiced
                ? 'Livré · Facturé'
                : 'Terminé · À facturer'
              : site.status === 'active'
                ? site.blockedReason
                  ? `${site.progress}% · Bloqué`
                  : `${site.progress}% · En cours`
                : `Appel d’offres · ${Math.round(site.marketBudget / 1000)}k €`;
          nextPins.push({
            id: site.id,
            kind: 'site',
            label: site.name,
            sublabel,
            ...sp,
            tone,
          });
        }

        setPins(nextPins);
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      elapsed += dt;

      const st = stateRef.current;
      const dayT = Math.max(0, Math.min(1, (st.hour - 8) / 9));
      sunLight.position.set(36 - dayT * 28, 42 + Math.sin(dayT * Math.PI) * 14, 24 + dayT * 10);

      env.waterMesh.position.y = 0.04 + Math.sin(elapsed * 1.4) * 0.015;

      syncDynamicEntities(dt, st);
      updateCameraAndPins(dt, st);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);

      controls.dispose();
      env.dispose();
      pGeo.dispose();
      pMat.dispose();
      mats.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#D5E3EE]">
      <div ref={mountRef} className="w-full h-full" />

      {gameState.phase === 'playing' && !contextLost && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {pins.map((pin) => {
            if (!pin.visible) return null;
            const isSel = selected?.id === pin.id;
            const accentClass =
              pin.tone === 'active'
                ? 'bg-[#161D26]/92 text-[#F5F2EB] border-[#E69F24]'
                : pin.tone === 'blocked'
                  ? 'bg-[#361614]/94 text-[#FDEAE8] border-[#E05344]'
                  : pin.tone === 'completed'
                    ? 'bg-[#122D21]/92 text-[#E8F8EF] border-[#38A86C]'
                    : pin.tone === 'hq'
                      ? 'bg-[#1A2535]/92 text-[#F5F2EB] border-[#E69F24]'
                      : pin.tone === 'supplier'
                        ? 'bg-[#202731]/90 text-[#E5ECF2] border-[#66829E]'
                        : 'bg-[#18202A]/88 text-[#ECEAE2] border-[#516070]';

            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => onSelect({ kind: pin.kind, id: pin.id } as WorldSelection)}
                style={{
                  transform: `translate3d(${pin.x}px, ${pin.y}px, 0) translate(-50%, -100%)`,
                }}
                className={`pointer-events-auto absolute top-0 left-0 px-2.5 py-1 rounded-md border text-left shadow-md transition-colors whitespace-nowrap ${accentClass} ${
                  isSel ? 'ring-2 ring-[#E69F24]' : 'hover:border-[#E69F24]'
                }`}
              >
                <div className="text-[11px] font-semibold leading-tight tracking-tight">
                  {pin.label}
                </div>
                <div className="text-[10px] opacity-85 font-mono tabular-nums leading-tight">
                  {pin.sublabel}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#18202A] text-[#F4F1EA] p-6">
          <div className="max-w-md text-center space-y-2">
            <h2 className="text-lg font-semibold">Contexte 3D WebGL indisponible</h2>
            <p className="text-sm text-[#B8C1CC]">
              Le rendu 3D est temporairement suspendu, mais toutes les commandes de gestion restent
              accessibles via la barre inférieure.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
