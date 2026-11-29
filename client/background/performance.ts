// Ce que le fond a le droit de consommer (budgets par mode), et les outils qui font respecter ce budget :
// limiteur d'images par seconde et pause quand l'onglet est caché.
//
// Aucun Three.js ici : seulement des nombres et des événements de la page.

import type { BackgroundMode } from "./api.js";

/** Ce qu'un mode autorise. */
export interface Budget {
  /** Nombre d'objets qui tombent en même temps. */
  objects: number;
  /** Images par seconde au plus (on ne dessine pas plus souvent). */
  maxFps: number;
  /** Multiplicateur de la vitesse de chute (1 = normal, < 1 = plus lent). */
  fallSpeed: number;
  /** Densité de pixels du rendu (1 = un pixel de canvas par pixel CSS). */
  pixelRatio(): number;
}

export const BUDGETS: Record<BackgroundMode, Budget> = {
  // Accueil : animation complète, mais plafonnée à 1,5 pour ne pas dessiner 4 fois plus de pixels
  // sur un écran « Retina » (la différence ne se voit pas sur des formes floues et lointaines).
  normal: {
    objects: 28,
    maxFps: 60,
    fallSpeed: 1,
    pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1.5),
  },
  // Pendant un stream : on laisse la carte graphique à l'encodage / au décodage de la vidéo.
  eco: {
    objects: 10,
    maxFps: 30,
    fallSpeed: 0.8,
    pixelRatio: () => 1,
  },
};

/** Le plus grand nombre d'objets, tous modes confondus (taille des réserves créées une seule fois). */
export const MAX_OBJECTS = Math.max(...Object.values(BUDGETS).map((budget) => budget.objects));

/** Temps maximal (en secondes) avancé d'un coup : évite un « saut » après un ralentissement. */
const MAX_STEP_SECONDS = 0.1;

/**
 * Limiteur d'images par seconde.
 * requestAnimationFrame est appelé au rythme de l'écran (60, 144 Hz…) : on saute les appels trop
 * rapprochés pour ne dessiner qu'au plus `maxFps` images par seconde.
 */
export class FrameLimiter {
  private interval = 0;
  /** Heure (ms) de la dernière image dessinée ; null = aucune depuis le démarrage ou la reprise. */
  private last: number | null = null;

  constructor(maxFps: number) {
    this.setMaxFps(maxFps);
  }

  setMaxFps(maxFps: number): void {
    this.interval = 1000 / maxFps;
  }

  /** Oublie la dernière image (après une pause) : la suivante avancera de 0 s, sans saut. */
  reset(): void {
    this.last = null;
  }

  /**
   * À appeler à chaque requestAnimationFrame avec son heure (ms).
   * Renvoie le temps écoulé en secondes s'il faut dessiner, ou null s'il est trop tôt.
   */
  next(now: number): number | null {
    if (this.last === null) {
      this.last = now;
      return 0;
    }
    const elapsed = now - this.last;
    // Petite marge (1 ms) : les appels d'un écran 60 Hz n'arrivent pas tous à 16,67 ms pile
    if (elapsed < this.interval - 1) return null;
    // On recale sur la grille des intervalles pour ne pas dériver (ex. 30 im/s sur un écran 144 Hz)
    this.last = now - (elapsed % this.interval);
    return Math.min(elapsed / 1000, MAX_STEP_SECONDS);
  }
}

/**
 * Appelle `onChange(true)` quand l'onglet est caché, `onChange(false)` quand il revient.
 * Renvoie la fonction qui retire l'écouteur.
 */
export function watchVisibility(onChange: (hidden: boolean) => void): () => void {
  const listener = () => onChange(document.hidden);
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}
