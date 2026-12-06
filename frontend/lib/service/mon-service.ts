// "Mon service": the agent's shift (arrival, departure), kept in sessionStorage.
// The shift defines everything on Direct: the brief starts where the previous
// shift ended, and nothing after the departure is shown.
import { useSyncExternalStore } from "react";

import type { BriefResponse } from "@/lib/api";

export type MonService = { arrivee: string; depart: string };

/** Demo default: Quentin takes his night shift at 19:00, until 07:00. */
export const SERVICE_PAR_DEFAUT: MonService = { arrivee: "19:00", depart: "07:00" };

/**
 * Day of the shift. Fixed on the demo day so that the mocks and the replayed
 * answers (all dated 05.12) stay inside the window. For the live final on
 * Sunday, set "2026-12-06", or null to follow the real date.
 */
export const JOUR_DEMO: string | null = "2026-12-05";

const CLE = "hal-mon-service";
const ecouteurs = new Set<() => void>();
let cache: { brut: string | null; valeur: MonService } = {
  brut: null,
  valeur: SERVICE_PAR_DEFAUT,
};

function lire(): MonService {
  const brut = sessionStorage.getItem(CLE);
  if (brut === cache.brut) return cache.valeur;
  let valeur = SERVICE_PAR_DEFAUT;
  try {
    const v = brut ? (JSON.parse(brut) as Partial<MonService>) : null;
    if (v && heureValide(v.arrivee) && heureValide(v.depart)) {
      valeur = { arrivee: v.arrivee, depart: v.depart };
    }
  } catch {
    // Unreadable value: default shift.
  }
  cache = { brut, valeur };
  return valeur;
}

function abonner(rappel: () => void) {
  ecouteurs.add(rappel);
  return () => ecouteurs.delete(rappel);
}

export function heureValide(h: unknown): h is string {
  return typeof h === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
}

/** Current shift, shared by every component, kept for the browser session. */
export function useMonService(): MonService {
  return useSyncExternalStore(abonner, lire, () => SERVICE_PAR_DEFAUT);
}

export function enregistrerService(service: MonService) {
  sessionStorage.setItem(CLE, JSON.stringify(service));
  ecouteurs.forEach((rappel) => rappel());
}

/** "2026-12-06": the date in Paris at this moment. */
function jourParis(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(ms));
}

function jourCourant(): string {
  if (JOUR_DEMO) return JOUR_DEMO;
  return jourParis(Date.now());
}

const JOUR_MS = 24 * 60 * 60 * 1000;

function iso(ms: number) {
  // Europe/Paris in December: UTC+1.
  const d = new Date(ms + 60 * 60 * 1000).toISOString().slice(0, 19);
  return `${d}+01:00`;
}

export type Creneau = {
  /** Arrival of this shift. */
  debut: string;
  /** Departure (next day for a night shift). */
  fin: string;
  /** End of the previous shift (same slot, one day earlier): start of the handover. */
  finPrecedent: string;
  /** Departure is the next day. */
  deNuit: boolean;
};

function creneauDuJour(service: MonService, jour: string): Creneau {
  const debut = Date.parse(`${jour}T${service.arrivee}:00+01:00`);
  let fin = Date.parse(`${jour}T${service.depart}:00+01:00`);
  const deNuit = fin <= debut;
  if (deNuit) fin += JOUR_MS;
  return { debut: iso(debut), fin: iso(fin), finPrecedent: iso(fin - JOUR_MS), deNuit };
}

/** The shift of the demo day (JOUR_DEMO): the day the replayed answers and the mocks were recorded. */
export function creneau(service: MonService): Creneau {
  return creneauDuJour(service, jourCourant());
}

/**
 * T03, live answers: the shift of the real date, the one whose window (end of the
 * previous shift, departure) holds `maintenant`. These windows follow each other
 * day after day, so a note just validated in Informer always falls inside.
 */
export function creneauEnDirect(service: MonService, maintenant = Date.now()): Creneau {
  for (const decalage of [0, -1, 1]) {
    const c = creneauDuJour(service, jourParis(maintenant + decalage * JOUR_MS));
    if (maintenant >= Date.parse(c.finPrecedent) && maintenant <= Date.parse(c.fin)) return c;
  }
  return creneauDuJour(service, jourParis(maintenant));
}

/**
 * The shift to show for an answer of this mode (T03): live follows the real date,
 * replay and mocks keep the demo day. Before T03, a live note of 6 December fell
 * after the departure of the 5 December shift and never reached the Relève.
 */
export function creneauSelonMode(service: MonService, mode: string | null): Creneau {
  return mode === "live" ? creneauEnDirect(service) : creneau(service);
}

function dans(heure: string, c: Creneau) {
  const t = Date.parse(heure);
  return t >= Date.parse(c.finPrecedent) && t <= Date.parse(c.fin);
}

/** Keeps what happened between the end of the previous shift and my departure. */
export function filtrerBrief(brief: BriefResponse, c: Creneau): BriefResponse {
  return {
    ...brief,
    problemes: brief.problemes.filter((p) => dans(p.fiche.heure, c)),
    resolus: brief.resolus.filter((r) =>
      dans(r.fiche.resolution?.le ?? r.fiche.heure, c),
    ),
  };
}
