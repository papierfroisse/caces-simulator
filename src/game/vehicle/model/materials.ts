import { MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial } from 'three'
import { capacityPlateTexture, chainTexture, ratingDecalTexture } from '../../engine/textures'

/** Shared by every part of the truck, so identical parts batch well. */
export const materials = {
  paint: new MeshPhysicalMaterial({ color: '#e4560f', roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 }),
  darkPaint: new MeshPhysicalMaterial({ color: '#3b3f44', roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
  plastic: new MeshStandardMaterial({ color: '#2f3236', roughness: 0.65 }),
  seat: new MeshStandardMaterial({ color: '#34373b', roughness: 0.85 }),
  rubber: new MeshStandardMaterial({ color: '#232427', roughness: 0.9 }),
  /** Raw inside of a torn tyre, and the bare braid of a damaged hose */
  tornRubber: new MeshStandardMaterial({ color: '#574d44', roughness: 1, flatShading: true }),
  steel: new MeshStandardMaterial({ color: '#5b5f64', metalness: 0.85, roughness: 0.45 }),
  wornSteel: new MeshStandardMaterial({ color: '#85898d', metalness: 0.9, roughness: 0.35 }),
  chrome: new MeshStandardMaterial({ color: '#e6e9ec', metalness: 1, roughness: 0.12 }),
  rim: new MeshStandardMaterial({ color: '#d9dcde', metalness: 0.2, roughness: 0.5 }),
  belt: new MeshStandardMaterial({ color: '#d8432a', roughness: 0.8 }),
  headlight: new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6df', emissiveIntensity: 1.6 }),
  rearLight: new MeshStandardMaterial({ color: '#a11212', emissive: '#ff1a1a', emissiveIntensity: 0.5, roughness: 0.3 }),
  beacon: new MeshStandardMaterial({ color: '#ff8a00', emissive: '#ff7a00', emissiveIntensity: 0.4, roughness: 0.2 }),
  oil: new MeshPhysicalMaterial({ color: '#0c0a06', roughness: 0.08, clearcoat: 1 }),
  /** Fresh hydraulic oil running down a light cylinder */
  freshOil: new MeshPhysicalMaterial({ color: '#7a4a08', roughness: 0.06, clearcoat: 1 }),
  cylinder: new MeshStandardMaterial({ color: '#a3a8ac', metalness: 0.25, roughness: 0.45 }),
  seam: new MeshBasicMaterial({ color: '#120a06' }),
  chain: new MeshStandardMaterial({ map: chainTexture(), metalness: 0.6, roughness: 0.5 }),
  plate: new MeshStandardMaterial({ map: capacityPlateTexture(), roughness: 0.5 }),
  decal: new MeshStandardMaterial({ map: ratingDecalTexture(), transparent: true, roughness: 0.5 }),
}
