// Le cristal : un gros cristal à facettes arc-en-ciel (pastel), un peu penché,
// avec une petite couronne de feuilles vertes en haut et quelques billes dorées autour.
// Forme originale, inspirée du logo du projet (public/logo.png).
//
// Toutes les parties sont fabriquées séparément (corps, feuilles, billes), colorées,
// puis fusionnées en UNE seule géométrie (voir types.ts).

import { BufferGeometry, Color, Float32BufferAttribute, SphereGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ShapeDefinition } from "./types.js";

/** Les couleurs arc-en-ciel pastel des facettes, dans l'ordre du tour. */
const RAINBOW = ["#ff9ec7", "#ffc49e", "#ffe98f", "#9ff0c8", "#9fd8ff", "#c9b0ff"].map((hex) => new Color(hex));
const LEAF_GREEN = new Color("#6fdc7a");
const LEAF_GREEN_LIGHT = new Color("#b4f59a");
const GOLD = new Color("#ffcf4d");

/** Nombre de côtés du cristal (6 = section hexagonale). */
const SIDES = 6;

/**
 * Le profil du corps, de haut en bas : chaque anneau a une hauteur (y) et un rayon.
 * Les anneaux intermédiaires « cassent » les pointes pour un cristal plus dodu.
 * Un rayon de 0 = une pointe.
 */
const PROFILE: ReadonlyArray<{ y: number; radius: number }> = [
  { y: 1.0, radius: 0 }, // pointe du haut
  { y: 0.62, radius: 0.36 },
  { y: 0.3, radius: 0.5 },
  { y: -0.3, radius: 0.5 },
  { y: -0.62, radius: 0.32 },
  { y: -0.95, radius: 0 }, // pointe du bas
];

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

/** Point de l'anneau n° ring, au coin n° side (le tour est découpé en SIDES coins). */
function ringPoint(ring: number, side: number): Vector3 {
  const { y, radius } = PROFILE[ring];
  const angle = (side / SIDES) * Math.PI * 2;
  return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
}

/**
 * Le corps à facettes. Chaque facette est plate (ses sommets ont tous la même normale) et
 * a sa propre couleur : la couleur dépend du côté (arc-en-ciel) et devient plus claire vers le haut.
 */
function createBody(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  // Ajoute un triangle tourné vers l'extérieur (le corps est convexe et entoure l'origine).
  const addTriangle = (a: Vector3, b: Vector3, c: Vector3, color: Color): void => {
    const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
    const center = new Vector3().add(a).add(b).add(c).divideScalar(3);
    const outward = normal.dot(center) >= 0;
    if (!outward) normal.negate(); // remet le triangle dans le bon sens si besoin
    const corners = outward ? [a, b, c] : [a, c, b];
    for (const corner of corners) {
      positions.push(corner.x, corner.y, corner.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(color.r, color.g, color.b);
    }
  };

  for (let ring = 0; ring < PROFILE.length - 1; ring++) {
    // Les rangées du haut sont un peu plus claires : effet « reflet » sur le cristal.
    const lightness = 0.3 - (ring / (PROFILE.length - 2)) * 0.3;
    for (let side = 0; side < SIDES; side++) {
      const color = RAINBOW[side % RAINBOW.length].clone().lerp(new Color("#ffffff"), lightness);
      const topLeft = ringPoint(ring, side);
      const topRight = ringPoint(ring, side + 1);
      const bottomLeft = ringPoint(ring + 1, side);
      const bottomRight = ringPoint(ring + 1, side + 1);
      // Une facette = un quadrilatère = 2 triangles (un seul si l'un des anneaux est une pointe).
      if (PROFILE[ring].radius > 0) addTriangle(topLeft, topRight, bottomLeft, color);
      if (PROFILE[ring + 1].radius > 0) addTriangle(topRight, bottomRight, bottomLeft, color);
    }
  }

  const body = new BufferGeometry();
  body.setAttribute("position", new Float32BufferAttribute(positions, 3));
  body.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  body.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return body;
}

/** Une feuille : une sphère aplatie et allongée, penchée vers l'extérieur, posée sur la pointe du haut. */
function createLeaf(turn: number): BufferGeometry {
  const leaf = new SphereGeometry(0.2, 8, 5);
  leaf.scale(0.5, 1, 0.22); // fine et allongée
  leaf.translate(0, 0.17, 0); // la base de la feuille à l'origine, pour la faire pivoter autour
  leaf.rotateZ(-0.85); // penchée vers l'extérieur
  leaf.rotateY(turn); // tournée autour du sommet
  leaf.translate(0, 0.95, 0); // posée sur la pointe
  // Plus claire vers le bout de la feuille.
  return paint(forMerge(leaf), (point) => LEAF_GREEN.clone().lerp(LEAF_GREEN_LIGHT, Math.min(1, (point.y - 0.95) / 0.3)));
}

/** La couronne : 3 feuilles réparties autour du sommet. */
function createLeaves(): BufferGeometry[] {
  return [0, 1, 2].map((i) => createLeaf((i / 3) * Math.PI * 2 + 0.4));
}

/** Les petites billes dorées qui flottent autour du cristal. */
function createBeads(): BufferGeometry[] {
  const spots = [
    { at: new Vector3(0.58, 0.55, 0.15), size: 0.09 },
    { at: new Vector3(-0.62, -0.1, 0.2), size: 0.07 },
    { at: new Vector3(0.5, -0.6, -0.15), size: 0.06 },
  ];
  return spots.map(({ at, size }) => {
    const bead = new SphereGeometry(size, 8, 6);
    bead.translate(at.x, at.y, at.z);
    return paint(forMerge(bead), () => GOLD);
  });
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

/** Assemble le cristal complet : corps + feuilles + billes, un peu penché. */
function createCrystal(): BufferGeometry {
  const merged = mergeGeometries([createBody(), ...createLeaves(), ...createBeads()]);
  if (!merged) throw new Error("Cristal : impossible de fusionner les parties");
  merged.rotateZ(-0.3); // penché, comme sur le logo
  return fitInUnitSphere(merged);
}

export const crystal: ShapeDefinition = {
  id: "crystal",
  createGeometry: createCrystal,
  weight: 3,
};
