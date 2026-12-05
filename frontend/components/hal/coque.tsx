"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type { Fiche, Source } from "@/lib/api";

/** Qui tient l'écran, et où : affiché en haut à droite. */
export type Contexte = { qui: string; ou: string };

/** Une source ouverte dans la colonne (ordinateur) ou la fenêtre (téléphone). */
export type SourceOuverte = {
  source: Source;
  /** La fiche du signalement, quand l'écran la connaît. */
  fiche?: Fiche;
  /** Texte d'une fiche « Retour terrain », quand l'écran le connaît. */
  texte?: string;
};

type Coque = {
  /** Emplacement de la barre de chat dans le dock : chaque écran y pose la sienne. */
  emplacementBarre: HTMLElement | null;
  setEmplacementBarre: (e: HTMLElement | null) => void;
  /** Dictée en cours : les onglets se replient. */
  ecoute: boolean;
  setEcoute: (e: boolean) => void;
  contexte: Contexte | null;
  setContexte: (c: Contexte | null) => void;
  ouverte: SourceOuverte | null;
  ouvrirSource: (s: SourceOuverte) => void;
  fermerSource: () => void;
};

const CoqueContext = createContext<Coque | null>(null);

export function CoqueProvider({ children }: { children: React.ReactNode }) {
  const [emplacementBarre, setEmplacementBarre] = useState<HTMLElement | null>(
    null,
  );
  const [ecoute, setEcoute] = useState(false);
  const [contexte, setContexte] = useState<Contexte | null>(null);
  const [ouverte, setOuverte] = useState<SourceOuverte | null>(null);
  const fermerSource = useCallback(() => setOuverte(null), []);

  const valeur = useMemo(
    () => ({
      emplacementBarre,
      setEmplacementBarre,
      ecoute,
      setEcoute,
      contexte,
      setContexte,
      ouverte,
      ouvrirSource: setOuverte,
      fermerSource,
    }),
    [emplacementBarre, ecoute, contexte, ouverte, fermerSource],
  );

  return (
    <CoqueContext.Provider value={valeur}>{children}</CoqueContext.Provider>
  );
}

export function useCoque() {
  const coque = useContext(CoqueContext);
  if (!coque) throw new Error("useCoque : hors de la coque de l'app.");
  return coque;
}

/** L'écran dit qui parle et où ; l'en-tête l'affiche. En quittant l'écran, il s'efface. */
export function useContexte(qui: string, ou: string) {
  const { setContexte } = useCoque();
  useEffect(() => {
    setContexte({ qui, ou });
    return () => setContexte(null);
  }, [qui, ou, setContexte]);
}
