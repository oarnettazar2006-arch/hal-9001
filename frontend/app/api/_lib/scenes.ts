// Demo scenes (O16): one link puts a visitor straight into a known state of the
// demo, for the battles (3 to 4 rounds before the same jury, one angle per round).
//
// A scene is the demo cookie hal_demo (steps of O12) plus, for two of them, a
// demo account signed in (hal_session of O15). Nothing changes on any server:
// each visitor keeps their own state in their own cookies.
// Used by the replay mode, and by auto when it replays. ECHO_MODE=live, or
// HAL_DEMO_SCENES=0: the scenes are off (404).
import { echoMode } from "./relay";
import { demoStepList, readDemoSteps, type DemoStep } from "./replay";
import { sessionIdentifiant } from "./session";

export type Scene = {
  nom: string;
  titre: string;
  etapes: DemoStep[];
  /** Demo account signed in by the scene; null signs the visitor out. */
  compte: string | null;
  /** Page the scene opens when the link gives no ?vers=. */
  page: string;
};

const ALL_STEPS: DemoStep[] = ["lena", "resolu", "boucle"];

export const SCENES: Scene[] = [
  { nom: "depart", titre: "Départ : rien fait", etapes: [], compte: null, page: "/direct" },
  { nom: "apres-lena", titre: "Fiche de Léna validée", etapes: ["lena"], compte: null, page: "/direct" },
  {
    nom: "apres-marc",
    titre: "Réparation de Marc validée, Léna dans « réglé »",
    etapes: ["lena", "resolu"],
    compte: null,
    page: "/direct",
  },
  {
    nom: "boucle",
    titre: "Fiche « Retour terrain » validée, citée en Formation",
    etapes: ALL_STEPS,
    compte: null,
    page: "/formation",
  },
  {
    nom: "referent",
    titre: "Connectée en référente (niveau 3) : réponse cybersécurité citée",
    etapes: ALL_STEPS,
    compte: "referent",
    page: "/formation",
  },
  {
    nom: "stagiaire",
    titre: "Connectée en stagiaire (niveau 1) : « Je ne sais pas. »",
    etapes: ALL_STEPS,
    compte: "stagiaire",
    page: "/formation",
  },
  {
    // O32: Michel's door video « à revoir » after the loop; Nadia uploads
    // « Procédure porte, version 2 », which replaces it; the door question then cites it.
    nom: "depot",
    titre: "Référente (niveau 3) : vidéo de Michel à revoir, dépôt de la version 2",
    etapes: [...ALL_STEPS, "revoir"],
    compte: "referent",
    page: "/formation",
  },
];

export function scenesEnabled(): boolean {
  if (process.env.HAL_DEMO_SCENES?.trim() === "0") return false;
  return echoMode() !== "live";
}

export function findScene(nom: string): Scene | null {
  return SCENES.find((scene) => scene.nom === nom.trim().toLowerCase()) ?? null;
}

/**
 * Where to go after the scene: a page of this site only. A full URL, "//host",
 * a backslash or a control character falls back to the scene's page (no open redirect).
 */
export function safeTarget(raw: string | null, fallback: string): string {
  if (!raw) return fallback;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return fallback;
  return value;
}

/** The scene matching the visitor's cookies exactly, or null (a state reached by hand). */
export function currentScene(cookieHeader: string | null): string | null {
  const steps = demoStepList(readDemoSteps(cookieHeader)).join(".");
  const account = sessionIdentifiant(cookieHeader);
  const match = SCENES.find((scene) => scene.etapes.join(".") === steps && scene.compte === account);
  return match?.nom ?? null;
}
