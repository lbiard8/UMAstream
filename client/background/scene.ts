// La scène 3D : moteur de rendu, caméra, lumières, matériaux « dessin animé » et contour.
//
// Elle ne sait pas comment les objets bougent (falling.ts) : on lui donne des positions, elle dessine.
//
// Astuce de performance : chaque forme n'est envoyée qu'UNE fois à la carte graphique (InstancedMesh) ;
// la carte la redessine à chaque position demandée. 28 objets = 2 « dessins » par forme, pas 56.

import {
  BackSide,
  BufferAttribute,
  Color,
  DataTexture,
  DirectionalLight,
  Euler,
  Fog,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  PerspectiveCamera,
  Quaternion,
  RedFormat,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from "three";
import type { FallingObject, ViewAt } from "./falling.js";
import { currentX } from "./falling.js";
import type { ShapeDefinition } from "./shapes/types.js";

/** Couleur du fond de la page : les objets lointains se fondent dedans (brume). */
const PAGE_COLOR = 0x0f1115;
/** Couleur du contour sombre (violet très foncé, plus doux que du noir). */
const OUTLINE_COLOR = 0x1a1030;
/** Épaisseur du contour, en unités de la forme (rayon ~1) : elle grandit avec l'objet. */
const OUTLINE_THICKNESS = 0.035;
/** Couleur par défaut si une forme n'a pas de couleurs par sommet (pastel lavande). */
const FALLBACK_COLOR = new Color(0xc9b8f0);
const CAMERA_FOV = 50; // degrés, angle de vue vertical

/** Une forme prête à dessiner : l'objet coloré et son contour, qui partagent les positions. */
interface ShapeMesh {
  body: InstancedMesh;
  outline: InstancedMesh;
}

export interface BackgroundScene {
  /** Poids des formes utilisables (même ordre que les numéros de forme des objets). */
  weights: readonly number[];
  viewAt: ViewAt;
  /** Adapte le rendu à la taille de la fenêtre et à la densité de pixels voulue. */
  resize(pixelRatio: number): void;
  /** Place les `active` premiers objets puis dessine une image. */
  draw(objects: readonly FallingObject[], active: number): void;
  /** Libère tout ce qui est sur la carte graphique et vide le canvas. */
  dispose(): void;
}

/** Petite image de 3 pixels (sombre, moyen, clair) : l'éclairage passe par paliers, comme un dessin animé. */
function createToonGradient(): DataTexture {
  // 3 paliers clairs : même à l'ombre, les couleurs pastel restent vives sur la page sombre
  const tones = new Uint8Array([175, 225, 255]);
  const texture = new DataTexture(tones, tones.length, 1, RedFormat);
  texture.minFilter = NearestFilter; // pas de fondu entre les paliers
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Matériau du contour : sombre, on ne voit que ses faces ARRIÈRE, gonflées le long des normales. */
function createOutlineMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: OUTLINE_COLOR, side: BackSide });
  // On modifie le programme de la carte graphique : chaque sommet est poussé vers l'extérieur.
  // L'objet coloré, dessiné par-dessus, cache le centre : il ne reste qu'un liseré autour.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `vec3 transformed = position + normalize(normal) * ${OUTLINE_THICKNESS.toFixed(3)};`,
    );
  };
  return material;
}

/** Vrai si la géométrie a au moins un triangle (les formes « à faire » sont encore vides). */
function hasTriangles(geometry: BufferGeometry): boolean {
  const position = geometry.getAttribute("position");
  return position !== undefined && position.count >= 3;
}

/** Complète une forme incomplète (normales, couleurs) pour qu'elle ne s'affiche pas noire. */
function completeGeometry(geometry: BufferGeometry): void {
  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  if (!geometry.getAttribute("color")) {
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) FALLBACK_COLOR.toArray(colors, i * 3);
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
  }
}

