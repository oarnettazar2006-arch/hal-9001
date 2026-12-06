"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, login, loginDemo } from "@/lib/api";

/** Arrivée après la connexion : l'onglet Informer. */
const ARRIVEE = "/journal";

/**
 * Formulaire de la page /connexion (T02). Les champs portent `username` et
 * `current-password` : le navigateur propose d'enregistrer le mot de passe.
 * Après succès, rechargement complet vers Informer : la session est lue à neuf.
 */
export function FormulaireConnexion() {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function connecter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const champs = new FormData(e.currentTarget);
    setEnCours(true);
    setErreur(null);
    try {
      await login(
        String(champs.get("identifiant")),
        String(champs.get("mot_de_passe")),
      );
      window.location.assign(ARRIVEE);
    } catch (cause) {
      setErreur(
        cause instanceof ApiError && cause.status > 0
          ? cause.message
          : "La connexion n'aboutit pas. Vérifie le réseau, puis réessaie.",
      );
      setEnCours(false);
    }
  }

  async function entrerEnDemo() {
    setEnCours(true);
    setErreur(null);
    try {
      await loginDemo();
      window.location.assign(ARRIVEE);
    } catch (cause) {
      setErreur(
        cause instanceof ApiError && cause.status > 0
          ? cause.message
          : "La démo ne s'ouvre pas. Vérifie le réseau, puis réessaie.",
      );
      setEnCours(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={connecter} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="connexion-identifiant" className="text-sm font-semibold">
            Identifiant
          </label>
          <Input
            id="connexion-identifiant"
            name="identifiant"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="connexion-mot-de-passe" className="text-sm font-semibold">
            Mot de passe
          </label>
          <Input
            id="connexion-mot-de-passe"
            name="mot_de_passe"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {erreur && (
          <p role="alert" className="font-medium text-pretty text-haute-text">
            {erreur}
          </p>
        )}
        <Button type="submit" disabled={enCours} className="h-12 self-stretch">
          Se connecter
        </Button>
      </form>
      <button
        type="button"
        onClick={entrerEnDemo}
        disabled={enCours}
        className="min-h-11 self-start rounded-md px-1 text-[15px] text-muted-foreground underline underline-offset-4 transition-colors duration-150 ease-hal hover:text-ink disabled:opacity-50"
      >
        Entrer en démo
      </button>
    </div>
  );
}
