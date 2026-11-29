// Choix de l'écran dans l'appli de bureau.
// Electron n'a pas la fenêtre de choix de Chrome : la page affiche la nôtre (miniatures), puis
// demande la source choisie ; getDisplayMedia() déclenche ensuite le gestionnaire installé ici, qui la fournit.

import { app, desktopCapturer, shell, systemPreferences, type Session } from "electron";
import type { ScreenSource } from "../shared/app-bridge.js";
import type { WindowHelper } from "./native-helper.js";
import type { PlatformInfo } from "./platform.js";

/** Message montré tel quel dans la page quand macOS refuse l'enregistrement de l'écran. */
export const SCREEN_PERMISSION_MESSAGE =
  "macOS n'autorise pas encore UMAstream à enregistrer l'écran. Dans Réglages Système (ouverts à l'instant), " +
  "active UMAstream dans « Enregistrement de l'écran », puis quitte UMAstream (Cmd+Q) et relance-le.";

export class ScreenSources {
  private selectedSourceId: string | null = null;

  /** windows : pour proposer (et rouvrir) les fenêtres réduites ; platform : pour la fenêtre d'Apple. */
  constructor(
    private readonly windows: WindowHelper,
    private readonly platform: PlatformInfo,
  ) {}

  /** La page doit-elle sauter sa propre fenêtre de choix (le système affiche la sienne) ? */
  usesSystemPicker(): boolean {
    return this.platform.usesSystemPicker();
  }

  /** Branche le choix sur les getDisplayMedia() de la page. */
  install(session: Session) {
    session.setDisplayMediaRequestHandler(async (_request, callback) => {
      const id = this.selectedSourceId;
      this.selectedSourceId = null; // une sélection = un seul partage
      const sources = id ? await desktopCapturer.getSources({ types: ["screen", "window"] }) : [];
      const source = sources.find((s) => s.id === id);
      // Sans source : getDisplayMedia() échoue dans la page, comme une fenêtre de choix annulée
      callback(source ? { video: source } : {});
    }, { useSystemPicker: this.platform.usesSystemPicker() });
    // useSystemPicker : sur macOS 15+, macOS affiche SA fenêtre de partage d'écran à chaque
    // getDisplayMedia() et ce gestionnaire n'est pas appelé (ailleurs, l'option est ignorée).
  }

  /** Écrans et fenêtres partageables, avec une miniature. */
  async list(): Promise<ScreenSource[]> {
    this.ensureScreenPermission();
    const sources = await desktopCapturer.getSources({
      types: ["screen", "window"],
      thumbnailSize: { width: 320, height: 180 },
    });
    const capturable: ScreenSource[] = sources
      .filter((s) => s.name !== "UMAstream") // inutile de proposer notre propre fenêtre
      .map((s) => ({
        id: s.id,
        name: s.name,
        kind: s.id.startsWith("screen:") ? "screen" : "window",
        thumbnail: s.thumbnail.toDataURL(),
      }));

    // Fenêtres réduites : Electron ne les propose pas (Windows ne capture pas une fenêtre réduite).
    // On les ajoute, avec l'icône de leur programme ; les choisir les rouvrira (voir select).
    const minimized = await this.windows.listMinimizedWindows();
    const known = new Set(capturable.map((s) => s.id.split(":")[1])); // "window:<hwnd>:0" -> hwnd
    for (const win of minimized) {
      if (known.has(String(win.hwnd)) || win.title === "UMAstream") continue;
      let thumbnail = "";
      try {
        if (win.path) thumbnail = (await app.getFileIcon(win.path, { size: "large" })).toDataURL();
      } catch {
        /* pas d'icône : la fenêtre de choix affichera juste le titre */
      }
      capturable.push({ id: `minimized:${win.hwnd}`, name: win.title, kind: "window", thumbnail, minimized: true });
    }
    return capturable;
  }

  /** Choisit la source que le prochain getDisplayMedia() capturera. */
  async select(id: string) {
    if (!id.startsWith("minimized:")) {
      this.selectedSourceId = id;
      return;
    }
    // Fenêtre réduite : on la rouvre (sans qu'elle passe devant UMAstream), puis on attend qu'Electron
    // la voie apparaître dans ses sources ; son identifiant est alors "window:<hwnd>:…"
    const hwnd = id.slice("minimized:".length);
    if (!/^\d+$/.test(hwnd)) throw new Error("Fenêtre invalide");
    await this.windows.restoreWindow(hwnd);
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const sources = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: 0, height: 0 } });
      const source = sources.find((s) => s.id.startsWith(`window:${hwnd}:`));
      if (source) {
        this.selectedSourceId = source.id;
        return;
      }
    }
    throw new Error("Impossible de rouvrir cette fenêtre : rouvre-la toi-même, puis réessaie.");
  }

  /**
   * macOS : si l'enregistrement de l'écran a été refusé, chaque demande de miniatures relancerait la
   * question en boucle. On s'arrête net, on ouvre le bon réglage et on explique quoi faire.
   * (« not-determined » = jamais demandé : on laisse macOS poser la question une fois.)
   */
  private ensureScreenPermission() {
    const settings = this.platform.screenPermissionSettings;
    if (!settings) return;
    const status = systemPreferences.getMediaAccessStatus("screen");
    if (status === "denied" || status === "restricted") {
      void shell.openExternal(settings);
      throw new Error(SCREEN_PERMISSION_MESSAGE);
    }
  }
}
