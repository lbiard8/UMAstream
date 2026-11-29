// Code du navigateur (point d'entrée). Deux modes :
//  - streamer   : pas de ?room= dans l'URL -> on capture l'écran et on crée un salon (streamer/)
//  - spectateur : URL avec ?room=xxxx      -> on rejoint le salon et on affiche la vidéo (viewer/)

import { setupBackground } from "./background-loader.js";
import { setupPasswordToggles } from "./core/password-toggle.js";
import { startStreamerMode } from "./streamer/streamer-mode.js";
import { startViewerMode } from "./viewer/viewer-mode.js";

setupPasswordToggles(); // boutons « œil » des mots de passe (les deux modes en ont un)
setupBackground(); // fond animé 3D derrière la page (case « Animation de fond » en bas)

const roomId = new URLSearchParams(location.search).get("room");
if (roomId) startViewerMode(roomId);
// window.umastreamApp : présent seulement dans l'application de bureau (voir shared/app-bridge.ts
// et electron/preload.ts). Dans le navigateur, il vaut undefined et la page fonctionne comme avant.
else startStreamerMode(window.umastreamApp);
