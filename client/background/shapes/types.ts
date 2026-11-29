// Contrat d'un objet qui tombe (un cristal, un fer à cheval…).
//
// Chaque objet est un fichier de ce dossier qui exporte une ShapeDefinition, inscrite dans index.ts.
// Ajouter un objet = ajouter un fichier + une ligne dans index.ts, sans toucher à la scène
// (principe « O » de SOLID).

import type { BufferGeometry } from "three";

export interface ShapeDefinition {
  /** Nom court, unique (ex. "crystal"). */
  id: string;
  /**
   * La forme 3D, en UN seul morceau (les parties fusionnées) :
   *  - centrée sur l'origine, tenant dans une sphère de rayon ~1 (la scène règle la taille) ;
   *  - avec des normales correctes (éclairage « dessin animé » + contour) ;
   *  - avec un attribut de couleur par sommet nommé "color" (3 composantes, 0 à 1) : c'est lui qui
   *    donne les couleurs, la scène utilise un matériau avec vertexColors.
   * Appelée une seule fois : la scène réutilise la forme pour tous les exemplaires (instances).
   */
  createGeometry(): BufferGeometry;
  /** Fréquence d'apparition relative (ex. 2 = deux fois plus souvent qu'un objet de poids 1). */
  weight: number;
}
