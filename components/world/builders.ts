import * as THREE from 'three';
import { HQ_POS, sumStock } from '@/lib/sim/catalog';
import type { ProjectSite, Supplier, VehicleType, WorkerSpecialty } from '@/lib/sim/types';
import type { WorldMaterials } from './textures';

export interface SiteVisualHandle {
  root: THREE.Group;
  hitBox: THREE.Mesh;
  wallMeshes: THREE.Mesh[];
  roofMeshes: THREE.Mesh[];
  windowMeshes: THREE.Mesh[];
  scaffoldingGroup: THREE.Group;
  fenceGroup: THREE.Group;
  palletGroup: THREE.Group;
  equipmentProp: THREE.Group;
  completedDecor: THREE.Group;
  alertBeacon: THREE.Group;
  selectionRing: THREE.Mesh;
  hoistArm: THREE.Object3D | null;
}

export interface WarehouseHandle {
  root: THREE.Group;
  hitBox: THREE.Mesh;
  level2Wing: THREE.Group;
  level3Wing: THREE.Group;
  stockPallets: THREE.Group;
  selectionRing: THREE.Mesh;
}

export interface VehicleHandle {
  root: THREE.Group;
  cargoGroup: THREE.Group;
  wheels: THREE.Mesh[];
}

export interface WorkerHandle {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArm: THREE.Mesh;
  body: THREE.Group;
}

function addShadowDisc(parent: THREE.Group, radius: number, mats: WorldMaterials): void {
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mats.contactShadow);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.025;
  parent.add(disc);
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.material !== undefined) {
        m.castShadow = cast;
        m.receiveShadow = receive;
      }
    }
  });
}

function createSelectionRing(radius: number, color = 0xe69f24): THREE.Mesh {
  const ringGeo = new THREE.RingGeometry(radius - 0.25, radius, 36);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  ring.visible = false;
  return ring;
}

/**
 * Builds the extended Belgian landscape, Meuse canal, roads, sidewalks, bridge, and instanced trees.
 */
