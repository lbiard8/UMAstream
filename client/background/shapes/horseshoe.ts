// Le fer à cheval : un tube dodu en arc (~240°), ouvert vers le bas, aux bouts arrondis,
// doré « miel » avec un dégradé plus clair vers le haut, et 6 petits trous suggérés par
// des billes plus foncées (3 de chaque côté, sur les deux faces).
//
// Toutes les parties sont fabriquées séparément (arc, bouts, trous), colorées,
// puis fusionnées en UNE seule géométrie (voir types.ts).

import { BufferGeometry, Color, Float32BufferAttribute, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ShapeDefinition } from "./types.js";

const HONEY_DARK = new Color("#ffc24d");
const HONEY_LIGHT = new Color("#fff2b0");
const HOLE_COLOR = new Color("#8a4a14");
/** Épaisseur du fer (devant-derrière) par rapport à sa largeur : un fer est plat, pas un boudin rond.
 * Vu de face, on reconnaît tout de suite le U ; vu de profil, il reste fin. */
const FLATNESS = 0.42;

/** Rayon de l'arc (du centre au milieu du tube) et épaisseur du tube. */
const ARC_RADIUS = 0.62;
const TUBE_RADIUS = 0.2;
/** Longueur de l'arc : 240°, l'ouverture (120°) est en bas. */
const ARC_LENGTH = (240 / 180) * Math.PI;
/** Angle où commence l'arc (0 = vers la droite), choisi pour que l'ouverture soit centrée en bas. */
const ARC_START = -Math.PI / 2 + (Math.PI * 2 - ARC_LENGTH) / 2;

/** Donne à chaque sommet d'une géométrie la couleur choisie par colorAt (selon sa position). */
function paint(geometry: BufferGeometry, colorAt: (position: Vector3) => Color): BufferGeometry {
  const positions = geometry.getAttribute("position");
  const colors: number[] = [];
  const point = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    const color = colorAt(point);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Prépare une géométrie de Three.js pour la fusion : sans index (chaque triangle a ses 3 sommets)
 * et sans coordonnées de texture (inutiles ici, et toutes les parties doivent avoir les mêmes attributs).
 */
function forMerge(geometry: BufferGeometry): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  return flat;
}

/** Le dégradé « miel » : foncé en bas, clair en haut (y va d'environ -1 à 1). */
function honeyAt(point: Vector3): Color {
  const t = Math.min(1, Math.max(0, (point.y + 0.9) / 1.8));
  return HONEY_DARK.clone().lerp(HONEY_LIGHT, t);
}

/** Point au milieu du tube, à l'angle donné sur l'arc. */
function arcPoint(angle: number): Vector3 {
  return new Vector3(Math.cos(angle) * ARC_RADIUS, Math.sin(angle) * ARC_RADIUS, 0);
}

/** L'arc : un morceau de tore (anneau), tourné pour que l'ouverture soit en bas. */
function createArc(): BufferGeometry {
  const arc = new TorusGeometry(ARC_RADIUS, TUBE_RADIUS, 10, 32, ARC_LENGTH);
  arc.rotateZ(ARC_START);
  return paint(forMerge(arc), honeyAt);
}

/** Les deux bouts arrondis : une sphère de la taille du tube à chaque extrémité de l'arc. */
function createEnds(): BufferGeometry[] {
  return [ARC_START, ARC_START + ARC_LENGTH].map((angle) => {
    const end = new SphereGeometry(TUBE_RADIUS, 10, 8);
    const at = arcPoint(angle);
    end.translate(at.x, at.y, at.z);
    return paint(forMerge(end), honeyAt);
  });
}

/**
 * Les trous : de petites billes foncées à moitié enfoncées dans le tube, sur les deux faces
 * (le fer tourne en tombant). 3 par côté, réparties le long de l'arc.
 */
function createHoles(): BufferGeometry[] {
  const holes: BufferGeometry[] = [];
  const fractions = [0.1, 0.24, 0.38, 0.62, 0.76, 0.9]; // positions le long de l'arc (0 = début, 1 = fin)
  for (const fraction of fractions) {
    const at = arcPoint(ARC_START + fraction * ARC_LENGTH);
    for (const face of [1, -1]) {
      const hole = new SphereGeometry(0.075, 8, 6);
      hole.translate(at.x, at.y, face * TUBE_RADIUS * 0.85);
      holes.push(paint(forMerge(hole), () => HOLE_COLOR));
    }
  }
  return holes;
}

/** Recentre la forme sur l'origine et la met à l'échelle pour tenir dans une sphère de rayon 1. */
function fitInUnitSphere(geometry: BufferGeometry): BufferGeometry {
  geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere!;
  geometry.translate(-sphere.center.x, -sphere.center.y, -sphere.center.z);
  geometry.scale(0.98 / sphere.radius, 0.98 / sphere.radius, 0.98 / sphere.radius);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Assemble le fer à cheval complet : arc + bouts + trous. */
function createHorseshoe(): BufferGeometry {
  const merged = mergeGeometries([createArc(), ...createEnds(), ...createHoles()]);
  if (!merged) throw new Error("Fer à cheval : impossible de fusionner les parties");
  // On l'aplatit (devant-derrière) : scale() corrige aussi les normales, l'éclairage reste juste
  merged.scale(1, 1, FLATNESS);
  return fitInUnitSphere(merged);
}

export const horseshoe: ShapeDefinition = {
  id: "horseshoe",
  createGeometry: createHorseshoe,
  weight: 2,
};
