// « Une nouvelle version est sortie ? » (issue #31)
//
// On demande à GitHub la dernière version PUBLIÉE d'UMAstream (l'API « releases/latest » ignore les
// brouillons et les pré-versions de test), puis on la compare à la version de l'appli.
// C'est une question publique et anonyme (pas de compte, rien n'est envoyé sur l'utilisateur).
// Sans internet, ou si GitHub ne répond pas : pas de nouvelle version, l'appli continue normalement.

export interface AvailableUpdate {
  /** Numéro de la nouvelle version, sans le « v » (ex. "0.3.0"). */
  version: string;
  /** Page GitHub de cette version (vérifiée : elle est bien sur le dépôt d'UMAstream). */
  url: string;
}

const REPOSITORY = "lbiard8/UMAstream";
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
/** Seules les pages de version de NOTRE dépôt peuvent être ouvertes (on ne fait pas confiance à la réponse). */
const RELEASE_PAGE_PREFIX = `https://github.com/${REPOSITORY}/releases/`;

/**
 * a est-il plus récent que b ? Versions du type "1.2.3" ou "1.2.3-beta.1".
 * À numéro égal, une pré-version est plus ancienne que la version finale (0.2.0-beta.1 < 0.2.0).
 */
export function isNewer(a: string, b: string): boolean {
  const parse = (version: string) => {
    const [main = "", pre] = version.trim().replace(/^v/i, "").split("-", 2);
    const numbers = main.split(".").map((part) => Number.parseInt(part, 10) || 0);
    return { numbers: [numbers[0] ?? 0, numbers[1] ?? 0, numbers[2] ?? 0], pre: pre ?? null };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    if (x.numbers[i] !== y.numbers[i]) return x.numbers[i]! > y.numbers[i]!;
  }
  if (x.pre === y.pre) return false;
  if (x.pre === null) return true; // version finale > pré-version du même numéro
  if (y.pre === null) return false;
  return x.pre.localeCompare(y.pre, "en", { numeric: true }) > 0;
}

export class UpdateChecker {
  /** Dernière nouvelle version trouvée (c'est elle que « Télécharger » ouvre). */
  private latest: AvailableUpdate | null = null;

  constructor(private readonly currentVersion: string) {}

  /** Demande à GitHub s'il y a plus récent que la version de l'appli. Ne lève jamais d'erreur. */
  async check(): Promise<AvailableUpdate | null> {
    try {
      const response = await fetch(LATEST_RELEASE_API, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "UMAstream" },
        signal: AbortSignal.timeout(10_000), // pas de réponse en 10 s : on laisse tomber
      });
      if (!response.ok) return null; // aucune version publiée, limite de requêtes atteinte…
      const release = (await response.json()) as { tag_name?: unknown; html_url?: unknown };
      if (typeof release.tag_name !== "string" || typeof release.html_url !== "string") return null;
      if (!release.html_url.startsWith(RELEASE_PAGE_PREFIX)) return null; // adresse inattendue : ignorée
      const version = release.tag_name.replace(/^v/i, "");
      this.latest = isNewer(version, this.currentVersion) ? { version, url: release.html_url } : null;
      return this.latest;
    } catch {
      return null; // pas d'internet, délai dépassé, réponse illisible
    }
  }

  /** Adresse de la page à ouvrir pour « Télécharger » (null si aucune nouvelle version connue). */
  get downloadPage(): string | null {
    return this.latest?.url ?? null;
  }
}