export function buildEnvironmentScenery(scene: THREE.Scene, mats: WorldMaterials): {
  waterMesh: THREE.Mesh;
  dispose: () => void;
} {
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  const envGroup = new THREE.Group();
  envGroup.name = 'EnvironmentScenery';

  const groundGeo = new THREE.PlaneGeometry(210, 210);
  disposables.push(groundGeo);
  const ground = new THREE.Mesh(groundGeo, mats.grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  envGroup.add(ground);

  // Subtle surrounding rolling hills on outer perimeter fading into horizon fog
  const hillGeo = new THREE.CylinderGeometry(18, 32, 6.5, 16);
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x7b9360, roughness: 0.95 });
  disposables.push(hillGeo, hillMat);
  const hillPositions: [number, number, number, number][] = [
    [-54, -46, 1.3, 1.0],
    [-12, -56, 1.5, 1.2],
    [34, -52, 1.4, 1.1],
    [60, -24, 1.2, 0.9],
    [-62, -4, 1.1, 0.85],
    [62, 16, 1.1, 0.9],
  ];
  for (const [hx, hz, sx, sy] of hillPositions) {
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(hx, 1.8 * sy, hz);
    hill.scale.set(sx, sy, sx * 0.85);
    hill.receiveShadow = true;
    envGroup.add(hill);
  }

  // Meuse river along southern border
  const riverBedGeo = new THREE.PlaneGeometry(210, 18);
  const waterMesh = new THREE.Mesh(riverBedGeo, mats.water);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, 0.04, 28);
  disposables.push(riverBedGeo);
  envGroup.add(waterMesh);

  // Stone quay embankment wall
  const quayGeo = new THREE.BoxGeometry(110, 0.9, 1.4);
  disposables.push(quayGeo);
  const quay = new THREE.Mesh(quayGeo, mats.limestone);
  quay.position.set(0, 0.45, 19.3);
  quay.castShadow = true;
  quay.receiveShadow = true;
  envGroup.add(quay);

  // Arched stone bridge over the river at x = 4
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(4, 0, 28);
  const deckGeo = new THREE.BoxGeometry(5.6, 0.45, 19.5);
  const parapetGeo = new THREE.BoxGeometry(0.35, 0.75, 19.5);
  const pierGeo = new THREE.BoxGeometry(5.4, 1.2, 1.4);
  disposables.push(deckGeo, parapetGeo, pierGeo);
  const deck = new THREE.Mesh(deckGeo, mats.road);
  deck.position.y = 0.85;
  bridgeGroup.add(deck);
  for (const sx of [-2.6, 2.6]) {
    const parapet = new THREE.Mesh(parapetGeo, mats.limestone);
    parapet.position.set(sx, 1.3, 0);
    bridgeGroup.add(parapet);
  }
  for (const pz of [-5.5, 5.5]) {
    const pier = new THREE.Mesh(pierGeo, mats.concrete);
    pier.position.set(0, 0.4, pz);
    bridgeGroup.add(pier);
  }
  enableShadows(bridgeGroup, true, true);
  envGroup.add(bridgeGroup);

  // Road network (elevated to y = 0.04 to eliminate Z-fighting)
  const addRoad = (x: number, z: number, w: number, l: number, rotate90 = false) => {
    const g = new THREE.BoxGeometry(w, 0.08, l);
    disposables.push(g);
    const m = new THREE.Mesh(g, mats.road);
    m.position.set(x, 0.04, z);
    if (rotate90) m.rotation.y = Math.PI / 2;
    m.receiveShadow = true;
    envGroup.add(m);
  };

  addRoad(0, 4, 4.2, 62, true);
  addRoad(0, -9, 4.0, 62, true);
  addRoad(-11, -2, 3.8, 34, false);
  addRoad(4, 2, 4.0, 36, false);
  addRoad(22, -3, 3.6, 28, false);
  addRoad(-18, 7, 3.4, 7.5, false);

  const plazaGeo = new THREE.BoxGeometry(28, 0.05, 11);
  disposables.push(plazaGeo);
  const centralPlaza = new THREE.Mesh(plazaGeo, mats.sidewalk);
  centralPlaza.position.set(3, 0.025, -2.5);
  centralPlaza.receiveShadow = true;
  envGroup.add(centralPlaza);

  // Instanced European Trees
  const treeCoords: [number, number][] = [
    [-28, 15], [-26, 2], [-30, -8], [-28, -20], [-14, -22], [-5, -22],
    [12, -22], [28, -22], [30, -6], [30, 8], [26, 16], [6, 17],
    [-12, 16.5], [-22, 16.5], [-16, -2], [16, -6], [19, 4], [-34, 8],
    [-35, -16], [35, -14], [35, 2], [33, 15], [-8, -26], [18, -25],
    [-24, -26], [26, -26], [-32, 22], [28, 22], [-2, 17.5], [22, 16.5],
    [-19, -22], [8, -23], [38, -22], [-38, -2],
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.5, 7);
  trunkGeo.translate(0, 0.75, 0);
  const crownGeo = new THREE.ConeGeometry(1.15, 2.7, 8);
  crownGeo.translate(0, 2.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f39, roughness: 0.92 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  disposables.push(trunkGeo, crownGeo, trunkMat, crownMat);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const greens = [0x4c7142, 0x577c48, 0x3f6339, 0x648651];

  treeCoords.forEach(([tx, tz], idx) => {
    const scale = 0.86 + ((idx * 17) % 30) * 0.01;
    dummy.position.set(tx, 0, tz);
    dummy.rotation.y = (idx * 1.1) % (Math.PI * 2);
    dummy.scale.set(scale, scale * (0.94 + (idx % 4) * 0.06), scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);
    col.setHex(greens[idx % greens.length]);
    crowns.setColorAt(idx, col);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  envGroup.add(trunks, crowns);

  // Decorative perimeter Belgian townhouses for neighborhood depth
  const bgHouseCoords: [number, number, number][] = [
    [-31, -2, 0],
    [-31, 10, Math.PI / 2],
    [32, -1, -Math.PI / 2],
    [32, 11, -Math.PI / 2],
    [-10, -24, 0],
    [13, -24, 0],
  ];
  const bgBodyGeo = new THREE.BoxGeometry(4.2, 3.4, 3.6);
  const bgRoofGeo = new THREE.ConeGeometry(3.2, 1.8, 4);
  disposables.push(bgBodyGeo, bgRoofGeo);
  for (const [bx, bz, rot] of bgHouseCoords) {
    const g = new THREE.Group();
    g.position.set(bx, 0, bz);
    g.rotation.y = rot;
    const body = new THREE.Mesh(bgBodyGeo, mats.plasterCream);
    body.position.y = 1.7;
    const roof = new THREE.Mesh(bgRoofGeo, mats.slateRoof);
    roof.position.y = 4.3;
    roof.rotation.y = Math.PI / 4;
    g.add(body, roof);
    enableShadows(g, true, true);
    envGroup.add(g);
  }

  // Streetlamps along main avenue
  const lampPostGeo = new THREE.CylinderGeometry(0.06, 0.08, 3.0, 6);
  const lampHeadGeo = new THREE.BoxGeometry(0.35, 0.14, 0.22);
  disposables.push(lampPostGeo, lampHeadGeo);
  for (const lx of [-15, -6, 1, 9, 17]) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, 6.2);
    const post = new THREE.Mesh(lampPostGeo, mats.darkSteel);
    post.position.y = 1.5;
    const head = new THREE.Mesh(lampHeadGeo, mats.glassLit);
    head.position.set(0, 3.0, -0.25);
    lamp.add(post, head);
    envGroup.add(lamp);
  }

  scene.add(envGroup);
  return {
    waterMesh,
    dispose: () => {
      scene.remove(envGroup);
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Builds the Virdel HQ Warehouse (composite depot expanding visually at levels 2 & 3).
 */
export function buildVirdelWarehouse(mats: WorldMaterials): WarehouseHandle {
  const root = new THREE.Group();
  root.position.set(HQ_POS.x, 0, HQ_POS.z);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.14, 9.2), mats.concrete);
  slab.position.set(0.8, 0.07, 0.5);
  root.add(slab);

  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 5.2), mats.brickFresh);
  mainWall.position.set(-1.1, 1.67, -0.8);
  root.add(mainWall);

  const roofL = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.18, 3.1), mats.corrugatedMetal);
  roofL.position.set(-1.1, 3.7, -2.0);
  roofL.rotation.x = -0.34;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.18, 3.1), mats.corrugatedMetal);
  roofR.position.set(-1.1, 3.7, 0.4);
  roofR.rotation.x = 0.34;
  root.add(roofL, roofR);

  for (const dx of [-2.4, 0.2]) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.2, 0.15), mats.virdelAmber);
    bay.position.set(dx, 1.18, 1.82);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.38, 0.12), mats.darkSteel);
    frame.position.set(dx, 1.24, 1.79);
    root.add(frame, bay);
  }

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 0.18), mats.virdelNavy);
  signBoard.position.set(-1.1, 3.05, 1.9);
  const signAccent = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.16, 0.22), mats.virdelAmber);
  signAccent.position.set(-1.1, 2.84, 1.92);
  root.add(signBoard, signAccent);

  for (let fx = -4.6; fx <= 6.2; fx += 2.7) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), mats.darkSteel);
    post.position.set(fx, 0.57, -3.9);
    root.add(post);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.12, 0.08), mats.scaffoldSteel);
  backRail.position.set(0.8, 0.88, -3.9);
  root.add(backRail);

  const level2Wing = new THREE.Group();
  const wing2Wall = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.7, 4.0), mats.corrugatedMetal);
  wing2Wall.position.set(4.1, 1.42, -1.3);
  const wing2Roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 4.4), mats.virdelNavy);
  wing2Roof.position.set(4.1, 2.85, -1.3);
  level2Wing.add(wing2Wall, wing2Roof);
  level2Wing.visible = false;
  root.add(level2Wing);

  const level3Wing = new THREE.Group();
  const officeBox = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.9, 3.2), mats.limestone);
  officeBox.position.set(-1.1, 4.6, -0.8);
  const officeGlass = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.0, 3.3), mats.glassLit);
  officeGlass.position.set(-1.1, 4.65, -0.8);
  const officeRoof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.2, 3.6), mats.darkSteel);
  officeRoof.position.set(-1.1, 5.6, -0.8);
  level3Wing.add(officeBox, officeGlass, officeRoof);
  level3Wing.visible = false;
  root.add(level3Wing);

  const stockPallets = new THREE.Group();
  stockPallets.position.set(-3.8, 0.14, 3.2);
  const stackPositions: [number, number, THREE.Material][] = [
    [0, 0, mats.brickFresh],
    [1.2, 0, mats.timber],
    [2.4, 0, mats.concrete],
    [0, 1.1, mats.virdelAmber],
    [1.2, 1.1, mats.slateRoof],
    [2.4, 1.1, mats.virdelNavy],
  ];
  stackPositions.forEach(([px, pz, mat]) => {
    const p = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.85), mats.timber);
    base.position.y = 0.06;
    const load = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.62, 0.72), mat);
    load.position.y = 0.43;
    p.add(base, load);
    p.position.set(px, 0, pz);
    stockPallets.add(p);
  });
  root.add(stockPallets);

  const selectionRing = createSelectionRing(6.8, 0xe69f24);
  root.add(selectionRing);

  enableShadows(root, true, true);
  selectionRing.castShadow = false;

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 5.2, 9.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0.8, 2.6, 0.5);
  hitBox.userData = { kind: 'hq', id: 'hq' };
  root.add(hitBox);

  return { root, hitBox, level2Wing, level3Wing, stockPallets, selectionRing };
}

