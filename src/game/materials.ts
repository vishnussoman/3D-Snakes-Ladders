import * as THREE from 'three';
import type { ProceduralTextures } from './textures';

export interface MaterialLibrary {
  terrain: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  goldBark: THREE.MeshStandardMaterial;
  plank: THREE.MeshStandardMaterial;
  rope: THREE.MeshStandardMaterial;
  leafPad: THREE.MeshStandardMaterial;
  leafRim: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  foliageHero: THREE.MeshStandardMaterial;
  foliageGold: THREE.MeshStandardMaterial;
  mossCurtainGlow: THREE.MeshStandardMaterial;
  crownStone: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshPhysicalMaterial;
  emeraldGlow: THREE.MeshStandardMaterial;
  goldGlow: THREE.MeshStandardMaterial;
  mushroomStem: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  fern: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  logMoss: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  /** Shared wind time uniform driving GPU vertex sway on instanced grass, ferns, and foliage. */
  windTimeUniform: { value: number };
  dispose: () => void;
}

/**
 * Reusable Fresnel rim-light glow injector for key gameplay objects (player, gifts, vines, snakes)
 * so silhouettes pop crisply against deep teal shadows on small phone screens.
 */
export function attachFresnelRim(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  rimColorHex: number,
  rimIntensity = 0.65,
  power = 2.4,
): void {
  mat.customProgramCacheKey = () =>
    `canopy-rim-${rimColorHex.toString(16)}-${rimIntensity.toFixed(2)}-${power.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(rimColorHex) };
    shader.uniforms.uRimIntensity = { value: rimIntensity };
    shader.uniforms.uRimPower = { value: power };

    shader.vertexShader =
      `
      varying vec3 vRimViewPos;
      varying vec3 vRimNormal;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      vRimViewPos = -mvPosition.xyz;
      vRimNormal = normalize(transformedNormal);
      `,
    );

    shader.fragmentShader =
      `
      uniform vec3 uRimColor;
      uniform float uRimIntensity;
      uniform float uRimPower;
      varying vec3 vRimViewPos;
      varying vec3 vRimNormal;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float rimFresnel = pow(1.0 - max(dot(normalize(vRimNormal), normalize(vRimViewPos)), 0.0), uRimPower);
      totalEmissiveRadiance += uRimColor * rimFresnel * uRimIntensity;
      `,
    );
  };
}

/**
 * Inject gentle wind sway + optional subsurface-style Fresnel rim glow into MeshStandardMaterial
 * via onBeforeCompile so leafy crowns glow softly along sunlit edges (Firewatch / Ori aesthetic).
 */
function attachWindAndSubsurface(
  mat: THREE.MeshStandardMaterial,
  windTimeUniform: { value: number },
  strength: number,
  speed: number,
  rimColorHex?: number,
  rimIntensity = 0.28,
): void {
  const hasSss = rimColorHex !== undefined;
  mat.customProgramCacheKey = () =>
    `canopy-wind-${strength.toFixed(3)}-${speed.toFixed(2)}-${hasSss ? rimColorHex.toString(16) : 'none'}-${rimIntensity.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTimeUniform;
    shader.uniforms.uWindStrength = { value: strength };
    shader.uniforms.uWindSpeed = { value: speed };

    shader.vertexShader =
      `
      uniform float uWindTime;
      uniform float uWindStrength;
      uniform float uWindSpeed;
      ${hasSss ? 'varying vec3 vSssViewPos;\n      varying vec3 vSssNormal;' : ''}
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        float instPhase = instanceMatrix[3][0] * 0.27 + instanceMatrix[3][2] * 0.31;
      #else
        float instPhase = 0.0;
      #endif
      float swayMask = clamp(position.y * 1.15, 0.0, 1.4);
      float swayWave = sin(uWindTime * uWindSpeed + instPhase + position.x * 1.2) * uWindStrength;
      transformed.x += swayWave * swayMask * swayMask;
      transformed.z += cos(uWindTime * (uWindSpeed * 0.77) + instPhase * 1.3) * uWindStrength * 0.55 * swayMask * swayMask;
      `,
    );

    if (hasSss) {
      shader.uniforms.uSssColor = { value: new THREE.Color(rimColorHex) };
      shader.uniforms.uSssIntensity = { value: rimIntensity };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        vSssViewPos = -mvPosition.xyz;
        vSssNormal = normalize(transformedNormal);
        `,
      );

      shader.fragmentShader =
        `
        uniform vec3 uSssColor;
        uniform float uSssIntensity;
        varying vec3 vSssViewPos;
        varying vec3 vSssNormal;
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        vec3 sssViewDir = normalize(vSssViewPos);
        float sssRim = pow(1.0 - max(dot(normalize(vSssNormal), sssViewDir), 0.0), 2.35);
        float topBias = smoothstep(-0.3, 0.85, vSssNormal.y);
        totalEmissiveRadiance += uSssColor * sssRim * (0.45 + 0.55 * topBias) * uSssIntensity;
        `,
      );
    }
  };
}

export function createMaterialLibrary(textures: ProceduralTextures): MaterialLibrary {
  const windTimeUniform = { value: 0 };

  const terrain = new THREE.MeshStandardMaterial({
    map: textures.moss,
    bumpMap: textures.mossBump,
    bumpScale: 0.3,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const bark = new THREE.MeshStandardMaterial({
    map: textures.bark,
    bumpMap: textures.barkBump,
    bumpScale: 0.14,
    color: 0xa68970,
    roughness: 0.94,
    metalness: 0.0,
  });

  const goldBark = new THREE.MeshStandardMaterial({
    map: textures.goldBark,
    bumpMap: textures.barkBump,
    bumpScale: 0.28,
    color: 0xe6be78,
    roughness: 0.58,
    metalness: 0.22,
  });

  const plank = new THREE.MeshStandardMaterial({
    map: textures.plank,
    bumpMap: textures.plankBump,
    bumpScale: 0.28,
    color: 0xdcc09b,
    roughness: 0.78,
    metalness: 0.05,
  });

  const rope = new THREE.MeshStandardMaterial({
    color: 0xc29e63,
    roughness: 0.94,
    metalness: 0.0,
  });

  const leafPad = new THREE.MeshStandardMaterial({
    map: textures.leafPad,
    color: 0x88c963,
    roughness: 0.76,
    metalness: 0.02,
  });

  const leafRim = new THREE.MeshStandardMaterial({
    color: 0x1f5c4d,
    roughness: 0.84,
    metalness: 0.02,
    flatShading: true,
  });

  const foliageDark = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted via InstancedMesh setColorAt
    roughness: 0.78,
    metalness: 0.02,
    flatShading: true,
  });
  attachWindAndSubsurface(foliageDark, windTimeUniform, 0.048, 0.88, 0x88c963, 0.24);

  const foliageHero = new THREE.MeshStandardMaterial({
    color: 0xffffff, // per-mesh cloned/colored or vertex-colored warm-to-cool greens
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.02,
    flatShading: true,
  });
  attachWindAndSubsurface(foliageHero, windTimeUniform, 0.036, 0.72, 0x88c963, 0.34);

  const foliageGold = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0x9c5a00,
    emissiveIntensity: 0.42,
    roughness: 0.52,
    metalness: 0.14,
    flatShading: true,
  });
  attachWindAndSubsurface(foliageGold, windTimeUniform, 0.032, 0.76, 0xffe0a3, 0.58);

  const mossCurtainGlow = new THREE.MeshStandardMaterial({
    color: 0x388e5a,
    emissive: 0x00f5d4,
    emissiveIntensity: 0.92,
    roughness: 0.65,
    metalness: 0.0,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  attachWindAndSubsurface(mossCurtainGlow, windTimeUniform, 0.12, 1.35);

  const crownStone = new THREE.MeshStandardMaterial({
    color: 0xd9cfa8,
    roughness: 0.68,
    metalness: 0.08,
    flatShading: true,
  });

  const goldTrim = new THREE.MeshPhysicalMaterial({
    color: 0xffcf56,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.5,
    clearcoatRoughness: 0.18,
    emissive: 0x804b00,
    emissiveIntensity: 0.36,
  });

  const emeraldGlow = new THREE.MeshStandardMaterial({
    color: 0x00f5d4,
    emissive: 0x00f5d4,
    emissiveIntensity: 1.38,
    roughness: 0.22,
    metalness: 0.1,
  });

  const goldGlow = new THREE.MeshStandardMaterial({
    color: 0xffe0a3,
    emissive: 0xffb703,
    emissiveIntensity: 1.42,
    roughness: 0.22,
    metalness: 0.14,
  });

  const mushroomStem = new THREE.MeshStandardMaterial({
    color: 0xe6dec9,
    roughness: 0.86,
    metalness: 0.0,
  });

  const rock = new THREE.MeshStandardMaterial({
    map: textures.moss,
    bumpMap: textures.mossBump,
    bumpScale: 0.2,
    color: 0x738c84,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });

  const fern = new THREE.MeshStandardMaterial({
    color: 0x1e4d3b, // deep moss green base blended with subtle InstancedMesh variation
    roughness: 0.84,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  attachWindAndSubsurface(fern, windTimeUniform, 0.06, 1.65, 0x2d6b4f, 0.06);

  const grass = new THREE.MeshStandardMaterial({
    color: 0xffffff, // blended with moss-base vertex colors + InstancedMesh color
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  attachWindAndSubsurface(grass, windTimeUniform, 0.09, 1.95, 0x2d6b4f, 0.04);

  const logMoss = new THREE.MeshStandardMaterial({
    map: textures.bark,
    bumpMap: textures.barkBump,
    bumpScale: 0.3,
    color: 0x827b67,
    roughness: 0.92,
    metalness: 0.0,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });

  const all: THREE.Material[] = [
    terrain,
    bark,
    goldBark,
    plank,
    rope,
    leafPad,
    leafRim,
    foliageDark,
    foliageHero,
    foliageGold,
    mossCurtainGlow,
    crownStone,
    goldTrim,
    emeraldGlow,
    goldGlow,
    mushroomStem,
    rock,
    fern,
    grass,
    logMoss,
    contactShadow,
  ];

  return {
    terrain,
    bark,
    goldBark,
    plank,
    rope,
    leafPad,
    leafRim,
    foliageDark,
    foliageHero,
    foliageGold,
    mossCurtainGlow,
    crownStone,
    goldTrim,
    emeraldGlow,
    goldGlow,
    mushroomStem,
    rock,
    fern,
    grass,
    logMoss,
    contactShadow,
    windTimeUniform,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
