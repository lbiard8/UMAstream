// Fond animé (objets 3D qui tombent derrière la page) : UN seul rôle, décider s'il tourne et le piloter.
//
// - L'utilisateur peut le couper avec la case « Animation de fond » (en bas de page) : le choix est retenu.
// - Il est coupé d'office si le système demande moins d'animations (« réduire les animations »).
// - Le code 3D est dans un fichier à part (public/background.js), téléchargé SEULEMENT si le fond est
//   activé : la page reste légère pour ceux qui le coupent.
//
// Ce fichier ne connaît pas Three.js : seulement le contrat de client/background/api.ts (principe « D »).

import type { BackgroundController, BackgroundMode, StartBackground } from "./background/api.js";
import { loadPref, savePref } from "./core/prefs.js";

const PREF_KEY = "background";

/** Le mode voulu par la page ("normal" à l'accueil, "eco" pendant un stream), retenu même fond coupé. */
let wantedMode: BackgroundMode = "normal";
/** Le fond en marche (null = arrêté, pas encore chargé, ou impossible à lancer). */
let controller: BackgroundController | null = null;
/** Numéro du dernier démarrage demandé : sert à ignorer un chargement devenu inutile (case décochée entre-temps). */
let startRequest = 0;

/** À appeler une fois au chargement de la page (les deux modes). */
export function setupBackground(): void {
  const canvas = document.getElementById("background-canvas") as HTMLCanvasElement | null;
  const toggle = document.getElementById("background-toggle") as HTMLInputElement | null;
  if (!canvas || !toggle) return;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // Activé par défaut ; "off" seulement si l'utilisateur l'a décoché une fois
  const userWantsIt = () => loadPref(PREF_KEY) !== "off";

  /** Met la case et le fond d'accord avec les préférences (utilisateur + système). */
  const apply = () => {
    toggle.disabled = reducedMotion.matches; // le système l'interdit : la case ne sert à rien
    toggle.title = reducedMotion.matches ? "Coupée : ton système demande de réduire les animations" : "";
    toggle.checked = !reducedMotion.matches && userWantsIt();
    if (toggle.checked) void start(canvas);
    else {
      stop();
      canvas.hidden = true; // pas de dernière image figée derrière la page
    }
  };

  toggle.addEventListener("change", () => {
    savePref(PREF_KEY, toggle.checked ? "on" : "off");
    apply();
  });
  // L'utilisateur peut changer « réduire les animations » pendant que la page est ouverte
  reducedMotion.addEventListener("change", apply);

  apply();
}

/** Change le mode du fond. Retenu s'il n'est pas lancé : il démarrera directement dans ce mode. */
export function setBackgroundMode(mode: BackgroundMode): void {
  wantedMode = mode;
  controller?.setMode(mode);
}

/** Télécharge le code 3D (la première fois) et lance l'animation. Aucune erreur ne remonte à la page. */
async function start(canvas: HTMLCanvasElement) {
  if (controller) return; // déjà en marche
  const request = ++startRequest;
  try {
    // Adresse calculée (et non écrite en dur) : esbuild ne cherche donc pas à intégrer
    // background.js dans app.js, il reste un fichier à part chargé à la demande.
    const url = new URL("background.js", location.href).href;
    const module = (await import(url)) as { startBackground: StartBackground };
    // Case décochée (ou relancée) pendant le téléchargement : on ne démarre pas
    if (request !== startRequest || controller) return;
    controller = module.startBackground({ canvas, mode: wantedMode });
    canvas.hidden = false;
  } catch (err) {
    // WebGL absent, fichier manquant… : pas de fond, mais la page marche normalement
    console.warn("Animation de fond indisponible :", err);
    canvas.hidden = true;
  }
}

/** Arrête l'animation et libère la carte graphique. */
function stop() {
  startRequest++; // annule un démarrage en cours de téléchargement
  controller?.stop();
  controller = null;
}
