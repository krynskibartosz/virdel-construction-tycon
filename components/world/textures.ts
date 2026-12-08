import * as THREE from 'three';

export interface WorldMaterials {
  grass: THREE.MeshStandardMaterial;
  road: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  brickFresh: THREE.MeshStandardMaterial;
  brickOld: THREE.MeshStandardMaterial;
  limestone: THREE.MeshStandardMaterial;
  plasterCream: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  slateRoofOld: THREE.MeshStandardMaterial;
  corrugatedMetal: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  scaffoldSteel: THREE.MeshStandardMaterial;
  safetyOrange: THREE.MeshStandardMaterial;
  virdelAmber: THREE.MeshStandardMaterial;
  virdelNavy: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  glassLit: THREE.MeshStandardMaterial;
  boardedWood: THREE.MeshStandardMaterial;
  whiteTrim: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  alertRed: THREE.MeshStandardMaterial;
  successGreen: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { repeatX?: number; repeatY?: number; isColor?: boolean; anisotropy?: number } = {}
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  tex.colorSpace = opts.isColor === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.anisotropy) tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createWorldMaterials(renderer: THREE.WebGLRenderer): WorldMaterials {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: THREE.Texture[] = [];

  // 1. Fresh Belgian brick albedo
  const brickFreshTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#C9BFB2';
      ctx.fillRect(0, 0, w, h);
      const rows = 12;
      const cols = 6;
      const rh = h / rows;
      const cw = w / cols;
      const palette = ['#A84B35', '#9A4330', '#B3553C', '#933D2C', '#AE4F37'];
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = palette[(r * 7 + c * 3 + 11) % palette.length];
          ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
    },
    { repeatX: 2, repeatY: 2, isColor: true, anisotropy: maxAniso }
  );
  textures.push(brickFreshTex);

  // 2. Weathered raw brick albedo (before renovation)
  const brickOldTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8C857B';
      ctx.fillRect(0, 0, w, h);
      const rows = 12;
      const cols = 6;
      const rh = h / rows;
      const cw = w / cols;
      const palette = ['#7A5A4D', '#6E5348', '#86685A', '#694F44', '#765D50'];
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = palette[(r * 5 + c * 7 + 13) % palette.length];
          ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      ctx.fillStyle = 'rgba(55, 58, 50, 0.22)';
      ctx.fillRect(24, 30, 80, 65);
      ctx.fillRect(145, 130, 90, 75);
    },
    { repeatX: 2, repeatY: 2, isColor: true, anisotropy: maxAniso }
  );
  textures.push(brickOldTex);

  // 3. Linear brick bump map
  const brickBumpTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, 0, w, h);
      const rows = 12;
      const cols = 6;
      const rh = h / rows;
      const cw = w / cols;
      ctx.fillStyle = '#DCDCDC';
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
    },
    { repeatX: 2, repeatY: 2, isColor: false, anisotropy: maxAniso }
  );
  textures.push(brickBumpTex);

  // 4. Belgian slate roof tile texture
  const slateTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2C3743';
      ctx.fillRect(0, 0, w, h);
      const rows = 10;
      const cols = 8;
      const rh = h / rows;
      const cw = w / cols;
      const shades = ['#3B4856', '#33404D', '#414F5F', '#2F3B47'];
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          ctx.fillStyle = shades[(r * 3 + c * 5 + 9) % shades.length];
          ctx.fillRect(c * cw + offset + 1, r * rh + 1, cw - 2, rh - 2);
        }
      }
    },
    { repeatX: 2, repeatY: 2, isColor: true, anisotropy: maxAniso }
  );
  textures.push(slateTex);

  // 5. Road texture with curbs and dashed centerline
  const roadTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#4B525A';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) {
        const gx = (i * 73) % w;
        const gy = (i * 137) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(gx, gy, 2, 2);
      }
      ctx.fillStyle = '#6A7178';
      ctx.fillRect(0, 0, 8, h);
      ctx.fillRect(w - 8, 0, 8, h);
      ctx.fillStyle = '#DCE0E3';
      for (let y = 14; y < h; y += 52) {
        ctx.fillRect(w / 2 - 3, y, 6, 26);
      }
    },
    { repeatX: 1, repeatY: 6, isColor: true, anisotropy: maxAniso }
  );
  textures.push(roadTex);

  // 6. Meadow grass texture
  const grassTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#89A16B';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) {
        const x = (i * 97) % w;
        const y = (i * 53) % h;
        const r = 4 + (i % 10);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(116,142,84,0.3)' : 'rgba(155,175,112,0.22)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeatX: 14, repeatY: 14, isColor: true, anisotropy: maxAniso }
  );
  textures.push(grassTex);

  // 7. Contact shadow radial gradient
  const shadowTex = makeCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(15, 22, 30, 0.52)');
      grad.addColorStop(0.55, 'rgba(15, 22, 30, 0.22)');
      grad.addColorStop(1, 'rgba(15, 22, 30, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    { repeatX: 1, repeatY: 1, isColor: true }
  );
  textures.push(shadowTex);

  const grass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTex,
    roughness: 0.92,
    metalness: 0.0,
  });

  const road = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadTex,
    roughness: 0.85,
    metalness: 0.04,
  });

  const sidewalk = new THREE.MeshStandardMaterial({
    color: 0xbcb8ae,
    roughness: 0.88,
    metalness: 0.02,
  });

  const water = new THREE.MeshStandardMaterial({
    color: 0x4c7c96,
    roughness: 0.18,
    metalness: 0.32,
  });

  const brickFresh = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: brickFreshTex,
    bumpMap: brickBumpTex,
    bumpScale: 0.06,
    roughness: 0.82,
    metalness: 0.04,
  });

  const brickOld = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: brickOldTex,
    bumpMap: brickBumpTex,
    bumpScale: 0.08,
    roughness: 0.94,
    metalness: 0.02,
  });

  const limestone = new THREE.MeshStandardMaterial({
    color: 0xd9d2c5,
    roughness: 0.78,
    metalness: 0.04,
  });

  const plasterCream = new THREE.MeshStandardMaterial({
    color: 0xe6dfd1,
    roughness: 0.82,
    metalness: 0.02,
  });

  const slateRoof = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: slateTex,
    roughness: 0.56,
    metalness: 0.14,
  });

  const slateRoofOld = new THREE.MeshStandardMaterial({
    color: 0x5c5b58,
    roughness: 0.88,
    metalness: 0.05,
  });

  const corrugatedMetal = new THREE.MeshStandardMaterial({
    color: 0x6f7f8f,
    roughness: 0.36,
    metalness: 0.62,
  });

  const timber = new THREE.MeshStandardMaterial({
    color: 0xb07c45,
    roughness: 0.78,
    metalness: 0.02,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0x9ea2a6,
    roughness: 0.9,
    metalness: 0.03,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x26313d,
    roughness: 0.35,
    metalness: 0.72,
  });

  const scaffoldSteel = new THREE.MeshStandardMaterial({
    color: 0xb9c3cc,
    roughness: 0.3,
    metalness: 0.78,
  });

  const safetyOrange = new THREE.MeshStandardMaterial({
    color: 0xe86424,
    roughness: 0.45,
    metalness: 0.08,
  });

  const virdelAmber = new THREE.MeshStandardMaterial({
    color: 0xe69f24,
    roughness: 0.34,
    metalness: 0.18,
  });

  const virdelNavy = new THREE.MeshStandardMaterial({
    color: 0x1d2d44,
    roughness: 0.42,
    metalness: 0.25,
  });

  const glassDark = new THREE.MeshStandardMaterial({
    color: 0x2a4054,
    roughness: 0.12,
    metalness: 0.6,
  });

  const glassLit = new THREE.MeshStandardMaterial({
    color: 0xfbe0a1,
    emissive: 0xe8a846,
    emissiveIntensity: 0.55,
    roughness: 0.18,
    metalness: 0.2,
  });

  const boardedWood = new THREE.MeshStandardMaterial({
    color: 0x7b5c3e,
    roughness: 0.92,
    metalness: 0.0,
  });

  const whiteTrim = new THREE.MeshStandardMaterial({
    color: 0xf1eee6,
    roughness: 0.65,
    metalness: 0.05,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x1e2226,
    roughness: 0.92,
    metalness: 0.05,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });

  const alertRed = new THREE.MeshStandardMaterial({
    color: 0xd94336,
    emissive: 0xa82319,
    emissiveIntensity: 0.35,
    roughness: 0.38,
    metalness: 0.1,
  });

  const successGreen = new THREE.MeshStandardMaterial({
    color: 0x2f8f5b,
    roughness: 0.52,
    metalness: 0.08,
  });

  const allMaterials = [
    grass,
    road,
    sidewalk,
    water,
    brickFresh,
    brickOld,
    limestone,
    plasterCream,
    slateRoof,
    slateRoofOld,
    corrugatedMetal,
    timber,
    concrete,
    darkSteel,
    scaffoldSteel,
    safetyOrange,
    virdelAmber,
    virdelNavy,
    glassDark,
    glassLit,
    boardedWood,
    whiteTrim,
    rubber,
    contactShadow,
    alertRed,
    successGreen,
  ];

  return {
    grass,
    road,
    sidewalk,
    water,
    brickFresh,
    brickOld,
    limestone,
    plasterCream,
    slateRoof,
    slateRoofOld,
    corrugatedMetal,
    timber,
    concrete,
    darkSteel,
    scaffoldSteel,
    safetyOrange,
    virdelAmber,
    virdelNavy,
    glassDark,
    glassLit,
    boardedWood,
    whiteTrim,
    rubber,
    contactShadow,
    alertRed,
    successGreen,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