/** Crée l'objet coloré et son contour pour une forme, avec `capacity` exemplaires au plus. */
function createShapeMesh(
  geometry: BufferGeometry,
  bodyMaterial: MeshToonMaterial,
  outlineMaterial: MeshBasicMaterial,
  capacity: number,
): ShapeMesh {
  const body = new InstancedMesh(geometry, bodyMaterial, capacity);
  const outline = new InstancedMesh(geometry, outlineMaterial, capacity);
  outline.instanceMatrix = body.instanceMatrix; // mêmes positions : une seule mise à jour par image
  for (const mesh of [body, outline]) {
    mesh.count = 0;
    // Les objets bougent sans cesse : le calcul « est-ce visible ? » de Three.js serait faux
    mesh.frustumCulled = false;
  }
  outline.renderOrder = 0;
  body.renderOrder = 1;
  return { body, outline };
}

/** Lumières douces : un ciel clair et un sol lavande (hémisphère) + une lumière principale en haut à gauche.
 * Assez fortes pour que les couleurs pastel restent vives sur la page sombre. */
function addLights(scene: Scene): void {
  scene.add(new HemisphereLight(0xffffff, 0xa898d0, 1.9));
  const sun = new DirectionalLight(0xffffff, 2.0);
  sun.position.set(-3, 4, 5);
  scene.add(sun);
}

/** Crée la scène sur le canvas fourni. `capacity` = nombre maximal d'objets d'une même forme. */
export function createScene(
  canvas: HTMLCanvasElement,
  shapes: readonly ShapeDefinition[],
  capacity: number,
): BackgroundScene {
  // alpha : le canvas est transparent, on voit le fond de la page à travers
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);

  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 60);
  const scene = new Scene();
  // Brume : les objets lointains se fondent dans la couleur de la page (plus discrets)
  // (la brume commence derrière les objets proches, pour ne pas ternir leurs couleurs)
  scene.fog = new Fog(PAGE_COLOR, 15, 42);
  addLights(scene);

  const gradient = createToonGradient();
  const bodyMaterial = new MeshToonMaterial({ vertexColors: true, gradientMap: gradient });
  const outlineMaterial = createOutlineMaterial();

  // Une forme vide (pas encore dessinée) est ignorée : elle n'apparaît jamais
  const usable = shapes
    .map((shape) => ({ shape, geometry: shape.createGeometry() }))
    .filter(({ geometry }) => {
      if (hasTriangles(geometry)) return true;
      geometry.dispose();
      return false;
    });
  const meshes = usable.map(({ geometry }) => {
    completeGeometry(geometry);
    const mesh = createShapeMesh(geometry, bodyMaterial, outlineMaterial, capacity);
    scene.add(mesh.outline, mesh.body);
    return mesh;
  });

  const viewAt: ViewAt = (z) => {
    const halfHeight = Math.tan((CAMERA_FOV * Math.PI) / 360) * (camera.position.z - z);
    return { halfHeight, halfWidth: halfHeight * camera.aspect };
  };

  // Objets réutilisés à chaque image (éviter d'en créer 28 par image)
  const matrix = new Matrix4();
  const position = new Vector3();
  const rotation = new Euler();
  const quaternion = new Quaternion();
  const scale = new Vector3();

  const placeObjects = (objects: readonly FallingObject[], active: number) => {
    const counts = meshes.map(() => 0);
    for (let i = 0; i < active; i++) {
      const object = objects[i];
      const mesh = meshes[object.shape];
      position.set(currentX(object), object.y, object.z);
      quaternion.setFromEuler(rotation.set(...object.rotation));
      scale.setScalar(object.size);
      mesh.body.setMatrixAt(counts[object.shape]++, matrix.compose(position, quaternion, scale));
    }
    meshes.forEach((mesh, shape) => {
      mesh.body.count = mesh.outline.count = counts[shape];
      mesh.body.instanceMatrix.needsUpdate = true;
    });
  };

  return {
    weights: usable.map(({ shape }) => shape.weight),
    viewAt,
    resize(pixelRatio) {
      const width = window.innerWidth;
      const height = window.innerHeight;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false); // false : la taille à l'écran reste celle du CSS
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    },
    draw(objects, active) {
      placeObjects(objects, active);
      renderer.render(scene, camera);
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.body.geometry.dispose();
        mesh.body.dispose();
        mesh.outline.dispose();
      }
      bodyMaterial.dispose();
      outlineMaterial.dispose();
      gradient.dispose();
      renderer.clear(); // canvas vide (transparent)
      renderer.dispose();
    },
  };
}
