import * as THREE from 'three';

export interface ProceduralTextures {
  moss: THREE.CanvasTexture;
  mossBump: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  goldBark: THREE.CanvasTexture;
  plank: THREE.CanvasTexture;
  plankBump: THREE.CanvasTexture;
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

/** Deterministic PRNG so textures look crisp & identical every launch. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const rng = makeRng(918273);

  // 1. Rich Forest Floor: blended mossy dirt, fallen leaves, pebbles & grass patches
  const floorSize = 512;
  const [mossC, mCtx] = makeCanvas(floorSize);
  const [mossBC, mbCtx] = makeCanvas(floorSize);

  mCtx.fillStyle = '#3f6139';
  mCtx.fillRect(0, 0, floorSize, floorSize);
  mbCtx.fillStyle = '#787878';
  mbCtx.fillRect(0, 0, floorSize, floorSize);

  // Soft earthy soil & mossy patch blobs (seamless edge wrap helper)
  const drawWrappedCircle = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    fill: string,
  ) => {
    ctx.fillStyle = fill;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const cx = x + ox * floorSize;
        const cy = y + oy * floorSize;
        if (cx + r < 0 || cx - r > floorSize || cy + r < 0 || cy - r > floorSize) continue;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  // Earthy loam pockets
  for (let i = 0; i < 240; i++) {
    const x = rng() * floorSize;
    const y = rng() * floorSize;
    const r = 10 + rng() * 34;
    const isSoil = rng() < 0.36;
    if (isSoil) {
      drawWrappedCircle(mCtx, x, y, r, `hsla(${28 + rng() * 14}, ${28 + rng() * 16}%, ${22 + rng() * 12}%, 0.28)`);
      drawWrappedCircle(mbCtx, x, y, r * 0.9, 'rgba(65, 65, 65, 0.24)');
    } else {
      drawWrappedCircle(mCtx, x, y, r, `hsla(${92 + rng() * 36}, ${34 + rng() * 22}%, ${26 + rng() * 18}%, 0.28)`);
      drawWrappedCircle(mbCtx, x, y, r * 0.85, 'rgba(155, 155, 155, 0.22)');
    }
  }

  // Subtle short grass tufts painted into floor albedo
  for (let i = 0; i < 900; i++) {
    const x = rng() * floorSize;
    const y = rng() * floorSize;
    const len = 4 + rng() * 7;
    const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.1;
    const shade = 34 + rng() * 22;
    mCtx.strokeStyle = `hsla(${98 + rng() * 26}, ${40 + rng() * 18}%, ${shade}%, 0.42)`;
    mCtx.lineWidth = 1.4;
    mCtx.beginPath();
    mCtx.moveTo(x, y);
    mCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    mCtx.stroke();
    mbCtx.strokeStyle = 'rgba(205, 205, 205, 0.25)';
    mbCtx.beginPath();
    mbCtx.moveTo(x, y);
    mbCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    mbCtx.stroke();
  }

  // Scattered fallen leaves (russet, ochre, olive)
  const leafPalette = ['#7d582e', '#946730', '#5f6932', '#a87d39', '#6b4728', '#8c7432'];
  for (let i = 0; i < 420; i++) {
    const x = rng() * floorSize;
    const y = rng() * floorSize;
    const rot = rng() * Math.PI * 2;
    const rx = 2.6 + rng() * 4.2;
    const ry = 1.3 + rng() * 2.1;
    mCtx.save();
    mCtx.translate(x, y);
    mCtx.rotate(rot);
    mCtx.fillStyle = leafPalette[Math.floor(rng() * leafPalette.length)];
    mCtx.globalAlpha = 0.68;
    mCtx.beginPath();
    mCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    mCtx.fill();
    mCtx.restore();

    mbCtx.save();
    mbCtx.translate(x, y);
    mbCtx.rotate(rot);
    mbCtx.fillStyle = 'rgba(215, 215, 215, 0.35)';
    mbCtx.beginPath();
    mbCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    mbCtx.fill();
    mbCtx.restore();
  }
  mCtx.globalAlpha = 1;

  // Tiny pebbles & moss highlights
  for (let i = 0; i < 240; i++) {
    const x = rng() * floorSize;
    const y = rng() * floorSize;
    const isMossDot = rng() < 0.62;
    mCtx.fillStyle = isMossDot ? 'rgba(136, 198, 102, 0.38)' : 'rgba(128, 126, 118, 0.44)';
    mCtx.beginPath();
    mCtx.arc(x, y, 1.2 + rng() * 2.0, 0, Math.PI * 2);
    mCtx.fill();
  }

  const moss = setupRepeat(new THREE.CanvasTexture(mossC), 16, 16, maxAniso, true);
  const mossBump = setupRepeat(new THREE.CanvasTexture(mossBC), 16, 16, maxAniso, false);

  // 2. Tree Bark: deep rough vertical grooves, cross-fissures, knots & moss patches
  const barkSize = 512;
  const [barkC, bCtx] = makeCanvas(barkSize);
  const [barkBC, bbCtx] = makeCanvas(barkSize);

  bCtx.fillStyle = '#4e392a';
  bCtx.fillRect(0, 0, barkSize, barkSize);
  bbCtx.fillStyle = '#707070';
  bbCtx.fillRect(0, 0, barkSize, barkSize);

  // Vertical bark ridges with wavy organic drift
  for (let x = 0; x < barkSize; x += 6) {
    const wave = Math.sin(x * 0.12) * 14 + (rng() - 0.5) * 18;
    const r = Math.min(255, Math.max(0, 76 + wave));
    const g = Math.min(255, Math.max(0, 56 + wave * 0.78));
    const b = Math.min(255, Math.max(0, 41 + wave * 0.62));
    bCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    bCtx.fillRect(x, 0, 6, barkSize);

    const bVal = Math.min(255, Math.max(0, 120 + wave * 2.2)) | 0;
    bbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bbCtx.fillRect(x, 0, 6, barkSize);
  }

  // Deep vertical grooves / fissures
  for (let i = 0; i < 340; i++) {
    const x = rng() * barkSize;
    let cx = x;
    let cy = rng() * barkSize;
    const segs = 5 + Math.floor(rng() * 7);
    const dark = rng() < 0.72;
    bCtx.strokeStyle = dark ? 'rgba(22, 14, 9, 0.58)' : 'rgba(130, 99, 72, 0.28)';
    bCtx.lineWidth = 1.5 + rng() * 3.8;
    bbCtx.strokeStyle = dark ? 'rgba(20, 20, 20, 0.7)' : 'rgba(220, 220, 220, 0.42)';
    bbCtx.lineWidth = bCtx.lineWidth;

    bCtx.beginPath();
    bbCtx.beginPath();
    bCtx.moveTo(cx, cy);
    bbCtx.moveTo(cx, cy);
    for (let s = 0; s < segs; s++) {
      cx += (rng() - 0.5) * 9;
      cy += 12 + rng() * 22;
      bCtx.lineTo(cx, cy);
      bbCtx.lineTo(cx, cy);
    }
    bCtx.stroke();
    bbCtx.stroke();
  }

  // Bark knots
  for (let i = 0; i < 12; i++) {
    const x = rng() * barkSize;
    const y = rng() * barkSize;
    const rx = 8 + rng() * 10;
    const ry = 14 + rng() * 16;
    bCtx.fillStyle = 'rgba(30, 19, 12, 0.65)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.strokeStyle = 'rgba(118, 88, 62, 0.45)';
    bCtx.lineWidth = 2.5;
    bCtx.stroke();
    bbCtx.fillStyle = 'rgba(35, 35, 35, 0.6)';
    bbCtx.beginPath();
    bbCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bbCtx.fill();
  }

  // Organic creeping moss & lichen patches on bark
  for (let i = 0; i < 65; i++) {
    const x = rng() * barkSize;
    const y = rng() * barkSize;
    const r = 8 + rng() * 24;
    const hue = 96 + rng() * 34;
    bCtx.fillStyle = `hsla(${hue}, ${36 + rng() * 18}%, ${30 + rng() * 14}%, 0.42)`;
    bCtx.beginPath();
    bCtx.ellipse(x, y, r * 0.72, r * 1.15, (rng() - 0.5) * 0.5, 0, Math.PI * 2);
    bCtx.fill();
    for (let d = 0; d < 10; d++) {
      bCtx.fillStyle = `hsla(${hue + 8}, 45%, ${40 + rng() * 12}%, 0.36)`;
      bCtx.beginPath();
      bCtx.arc(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r * 1.4, 2 + rng() * 3.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const bark = setupRepeat(new THREE.CanvasTexture(barkC), 2, 4, maxAniso, true);
  const barkBump = setupRepeat(new THREE.CanvasTexture(barkBC), 2, 4, maxAniso, false);

  // 3. Gilded ancient bark for the Golden Canopy Tree
  const [gbC, gbCtx] = makeCanvas(256);
  gbCtx.fillStyle = '#6f512f';
  gbCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    const vein = Math.sin(x * 0.33) > 0.74;
    gbCtx.fillStyle = vein
      ? '#d8a946'
      : `rgb(${95 + ((x * 7) % 26)},${68 + ((x * 5) % 18)},${40 + ((x * 3) % 12)})`;
    gbCtx.fillRect(x, 0, 4, 256);
  }
  for (let i = 0; i < 180; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    gbCtx.fillStyle = i % 3 === 0 ? 'rgba(255, 220, 120, 0.28)' : 'rgba(54, 34, 16, 0.26)';
    gbCtx.fillRect(x, y, 2.5, 18 + rng() * 36);
  }
  const goldBark = setupRepeat(new THREE.CanvasTexture(gbC), 2, 4, maxAniso, true);

  // 4. Weathered wooden suspension bridge planks
  const pSize = 512;
  const [plankC, pCtx] = makeCanvas(pSize);
  const [plankBC, pbCtx] = makeCanvas(pSize);

  pCtx.fillStyle = '#69472c';
  pCtx.fillRect(0, 0, pSize, pSize);
  pbCtx.fillStyle = '#555555';
  pbCtx.fillRect(0, 0, pSize, pSize);

  const plankCount = 8;
  const plankH = pSize / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const shift = (rng() - 0.5) * 26;
    const baseR = Math.round(138 + shift);
    const baseG = Math.round(98 + shift * 0.72);
    const baseB = Math.round(64 + shift * 0.5);

    pCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    pCtx.fillRect(0, y + 3, pSize, plankH - 6);
    pbCtx.fillStyle = '#9c9c9c';
    pbCtx.fillRect(0, y + 3, pSize, plankH - 6);

    // Dark recessed gap between weathered boards
    pCtx.fillStyle = '#2d1a0f';
    pCtx.fillRect(0, y, pSize, 4);
    pbCtx.fillStyle = '#181818';
    pbCtx.fillRect(0, y, pSize, 4);

    // Subtle weathered foot-worn center highlight
    const wGrad = pCtx.createLinearGradient(0, y, pSize, y);
    wGrad.addColorStop(0, 'rgba(34, 48, 28, 0.28)'); // mossy damp edges
    wGrad.addColorStop(0.2, 'rgba(0, 0, 0, 0)');
    wGrad.addColorStop(0.5, 'rgba(218, 186, 138, 0.22)'); // sun-bleached center
    wGrad.addColorStop(0.8, 'rgba(0, 0, 0, 0)');
    wGrad.addColorStop(1, 'rgba(34, 48, 28, 0.28)');
    pCtx.fillStyle = wGrad;
    pCtx.fillRect(0, y + 3, pSize, plankH - 6);

    // Wood grain lines & splits
    for (let g = 0; g < 36; g++) {
      const gx = rng() * pSize;
      const gy = y + 5 + rng() * (plankH - 12);
      const gw = 40 + rng() * 140;
      const dark = g % 3 !== 0;
      pCtx.fillStyle = dark ? 'rgba(48, 28, 14, 0.22)' : 'rgba(212, 174, 126, 0.16)';
      pCtx.fillRect(gx, gy, gw, 1.5 + rng() * 1.4);
      pbCtx.fillStyle = dark ? 'rgba(70, 70, 70, 0.35)' : 'rgba(195, 195, 195, 0.22)';
      pbCtx.fillRect(gx, gy, gw, 1.5);
    }

    // Occasional wood knot
    if (rng() < 0.65) {
      const kx = 80 + rng() * (pSize - 160);
      const ky = y + 16 + rng() * (plankH - 32);
      pCtx.fillStyle = 'rgba(54, 32, 16, 0.45)';
      pCtx.beginPath();
      pCtx.ellipse(kx, ky, 14, 7, 0, 0, Math.PI * 2);
      pCtx.fill();
      pCtx.strokeStyle = 'rgba(84, 52, 26, 0.32)';
      pCtx.lineWidth = 2;
      pCtx.stroke();
    }

    // Subtle moss flecks creeping along outer board edges
    for (let m = 0; m < 10; m++) {
      const mx = rng() < 0.5 ? rng() * 72 : pSize - rng() * 72;
      const my = y + 6 + rng() * (plankH - 14);
      pCtx.fillStyle = 'rgba(78, 122, 58, 0.34)';
      pCtx.beginPath();
      pCtx.arc(mx, my, 3 + rng() * 5, 0, Math.PI * 2);
      pCtx.fill();
    }

    // Rusted iron bolts/nails at both plank ends
    const nailXs = [22, 46, pSize - 46, pSize - 22];
    nailXs.forEach((nx) => {
      [y + plankH * 0.32, y + plankH * 0.68].forEach((ny) => {
        pCtx.fillStyle = '#29221d';
        pCtx.beginPath();
        pCtx.arc(nx, ny, 4.2, 0, Math.PI * 2);
        pCtx.fill();
        pCtx.fillStyle = '#6c4932';
        pCtx.beginPath();
        pCtx.arc(nx - 1, ny - 1, 1.8, 0, Math.PI * 2);
        pCtx.fill();
        pbCtx.fillStyle = '#e8e8e8';
        pbCtx.beginPath();
        pbCtx.arc(nx, ny, 4.5, 0, Math.PI * 2);
        pbCtx.fill();
      });
    });
  }

  const plank = setupRepeat(new THREE.CanvasTexture(plankC), 1, 2, maxAniso, true);
  const plankBump = setupRepeat(new THREE.CanvasTexture(plankBC), 1, 2, maxAniso, false);

  // 5. Leafy woven canopy platform top
  const [leafC, lCtx] = makeCanvas(256);
  lCtx.fillStyle = '#336645';
  lCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 480; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rot = rng() * Math.PI * 2;
    lCtx.save();
    lCtx.translate(x, y);
    lCtx.rotate(rot);
    lCtx.fillStyle = i % 3 === 0 ? '#5aa366' : i % 3 === 1 ? '#2c5e3f' : '#74b565';
    lCtx.beginPath();
    lCtx.ellipse(0, 0, 9.5, 4.4, 0, 0, Math.PI * 2);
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
  spGrad.addColorStop(0.28, 'rgba(255, 248, 210, 0.8)');
  spGrad.addColorStop(0.6, 'rgba(255, 240, 175, 0.25)');
  spGrad.addColorStop(1, 'rgba(255, 240, 180, 0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkSprite = new THREE.CanvasTexture(spC);
  sparkSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    moss,
    mossBump,
    bark,
    barkBump,
    goldBark,
    plank,
    plankBump,
    leafPad,
    contactShadow,
    sparkSprite,
    dispose: () => {
      moss.dispose();
      mossBump.dispose();
      bark.dispose();
      barkBump.dispose();
      goldBark.dispose();
      plank.dispose();
      plankBump.dispose();
      leafPad.dispose();
      contactShadow.dispose();
      sparkSprite.dispose();
    },
  };
}
