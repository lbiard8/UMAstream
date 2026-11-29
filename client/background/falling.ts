// L'état des objets qui tombent et leurs règles de mouvement.
//
// Uniquement des calculs (aucun Three.js, aucun dessin) : la scène lit ces nombres pour placer les objets.
// Le hasard est passé en paramètre (`random`) : on peut le remplacer par une suite fixe pour tester.

/** Un objet qui tombe. Les distances sont en unités de la scène 3D, les angles en radians. */
export interface FallingObject {
  /** Numéro de la forme (indice dans la liste des formes de la scène). */
  shape: number;
  /** Position horizontale « au repos » (le balancement se fait autour d'elle). */
  baseX: number;
  y: number;
  /** Profondeur : plus elle est négative, plus l'objet est loin (donc petit et estompé). */
  z: number;
  /** Rayon de l'objet (les formes font environ 1 de rayon : c'est donc l'échelle). */
  size: number;
  /** Vitesse de chute (unités par seconde). */
  fallSpeed: number;
  /** Rotation actuelle sur les 3 axes, et vitesse de rotation (radians par seconde). */
  rotation: [number, number, number];
  spin: [number, number, number];
  /** Balancement de gauche à droite : amplitude, vitesse (radians/s) et décalage de départ. */
  swayAmplitude: number;
  swaySpeed: number;
  swayPhase: number;
  /** Temps passé depuis l'apparition (secondes) : sert au balancement. */
  age: number;
}

/** Demi-largeur et demi-hauteur visibles à une profondeur donnée (dépend de la caméra). */
export type ViewAt = (z: number) => { halfWidth: number; halfHeight: number };
export type Random = () => number;

/**
 * Où faire apparaître un objet :
 *  - "anywhere"  : n'importe où à l'écran (au démarrage, pour ne pas les avoir tous en haut) ;
 *  - "top"       : juste au-dessus du haut de l'écran (quand un objet sort en bas) ;
 *  - "above"     : au-dessus de l'écran, plus ou moins haut (objets réactivés : ils arrivent un par un).
 */
export type Placement = "anywhere" | "top" | "above";

// Réglages du mouvement
const NEAREST_Z = -7;
const FARTHEST_Z = -20;
const MIN_SIZE = 0.3;
const MAX_SIZE = 0.55;
/** Temps pour traverser l'écran (secondes) : les objets proches vont plus vite que les lointains. */
const FASTEST_CROSSING = 12;
const SLOWEST_CROSSING = 25;
const MAX_SPIN = 0.5; // radians/s, soit environ un tour en 13 s au plus
const MAX_SWAY = 0.4;

/** Nombre au hasard entre min et max. */
function between(random: Random, min: number, max: number): number {
  return min + random() * (max - min);
}

/** Marge sous / au-dessus de l'écran pour qu'un objet disparaisse entièrement avant de réapparaître. */
function margin(size: number): number {
  return size * 1.5;
}

/** Choisit une forme au hasard en respectant les poids (poids 2 = deux fois plus souvent). */
export function pickShape(weights: readonly number[], random: Random): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let ticket = random() * total;
  for (let i = 0; i < weights.length; i++) {
    ticket -= weights[i];
    if (ticket < 0) return i;
  }
  return weights.length - 1; // arrondis : la dernière forme
}

/** Hauteur de départ selon l'endroit voulu. */
function startY(placement: Placement, halfHeight: number, size: number, random: Random): number {
  const top = halfHeight + margin(size);
  if (placement === "anywhere") return between(random, -halfHeight, halfHeight);
  if (placement === "top") return top;
  return top + random() * 2 * halfHeight; // "above"
}

/** Crée un nouvel objet. `weights` = poids des formes (au moins une). */
export function spawnObject(
  weights: readonly number[],
  viewAt: ViewAt,
  random: Random,
  placement: Placement,
): FallingObject {
  const depth = random(); // 0 = le plus proche, 1 = le plus loin
  const z = NEAREST_Z + depth * (FARTHEST_Z - NEAREST_Z);
  const size = between(random, MIN_SIZE, MAX_SIZE);
  const { halfWidth, halfHeight } = viewAt(z);
  // Les lointains traversent plus lentement (effet de profondeur), avec un peu de hasard
  const crossing = Math.min(
    SLOWEST_CROSSING,
    FASTEST_CROSSING + depth * (SLOWEST_CROSSING - FASTEST_CROSSING) + between(random, -2, 2),
  );
  const distance = 2 * (halfHeight + margin(size));
  return {
    shape: pickShape(weights, random),
    baseX: between(random, -halfWidth, halfWidth),
    y: startY(placement, halfHeight, size, random),
    z,
    size,
    fallSpeed: distance / Math.max(FASTEST_CROSSING, crossing),
    rotation: [random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2],
    spin: [between(random, -MAX_SPIN, MAX_SPIN), between(random, -MAX_SPIN, MAX_SPIN), between(random, -MAX_SPIN, MAX_SPIN)],
    swayAmplitude: between(random, 0.1, MAX_SWAY),
    swaySpeed: between(random, 0.3, 0.7),
    swayPhase: random() * Math.PI * 2,
    age: 0,
  };
}

/** Fait avancer un objet de `dt` secondes (chute + rotation). `speed` = multiplicateur du mode. */
export function stepObject(object: FallingObject, dt: number, speed: number): void {
  object.age += dt;
  object.y -= object.fallSpeed * speed * dt;
  for (let axis = 0; axis < 3; axis++) object.rotation[axis] += object.spin[axis] * speed * dt;
}

/** Position horizontale réelle, balancement compris (une sinusoïde douce). */
export function currentX(object: FallingObject): number {
  return object.baseX + Math.sin(object.age * object.swaySpeed + object.swayPhase) * object.swayAmplitude;
}

/** Vrai quand l'objet est entièrement sorti par le bas de l'écran. */
export function isBelowScreen(object: FallingObject, viewAt: ViewAt): boolean {
  return object.y < -(viewAt(object.z).halfHeight + margin(object.size));
}

/** Crée les objets du démarrage, répartis sur tout l'écran. */
export function createObjects(
  count: number,
  weights: readonly number[],
  viewAt: ViewAt,
  random: Random,
): FallingObject[] {
  if (weights.length === 0) return []; // aucune forme utilisable : rien ne tombe
  return Array.from({ length: count }, () => spawnObject(weights, viewAt, random, "anywhere"));
}

/** Avance les `active` premiers objets et remplace en haut ceux qui sont sortis en bas. */
export function updateObjects(
  objects: FallingObject[],
  active: number,
  dt: number,
  speed: number,
  weights: readonly number[],
  viewAt: ViewAt,
  random: Random,
): void {
  for (let i = 0; i < active; i++) {
    stepObject(objects[i], dt, speed);
    if (isBelowScreen(objects[i], viewAt)) objects[i] = spawnObject(weights, viewAt, random, "top");
  }
}