/**
 * Builds a composite Material Supplier depot (BricoMat or TechniPro).
 */
export function buildSupplierYard(supplier: Supplier, mats: WorldMaterials): {
  root: THREE.Group;
  hitBox: THREE.Mesh;
  selectionRing: THREE.Mesh;
} {
  const root = new THREE.Group();
  root.position.set(supplier.worldPos.x, 0, supplier.worldPos.z);
  const isBricomat = supplier.id === 'sup-bricomat';

  const pad = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.14, 8.2), mats.concrete);
  pad.position.y = 0.07;
  root.add(pad);

  const hall = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 3.4, 4.4),
    isBricomat ? mats.corrugatedMetal : mats.virdelNavy
  );
  hall.position.set(-1.6, 1.77, -1.2);
  root.add(hall);

  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(6.0, 0.52, 4.6),
    isBricomat ? mats.safetyOrange : mats.virdelAmber
  );
  fascia.position.set(-1.6, 3.6, -1.2);
  root.add(fascia);

  const bay = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 0.18), mats.darkSteel);
  bay.position.set(-1.6, 1.18, 1.05);
  root.add(bay);

  if (isBricomat) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 4.8, 14), mats.limestone);
    silo.position.set(3.2, 2.5, -1.5);
    const siloCap = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.9, 14), mats.darkSteel);
    siloCap.position.set(3.2, 5.3, -1.5);
    root.add(silo, siloCap);

    for (let i = 0; i < 3; i++) {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 1.1), mats.brickFresh);
      stack.position.set(1.8 + i * 1.35, 0.62, 2.0);
      root.add(stack);
    }
  } else {
    for (const gx of [1.8, 4.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.24), mats.virdelAmber);
      leg.position.set(gx, 2.27, -1.2);
      root.add(leg);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 0.34), mats.virdelAmber);
    beam.position.set(3.1, 4.45, -1.2);
    root.add(beam);

    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.85, 1.0),
        i === 0 ? mats.slateRoof : i === 1 ? mats.virdelAmber : mats.timber
      );
      crate.position.set(1.8 + i * 1.35, 0.56, 2.1);
      root.add(crate);
    }
  }

  const selectionRing = createSelectionRing(6.1, isBricomat ? 0xe86424 : 0x3e84a8);
  root.add(selectionRing);
  enableShadows(root, true, true);
  selectionRing.castShadow = false;

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 5.4, 8.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 2.7;
  hitBox.userData = { kind: 'supplier', id: supplier.id };
  root.add(hitBox);

  return { root, hitBox, selectionRing };
}

