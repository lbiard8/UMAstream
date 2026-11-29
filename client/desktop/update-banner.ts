// Bandeau « Une nouvelle version d'UMAstream est disponible » (application de bureau, issue #31).
//
// L'appli demande à GitHub au démarrage, puis une fois par jour si elle reste ouverte. Trois boutons :
//  - Télécharger : ouvre la page de la version dans le navigateur (on y choisit le fichier de son système) ;
//  - Plus tard   : cache le bandeau jusqu'au prochain lancement ;
//  - Ignorer cette version : ne plus jamais la proposer (une version suivante le sera, elle).

import type { UpdateApi } from "../../shared/app-bridge.js";
import { $ } from "../core/dom.js";
import { loadPref, savePref } from "../core/prefs.js";

const CHECK_EVERY_MS = 24 * 60 * 60 * 1000; // une fois par jour
const IGNORED_PREF = "ignoredUpdate";

export function setupUpdateBanner(app: UpdateApi) {
  const banner = $("update-banner");
  let shownVersion: string | null = null;
  let postponed = false; // « Plus tard » : plus rien pendant ce lancement

  const check = async () => {
    if (postponed) return;
    const update = await app.checkForUpdate();
    if (!update || update.version === loadPref(IGNORED_PREF)) return;
    shownVersion = update.version;
    $("update-version").textContent = update.version; // textContent : la réponse reste du texte
    banner.hidden = false;
  };

  $("update-download").addEventListener("click", () => void app.openUpdatePage());
  $("update-later").addEventListener("click", () => {
    postponed = true;
    banner.hidden = true;
  });
  $("update-ignore").addEventListener("click", () => {
    if (shownVersion) savePref(IGNORED_PREF, shownVersion);
    banner.hidden = true;
  });

  void check();
  setInterval(() => void check(), CHECK_EVERY_MS);
}
