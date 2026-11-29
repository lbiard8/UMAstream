// Contrat du fond animé (objets 3D qui tombent derrière la page).
//
// Le code 3D (Three.js) est compilé À PART, dans public/background.js, et chargé seulement si
// l'animation est activée (client/background-loader.ts). La page ne connaît que ces types :
// elle ne dépend pas de Three.js (principe « D » de SOLID).

/**
 * - "normal" : à l'accueil, animation complète ;
 * - "eco"    : pendant un stream (ou quand un spectateur regarde) : moins d'objets, 30 images/s
 *              au plus, pour laisser la puissance à l'encodage / au décodage de la vidéo.
 */
export type BackgroundMode = "normal" | "eco";

export interface BackgroundOptions {
  /** Le canvas plein écran, derrière la page (créé par main-page.html). */
  canvas: HTMLCanvasElement;
  mode: BackgroundMode;
}

/** Ce que la page peut faire avec le fond une fois lancé. */
export interface BackgroundController {
  setMode(mode: BackgroundMode): void;
  /** Arrête l'animation et libère la carte graphique (bouton « Animation de fond » décoché). */
  stop(): void;
}

/** Ce qu'exporte public/background.js. */
export type StartBackground = (options: BackgroundOptions) => BackgroundController;