/**
 * Builds a composite Belgian renovation building with distinct architecture and dynamic evolution layers.
 */
export function buildRenovationSite(site: ProjectSite, mats: WorldMaterials): SiteVisualHandle {
  const root = new THREE.Group();
  root.position.set(site.worldPos.x, 0, site.worldPos.z);

  const wallMeshes: THREE.Mesh[] = [];
  const roofMeshes: THREE.Mesh[] = [];
  const windowMeshes: THREE.Mesh[] = [];

  const dims: Record<ProjectSite['buildingStyle'], { w: number; h: number; d: number; roofH: number }> = {
    townhouse: { w: 4.8, h: 5.4, d: 4.2, roofH: 2.0 },
    bakery: { w: 5.6, h: 3.8, d: 4.4, roofH: 1.7 },
    villa: { w: 6.4, h: 4.2, d: 5.0, roofH: 1.6 },
    warehouse: { w: 7.4, h: 4.6, d: 5.4, roofH: 1.9 },
    heritage: { w: 6.6, h: 6.8, d: 5.0, roofH: 2.4 },
  };
  const { w, h, d, roofH } = dims[site.buildingStyle];

  const pad = new THREE.Mesh(new THREE.BoxGeometry(w + 3.6, 0.12, d + 3.6), mats.sidewalk);
  pad.position.y = 0.06;
  root.add(pad);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.45, d + 0.3), mats.limestone);
  plinth.position.y = 0.34;
  root.add(plinth);

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.brickOld);
  mainBody.position.y = 0.55 + h / 2;
  wallMeshes.push(mainBody);
  root.add(mainBody);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.24, d + 0.28), mats.limestone);
  cornice.position.y = 0.55 + h;
  root.add(cornice);

  if (site.buildingStyle === 'villa') {
    const ext = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 3.2), mats.timber);
    ext.position.set(w / 2 + 1.0, 1.95, 0.4);
    wallMeshes.push(ext);
    root.add(ext);
  } else if (site.buildingStyle === 'heritage') {
    const turret = new THREE.Mesh(new THREE.BoxGeometry(2.0, h + 1.4, 2.0), mats.brickOld);
    turret.position.set(-w / 2 + 1.1, 0.55 + (h + 1.4) / 2, d / 2 - 0.8);
    wallMeshes.push(turret);
    root.add(turret);
  } else if (site.buildingStyle === 'bakery') {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.18, 1.1), mats.virdelAmber);
    awning.position.set(0, 2.4, d / 2 + 0.45);
    awning.rotation.x = 0.22;
    root.add(awning);
  }

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-d / 2 - 0.2, 0);
  gableShape.lineTo(0, roofH);
  gableShape.lineTo(d / 2 + 0.2, 0);
  gableShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: w + 0.36,
    bevelEnabled: false,
  });
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, mats.slateRoofOld);
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 0.55 + h + roofH / 2 + 0.08;
  roofMeshes.push(roof);
  root.add(roof);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.5, 0.65), mats.brickFresh);
  chimney.position.set(w * 0.26, 0.55 + h + roofH * 0.65, -d * 0.18);
  root.add(chimney);

  const floors = Math.max(1, Math.floor(h / 2.0));
  const cols = Math.max(2, Math.floor(w / 1.8));
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const wx = -w / 2 + (w / (cols + 1)) * (c + 1);
      const wy = 1.65 + f * 1.95;
      if (f === 0 && c === Math.floor(cols / 2)) {
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.95, 0.16), mats.limestone);
        doorFrame.position.set(wx, 1.48, d / 2 + 0.04);
        const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.75, 0.18), mats.virdelNavy);
        doorLeaf.position.set(wx, 1.42, d / 2 + 0.06);
        root.add(doorFrame, doorLeaf);
        continue;
      }
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.05, 0.14), mats.boardedWood);
      win.position.set(wx, wy, d / 2 + 0.05);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.24), mats.limestone);
      sill.position.set(wx, wy - 0.56, d / 2 + 0.1);
      windowMeshes.push(win);
      root.add(win, sill);
    }
  }

  // Dynamic Scaffolding Layer
  const scaffoldingGroup = new THREE.Group();
  const scaffZ = d / 2 + 0.65;
  const levels = Math.max(2, floors);
  for (let i = 0; i <= 3; i++) {
    const sx = -w / 2 - 0.2 + ((w + 0.4) / 3) * i;
    const poleFront = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, h + 0.7, 6),
      mats.scaffoldSteel
    );
    poleFront.position.set(sx, (h + 0.7) / 2 + 0.1, scaffZ + 0.45);
    const poleBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, h + 0.7, 6),
      mats.scaffoldSteel
    );
    poleBack.position.set(sx, (h + 0.7) / 2 + 0.1, scaffZ - 0.2);
    scaffoldingGroup.add(poleFront, poleBack);
  }
  for (let lv = 0; lv < levels; lv++) {
    const ly = 1.6 + lv * 1.9;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.1, 0.68), mats.timber);
    plank.position.set(0, ly, scaffZ + 0.12);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.06, 0.06), mats.safetyOrange);
    rail.position.set(0, ly + 0.75, scaffZ + 0.45);
    scaffoldingGroup.add(plank, rail);
  }
  scaffoldingGroup.visible = false;
  root.add(scaffoldingGroup);

  // Dynamic Safety Fence & Cones Layer
  const fenceGroup = new THREE.Group();
  const fHalfX = w / 2 + 1.5;
  const fHalfZ = d / 2 + 1.5;
  const fenceCorners: [number, number][] = [
    [-fHalfX, fHalfZ],
    [fHalfX, fHalfZ],
    [-fHalfX, -fHalfZ],
    [fHalfX, -fHalfZ],
  ];
  for (const [cx, cz] of fenceCorners) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.58, 8), mats.safetyOrange);
    cone.position.set(cx, 0.4, cz);
    fenceGroup.add(cone);
  }
  const frontBarL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 0.14, 0.08), mats.safetyOrange);
  frontBarL.position.set(-w * 0.35, 0.65, fHalfZ);
  const frontBarR = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 0.14, 0.08), mats.safetyOrange);
  frontBarR.position.set(w * 0.35, 0.65, fHalfZ);
  fenceGroup.add(frontBarL, frontBarR);
  fenceGroup.visible = false;
  root.add(fenceGroup);

  // Dynamic Material Pallets on Site
  const palletGroup = new THREE.Group();
  palletGroup.position.set(-w / 2 - 1.15, 0.12, d / 2 - 0.6);
  const palletSpecs: [number, number, THREE.Material][] = [
    [0, 0, mats.brickFresh],
    [0, 1.05, mats.timber],
    [0, -1.05, mats.concrete],
    [0, -2.1, mats.virdelAmber],
  ];
  palletSpecs.forEach(([px, pz, mat]) => {
    const stack = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.85), mats.timber);
    base.position.y = 0.05;
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.56, 0.74), mat);
    block.position.y = 0.38;
    stack.add(base, block);
    stack.position.set(px, 0, pz);
    stack.visible = false;
    palletGroup.add(stack);
  });
  root.add(palletGroup);

  // Dynamic Equipment Prop (mini hoist)
  const equipmentProp = new THREE.Group();
  equipmentProp.position.set(w / 2 + 1.15, 0.12, d / 2 - 0.4);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.32, h + 1.4, 0.32), mats.virdelAmber);
  mast.position.y = (h + 1.4) / 2;
  const hoistArm = new THREE.Group();
  hoistArm.position.set(0, h + 1.25, 0);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 0.24), mats.virdelAmber);
  jib.position.x = -0.8;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), mats.darkSteel);
  cable.position.set(-1.9, -1.1, 0);
  const hookLoad = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), mats.timber);
  hookLoad.position.set(-1.9, -2.3, 0);
  hoistArm.add(jib, cable, hookLoad);
  equipmentProp.add(mast, hoistArm);
  equipmentProp.visible = false;
  root.add(equipmentProp);

  // Completed Decor Layer
  const completedDecor = new THREE.Group();
  for (const sx of [-1.4, 1.4]) {
    const planter = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.65), mats.limestone);
    planter.position.set(sx, 0.33, d / 2 + 0.65);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mats.successGreen);
    bush.position.set(sx, 0.72, d / 2 + 0.65);
    completedDecor.add(planter, bush);
  }
  completedDecor.visible = false;
  root.add(completedDecor);

  // Alert beacon above building when blocked or quality alert
  const alertBeacon = new THREE.Group();
  alertBeacon.position.set(0, h + roofH + 1.5, 0);
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), mats.alertRed);
  alertBeacon.add(diamond);
  alertBeacon.visible = false;
  root.add(alertBeacon);

  const selectionRing = createSelectionRing(Math.max(w, d) * 0.72 + 1.4, 0xe69f24);
  root.add(selectionRing);

  enableShadows(root, true, true);
  selectionRing.castShadow = false;

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(w + 2.6, h + roofH + 1.4, d + 2.6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = (h + roofH) / 2;
  hitBox.userData = { kind: 'site', id: site.id };
  root.add(hitBox);

  return {
    root,
    hitBox,
    wallMeshes,
    roofMeshes,
    windowMeshes,
    scaffoldingGroup,
    fenceGroup,
    palletGroup,
    equipmentProp,
    completedDecor,
    alertBeacon,
    selectionRing,
    hoistArm,
  };
}

