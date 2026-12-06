"use client";

import { useEffect, useRef, useState } from "react";
import { LogOut, X } from "lucide-react";

import { EntrerEnDemo } from "@/components/hal/entrer-demo";
import { ReglageService } from "@/components/hal/mon-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ApiError,
  getDemoState,
  getSession,
  login,
  logout,
  type SceneDemo,
  type SessionResponse,
} from "@/lib/api";
import { nomAffiche } from "@/lib/hal/demo";
import { cn } from "@/lib/utils";

/** Comptes de démo ouverts en un appui (scènes de docs/API.md, mode rejoué). */
const COMPTES_DEMO: {
  scene: SceneDemo["nom"];
  nom: string;
  role: string;
  niveau: string;
}[] = [
  { scene: "stagiaire", nom: "Camille", role: "Stagiaire", niveau: "N1" },
  {
    scene: "referent",
    nom: "Nadia",
    role: "Référente formation",
    niveau: "N3",
  },
];

/**
 * En-tête : qui parle et où. Un appui ouvre le menu du compte, qui sort de la droite :
 * compte connecté, changement de compte, déconnexion.
 */
export function MenuCompte({ qui, ou }: { qui: string; ou: string }) {
  const [ouvert, setOuvert] = useState(false);

  // Le texte lui-même ouvre le compte : pas d'icône de plus dans l'en-tête (V2-4).
  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        aria-haspopup="dialog"
        aria-label={`${qui}, ${ou}. Ouvrir le compte`}
        className="-mr-2 ml-auto min-h-11 min-w-0 rounded-md px-2 py-1 text-right text-[13px] leading-[1.35] text-muted-foreground transition-colors duration-150 ease-hal hover:bg-sunk"
      >
        <strong className="block font-semibold text-ink">{qui}</strong>
        {ou}
      </button>
      {ouvert && <Tiroir qui={qui} onFermer={() => setOuvert(false)} />}
    </>
  );
}

function Tiroir({ qui, onFermer }: { qui: string; onFermer: () => void }) {
  const fenetre = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [liens, setLiens] = useState<Partial<Record<string, string>>>({});
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    const d = fenetre.current;
    if (d && !d.open) d.showModal();
    let actif = true;
    getSession().then(
      (s) => actif && setSession(s),
      () => undefined,
    );
    getDemoState().then(
      (d) =>
        actif &&
        d.scenes_actives &&
        setLiens(
          Object.fromEntries((d.scenes ?? []).map((s) => [s.nom, s.lien])),
        ),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  const utilisateur = session?.utilisateur ?? null;
  const ici = typeof window === "undefined" ? "/" : window.location.pathname;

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
      window.location.reload();
    } catch (cause) {
      setErreur(
        cause instanceof ApiError
          ? cause.message
          : "La connexion a échoué. Vérifie l'identifiant, puis réessaie.",
      );
      setEnCours(false);
    }
  }

  async function deconnecter() {
    setEnCours(true);
    try {
      await logout();
    } finally {
      window.location.reload();
    }
  }

  return (
    <dialog
      ref={fenetre}
      aria-labelledby="titre-compte"
      // La fenêtre « Mon service » s'ouvre depuis ce panneau : sa fermeture ne ferme pas le panneau.
      onClose={(e) => {
        if (e.target === e.currentTarget) onFermer();
      }}
      onClick={(e) => {
        // Un appui sur le fond ferme le menu.
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="tiroir m-0 ml-auto h-dvh max-h-dvh w-[min(92vw,380px)] max-w-none border-l border-line bg-surface p-0 text-ink"
    >
      <div className="flex h-full flex-col gap-6 overflow-y-auto p-5 *:shrink-0">
        <div className="flex items-start justify-between gap-4">
          <h2 id="titre-compte" className="text-xl leading-tight font-bold">
            Compte
          </h2>
          <button
            type="button"
            aria-label="Fermer"
            onClick={() => fenetre.current?.close()}
            className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-150 ease-hal hover:bg-sunk"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <section
          aria-label="Qui tient l'écran"
          className="rounded-lg bg-sunk p-4"
        >
          <p className="text-[13px] font-semibold text-muted-foreground">
            {utilisateur ? "Compte connecté" : "Qui tient l'écran"}
          </p>
          {/* Le même nom que l'en-tête (O30) : compte connecté, session de démo, ou personne de la démo. */}
          <p className="mt-0.5 font-semibold">
            {session ? nomAffiche(session, qui) : "…"}
          </p>
          <p className="text-sm text-muted-foreground">
            Niveau <span className="font-mono">{session?.niveau ?? 1}</span>.
            Une source au-dessus de ton niveau n&apos;est jamais citée.
          </p>
          {session && !utilisateur && !session.demo && (
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              Aucun compte connecté : chaque écran garde sa personne de démo.
            </p>
          )}
          {session?.demo && (
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              Tu vois la démo enregistrée : rien n&apos;est écrit sur le
              serveur.
            </p>
          )}
          {(utilisateur || session?.demo) && (
            <Button
              variant="outline"
              onClick={deconnecter}
              disabled={enCours}
              className="mt-3 h-11"
            >
              <LogOut aria-hidden />
              Se déconnecter
            </Button>
          )}
        </section>

        <ReglageService />

        {/* Après la lecture de la session : pas de bouton qui apparaît puis disparaît. */}
        {session && !session.demo && (
          <section aria-labelledby="titre-entrer-demo">
            <h3
              id="titre-entrer-demo"
              className="mb-2 text-[15px] font-semibold"
            >
              Démo
            </h3>
            <EntrerEnDemo onEntre={() => window.location.reload()} />
          </section>
        )}

        {COMPTES_DEMO.some((c) => liens[c.scene]) && (
          <section aria-labelledby="titre-demo">
            <h3 id="titre-demo" className="mb-2 text-[15px] font-semibold">
              Comptes de démo
            </h3>
            <ul className="flex flex-col gap-2">
              {COMPTES_DEMO.map((c) => {
                const lien = liens[c.scene];
                if (!lien) return null;
                const actif = utilisateur?.role === c.scene;
                return (
                  <li key={c.scene}>
                    <a
                      href={`${lien}?vers=${encodeURIComponent(ici)}`}
                      aria-current={actif || undefined}
                      className={cn(
                        "flex min-h-12 items-center justify-between gap-3 rounded-md border border-line-strong px-3.5 py-2.5 transition-colors duration-150 ease-hal hover:bg-sunk",
                        actif && "border-ink",
                      )}
                    >
                      <span>
                        <span className="block font-semibold">
                          Se connecter comme {c.nom}
                        </span>
                        <span className="text-[13px] text-muted-foreground">
                          {c.role}
                        </span>
                      </span>
                      <span className="font-mono text-[13px] text-muted-foreground">
                        {c.niveau}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <form onSubmit={connecter} className="flex flex-col gap-4">
          <h3 className="text-[15px] font-semibold">Autre compte</h3>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="compte-identifiant"
              className="text-sm font-semibold"
            >
              Identifiant
            </label>
            <Input
              id="compte-identifiant"
              name="identifiant"
              autoComplete="username"
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="compte-mot-de-passe"
              className="text-sm font-semibold"
            >
              Mot de passe
            </label>
            <Input
              id="compte-mot-de-passe"
              name="mot_de_passe"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          {erreur && (
            <p role="alert" className="font-medium text-haute-text">
              {erreur}
            </p>
          )}
          <Button type="submit" disabled={enCours} className="self-start">
            Se connecter
          </Button>
        </form>
      </div>
    </dialog>
  );
}
