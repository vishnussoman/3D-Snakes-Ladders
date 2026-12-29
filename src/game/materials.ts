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
  foliageGold: THREE.MeshStandardMaterial;
  crownStone: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshPhysicalMaterial;
  emeraldGlow: THREE.MeshStandardMaterial;
  goldGlow: THREE.MeshStandardMaterial;
  mushroomStem: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  fern: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(textures: ProceduralTextures): MaterialLibrary {
  const terrain = new THREE.MeshStandardMaterial({
    map: textures.moss,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });

  const bark = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: 0xc2a88f,
    roughness: 0.88,
    metalness: 0.0,
  });

  const goldBark = new THREE.MeshStandardMaterial({
    map: textures.goldBark,
    color: 0xe3be7c,
    roughness: 0.62,
    metalness: 0.22,
  });

  const plank = new THREE.MeshStandardMaterial({
    map: textures.plank,
    color: 0xe2c7a4,
    roughness: 0.78,
    metalness: 0.04,
  });

  const rope = new THREE.MeshStandardMaterial({
    color: 0xc4a46d,
    roughness: 0.95,
    metalness: 0.0,
  });

  const leafPad = new THREE.MeshStandardMaterial({
    map: textures.leafPad,
    color: 0xd0f0cf,
    roughness: 0.82,
    metalness: 0.0,
  });

  const leafRim = new THREE.MeshStandardMaterial({
    color: 0x2c6e46,
    roughness: 0.85,
    metalness: 0.0,
    flatShading: true,
  });

  const foliageDark = new THREE.MeshStandardMaterial({
    color: 0xffffff, // tinted via InstancedMesh setColorAt
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });

  const foliageGold = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    emissive: 0x804b08,
    emissiveIntensity: 0.34,
    roughness: 0.56,
    metalness: 0.14,
    flatShading: true,
  });

  const crownStone = new THREE.MeshStandardMaterial({
    color: 0xd9cfa8,
    roughness: 0.72,
    metalness: 0.06,
    flatShading: true,
  });

  const goldTrim = new THREE.MeshPhysicalMaterial({
    color: 0xf2c85b,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
    emissive: 0x5c3905,
    emissiveIntensity: 0.28,
  });

  const emeraldGlow = new THREE.MeshStandardMaterial({
    color: 0x59f5c8,
    emissive: 0x1fc79b,
    emissiveIntensity: 1.45,
    roughness: 0.28,
    metalness: 0.1,
  });

  const goldGlow = new THREE.MeshStandardMaterial({
    color: 0xffe27a,
    emissive: 0xf5b12a,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.15,
  });

  const mushroomStem = new THREE.MeshStandardMaterial({
    color: 0xe6dec9,
    roughness: 0.88,
    metalness: 0.0,
  });

  const rock = new THREE.MeshStandardMaterial({
    color: 0x627067,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const fern = new THREE.MeshStandardMaterial({
    color: 0x4ca662,
    roughness: 0.8,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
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
    foliageGold,
    crownStone,
    goldTrim,
    emeraldGlow,
    goldGlow,
    mushroomStem,
    rock,
    fern,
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
    foliageGold,
    crownStone,
    goldTrim,
    emeraldGlow,
    goldGlow,
    mushroomStem,
    rock,
    fern,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