export function updateSiteVisual(
  handle: SiteVisualHandle,
  site: ProjectSite,
  hasAssignedEquipment: boolean,
  isSelected: boolean,
  elapsed: number
): void {
  handle.selectionRing.visible = isSelected;

  const isCompleted = site.status === 'completed';
  const isActive = site.status === 'active';

  handle.scaffoldingGroup.visible = isActive && site.progress < 95;
  if (handle.scaffoldingGroup.visible) {
    const scaffScaleY = Math.min(1, 0.45 + (site.progress / 100) * 0.65);
    handle.scaffoldingGroup.scale.y = scaffScaleY;
  }

  handle.fenceGroup.visible = isActive;

  const stockCount = sumStock(site.materialsOnSite);
  handle.palletGroup.children.forEach((child, idx) => {
    child.visible = isActive && stockCount >= (idx + 1) * 2;
  });

  handle.equipmentProp.visible = isActive && hasAssignedEquipment;
  if (handle.equipmentProp.visible && handle.hoistArm && !site.blockedReason) {
    handle.hoistArm.rotation.y = Math.sin(elapsed * 0.8) * 0.45;
  }

  handle.completedDecor.visible = isCompleted;

  const showAlert = isActive && (site.blockedReason !== null || site.qualityAlert);
  handle.alertBeacon.visible = showAlert;
  if (showAlert) {
    handle.alertBeacon.rotation.y = elapsed * 1.8;
    handle.alertBeacon.position.y = handle.hitBox.position.y * 2 + 0.65 + Math.sin(elapsed * 3.2) * 0.22;
  }
}

