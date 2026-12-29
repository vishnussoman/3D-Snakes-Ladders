import * as THREE from 'three';

export interface ProceduralTextures {
  moss: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  goldBark: THREE.CanvasTexture;
  plank: THREE.CanvasTexture;
  leafPad: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function setupRepeat(
  tex: THREE.CanvasTexture,
  rx: number,
  ry: number,
  maxAniso: number,
  isColor = true,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  // 1. Mossy forest floor dappled texture
  const [mossC, mCtx] = makeCanvas(256);
  mCtx.fillStyle = '#3d6b43';
  mCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 2 + Math.random() * 14;
    const hue = 96 + Math.random() * 34;
    const sat = 30 + Math.random() * 22;
    const lit = 26 + Math.random() * 18;
    mCtx.fillStyle = `hsla(${hue}, ${sat}%, ${lit}%, 0.24)`;
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();
  }
  // Tiny moss clover flecks
  for (let i = 0; i < 360; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    mCtx.fillStyle = i % 3 === 0 ? 'rgba(138, 192, 108, 0.32)' : 'rgba(28, 56, 36, 0.28)';
    mCtx.fillRect(x, y, 3, 3);
  }
  const moss = setupRepeat(new THREE.CanvasTexture(mossC), 14, 14, maxAniso, true);

  // 2. Ancient grooved tree bark
  const [barkC, bCtx] = makeCanvas(256);
  bCtx.fillStyle = '#4f3a2c';
  bCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    const shade = Math.sin(x * 0.25) * 12 + (Math.random() - 0.5) * 18;
    const r = Math.min(255, Math.max(0, 78 + shade));
    const g = Math.min(255, Math.max(0, 56 + shade * 0.78));
    const b = Math.min(255, Math.max(0, 42 + shade * 0.6));
    bCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    bCtx.fillRect(x, 0, 4, 256);
  }
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const h = 16 + Math.random() * 44;
    bCtx.fillStyle = i % 5 === 0 ? 'rgba(72, 118, 66, 0.28)' : 'rgba(28, 18, 12, 0.32)';
    bCtx.fillRect(x, y, 3 + Math.random() * 3, h);
  }
  const bark = setupRepeat(new THREE.CanvasTexture(barkC), 2, 4, maxAniso, true);

  // 3. Gilded ancient bark for the Golden Canopy Tree
  const [gbC, gbCtx] = makeCanvas(256);
  gbCtx.fillStyle = '#6f512f';
  gbCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    const vein = Math.sin(x * 0.33) > 0.76;
    gbCtx.fillStyle = vein ? '#cfa045' : `rgb(${95 + ((x * 7) % 24)},${68 + ((x * 5) % 16)},${40 + ((x * 3) % 12)})`;
    gbCtx.fillRect(x, 0, 4, 256);
  }
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    gbCtx.fillStyle = 'rgba(255, 214, 112, 0.22)';
    gbCtx.fillRect(x, y, 2, 20 + Math.random() * 35);
  }
  const goldBark = setupRepeat(new THREE.CanvasTexture(gbC), 2, 4, maxAniso, true);

  // 4. Wooden suspension bridge planks
  const [plankC, pCtx] = makeCanvas(256);
  pCtx.fillStyle = '#8d623c';
  pCtx.fillRect(0, 0, 256, 256);
  const plankCount = 8;
  const plankH = 256 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const tint = (i % 3 - 1) * 12;
    pCtx.fillStyle = `rgb(${144 + tint},${99 + tint * 0.7},${60 + tint * 0.5})`;
    pCtx.fillRect(0, y + 2, 256, plankH - 4);
    pCtx.fillStyle = '#3c2516';
    pCtx.fillRect(0, y, 256, 2);
    // Subtle grain streaks
    for (let g = 0; g < 18; g++) {
      pCtx.fillStyle = g % 2 === 0 ? 'rgba(65, 38, 18, 0.16)' : 'rgba(205, 162, 112, 0.12)';
      pCtx.fillRect(Math.random() * 256, y + 3 + Math.random() * (plankH - 8), 35 + Math.random() * 55, 1.5);
    }
    // Iron nail heads on plank edges
    pCtx.fillStyle = '#2d2d2e';
    pCtx.fillRect(14, y + plankH * 0.3, 4, 4);
    pCtx.fillRect(14, y + plankH * 0.7, 4, 4);
    pCtx.fillRect(238, y + plankH * 0.3, 4, 4);
    pCtx.fillRect(238, y + plankH * 0.7, 4, 4);
  }
  const plank = setupRepeat(new THREE.CanvasTexture(plankC), 1, 2, maxAniso, true);

  // 5. Leafy woven canopy platform top
  const [leafC, lCtx] = makeCanvas(256);
  lCtx.fillStyle = '#366f4b';
  lCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rot = Math.random() * Math.PI * 2;
    lCtx.save();
    lCtx.translate(x, y);
    lCtx.rotate(rot);
    lCtx.fillStyle = i % 3 === 0 ? '#5aa366' : i % 3 === 1 ? '#2e6342' : '#73b366';
    lCtx.beginPath();
    lCtx.ellipse(0, 0, 9, 4.2, 0, 0, Math.PI * 2);
    lCtx.fill();
    lCtx.restore();
  }
  const leafPad = setupRepeat(new THREE.CanvasTexture(leafC), 2, 2, maxAniso, true);

  // 6. Soft radial contact shadow
  const [shC, sCtx] = makeCanvas(128);
  const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(8, 18, 12, 0.78)');
  sGrad.addColorStop(0.5, 'rgba(8, 18, 12, 0.34)');
  sGrad.addColorStop(1, 'rgba(8, 18, 12, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shC);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 7. Soft glowing firefly / pollen particle sprite
  const [spC, spCtx] = makeCanvas(64);
  const spGrad = spCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  spGrad.addColorStop(0.32, 'rgba(255, 248, 210, 0.72)');
  spGrad.addColorStop(1, 'rgba(255, 240, 180, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkSprite = new THREE.CanvasTexture(spC);
  sparkSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    moss,
    bark,
    goldBark,
    plank,
    leafPad,
    contactShadow,
    sparkSprite,
    dispose: () => {
      moss.dispose();
      bark.dispose();
      goldBark.dispose();
      plank.dispose();
      leafPad.dispose();
      contactShadow.dispose();
      sparkSprite.dispose();
    },
  };
}