export function syncSiteMaterials(handle: SiteVisualHandle, site: ProjectSite, mats: WorldMaterials): void {
  const freshWalls = site.status === 'completed' || site.progress >= 45;
  const freshRoof = site.status === 'completed' || site.progress >= 72;
  const wallMat = freshWalls
    ? site.buildingStyle === 'villa'
      ? mats.plasterCream
      : mats.brickFresh
    : mats.brickOld;
  const roofMat = freshRoof ? mats.slateRoof : mats.slateRoofOld;
  const winMat =
    site.status === 'completed'
      ? mats.glassLit
      : site.progress >= 60
        ? mats.glassDark
        : mats.boardedWood;

  for (const m of handle.wallMeshes) m.material = wallMat;
  for (const m of handle.roofMeshes) m.material = roofMat;
  for (const m of handle.windowMeshes) m.material = winMat;
}

/**
 * Builds a composite Virdel utility van or flatbed truck.
 */
export function buildVehicleMesh(type: VehicleType, mats: WorldMaterials): VehicleHandle {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const cargoGroup = new THREE.Group();

  addShadowDisc(root, type === 'flatbed' ? 2.1 : 1.55, mats);

  if (type === 'van') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.28, 2.95), mats.darkSteel);
    chassis.position.y = 0.42;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.05, 2.05), mats.whiteTrim);
    body.position.set(0, 1.05, -0.35);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 1.98), mats.virdelAmber);
    stripe.position.set(0, 0.88, -0.35);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.82, 0.92), mats.whiteTrim);
    cab.position.set(0, 0.94, 1.05);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.14), mats.glassDark);
    windshield.position.set(0, 1.15, 1.48);
    windshield.rotation.x = -0.22;
    const rackL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.85), mats.darkSteel);
    rackL.position.set(-0.42, 1.64, -0.35);
    const rackR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.85), mats.darkSteel);
    rackR.position.set(0.42, 1.64, -0.35);
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 2.05), mats.scaffoldSteel);
    ladder.position.set(0, 1.7, -0.3);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), mats.glassLit);
    hlL.position.set(-0.44, 0.68, 1.52);
    const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), mats.glassLit);
    hlR.position.set(0.44, 0.68, 1.52);

    root.add(chassis, body, stripe, cab, windshield, rackL, rackR, ladder, hlL, hlR);

    const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.34, 1.25), mats.timber);
    parcel.position.set(0, 1.88, -0.35);
    cargoGroup.add(parcel);
    cargoGroup.visible = false;
    root.add(cargoGroup);

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.72, 0.96],
      [0.72, 0.96],
      [-0.72, -0.96],
      [0.72, -0.96],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, mats.rubber);
      wheel.position.set(wx, 0.32, wz);
      wheels.push(wheel);
      root.add(wheel);
    }
  } else {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.34, 4.1), mats.darkSteel);
    chassis.position.y = 0.48;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.35, 1.2), mats.virdelNavy);
    cab.position.set(0, 1.32, 1.4);
    const cabStripe = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 1.22), mats.virdelAmber);
    cabStripe.position.set(0, 0.92, 1.4);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.5, 0.12), mats.glassDark);
    windshield.position.set(0, 1.55, 2.02);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.16, 2.7), mats.timber);
    deck.position.set(0, 0.72, -0.62);
    const craneBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.42), mats.safetyOrange);
    craneBase.position.set(-0.45, 1.35, 0.55);
    const craneArm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 0.24), mats.safetyOrange);
    craneArm.position.set(0.15, 1.9, 0.55);

    root.add(chassis, cab, cabStripe, windshield, deck, craneBase, craneArm);

    const cargo1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.78, 1.0), mats.brickFresh);
    cargo1.position.set(0, 1.18, -0.35);
    const cargo2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.68, 1.0), mats.timber);
    cargo2.position.set(0, 1.14, -1.45);
    cargoGroup.add(cargo1, cargo2);
    cargoGroup.visible = false;
    root.add(cargoGroup);

    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.88, 1.38],
      [0.88, 1.38],
      [-0.88, -0.68],
      [0.88, -0.68],
      [-0.88, -1.52],
      [0.88, -1.52],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, mats.rubber);
      wheel.position.set(wx, 0.38, wz);
      wheels.push(wheel);
      root.add(wheel);
    }
  }

  enableShadows(root, true, true);
  return { root, cargoGroup, wheels };
}

/**
 * Builds an articulated Belgian construction worker with specialty helmet.
 */
export function buildWorkerMesh(specialty: WorkerSpecialty, mats: WorldMaterials): WorkerHandle {
  const root = new THREE.Group();
  const body = new THREE.Group();
  addShadowDisc(root, 0.48, mats);

  const helmetColors: Record<WorkerSpecialty, number> = {
    masonry: 0xe69f24,
    carpentry: 0xe86424,
    technical: 0x3b82b6,
    general: 0xf1eee6,
  };
  const helmetMat = new THREE.MeshStandardMaterial({
    color: helmetColors[specialty],
    roughness: 0.25,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe5be9e,
    roughness: 0.72,
  });

  const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.2);
  legGeo.translate(0, -0.28, 0);
  const leftLeg = new THREE.Mesh(legGeo, mats.virdelNavy);
  leftLeg.position.set(-0.12, 0.56, 0);
  const rightLeg = new THREE.Mesh(legGeo, mats.virdelNavy);
  rightLeg.position.set(0.12, 0.56, 0);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.28), mats.safetyOrange);
  torso.position.y = 0.86;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.3), mats.whiteTrim);
  stripe.position.y = 0.78;

  const armGeo = new THREE.BoxGeometry(0.14, 0.48, 0.15);
  armGeo.translate(0, -0.2, 0);
  const leftArm = new THREE.Mesh(armGeo, mats.virdelNavy);
  leftArm.position.set(-0.31, 1.06, 0);
  const rightArm = new THREE.Mesh(armGeo, mats.virdelNavy);
  rightArm.position.set(0.31, 1.06, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skinMat);
  head.position.y = 1.32;
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmet.position.y = 1.36;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.04, 10), helmetMat);
  brim.position.set(0, 1.37, 0.05);

  body.add(leftLeg, rightLeg, torso, stripe, leftArm, rightArm, head, helmet, brim);
  root.add(body);
  enableShadows(root, true, false);

  return { root, leftLeg, rightLeg, rightArm, body };
}
