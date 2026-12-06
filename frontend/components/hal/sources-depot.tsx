"use client";

import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";

import { Fait, Note, Puce } from "@/components/hal/fil";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  changerStatut,
  deposerSource,
  listerSources,
  messageDepot,
  plusMois,
  verifierFichier,
} from "@/lib/formation/sources";
import type {
  DepotSourceRequest,
  SourceFormation,
  SourcesResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * Liste des sources du niveau 3. Elle se charge une fois ; si la route manque ou refuse
 * (niveau 1 ou 2, serveur sans O32), elle reste vide et rien ne s'affiche.
 */
export function useSources(actif: boolean) {
  const [donnees, setDonnees] = useState<SourcesResponse | null>(null);

  // Un échec du rechargement garde la dernière liste : le panneau reste ouvert, le brouillon aussi.
  // L'appelant (le panneau) dit l'échec à l'utilisateur.
  async function recharger() {
    setDonnees(await listerSources());
  }

  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    listerSources().then(
      (d) => vivant && setDonnees(d),
      () => vivant && setDonnees(null),
    );
    return () => {
      vivant = false;
    };
  }, [actif]);

  return { donnees: actif ? donnees : null, recharger };
}

/** Bouton texte de l'en-tête : « Sources », puis « · 1 à revoir » s'il y a lieu. */
export function BoutonSources({
  aRevoir,
  onClick,
}: {
  aRevoir: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative ml-1 inline font-semibold text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-150 ease-hal before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:decoration-ink"
    >
      Sources
      {aRevoir > 0 && (
        <span className="font-semibold text-moyenne-text no-underline">
          {" "}
          · {aRevoir} à revoir
        </span>
      )}
    </button>
  );
}

function Champ({
  libelle,
  children,
  className,
}: {
  libelle: string;
  children: (id: string) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-muted-foreground">
        {libelle}
      </label>
      {children(id)}
    </div>
  );
}

const VIDE = {
  titre: "",
  auteur: "",
  date: "",
  niveau: 3 as 1 | 2 | 3,
  revoir_le: "",
  remplace: "",
};

/**
 * Panneau des sources : à droite sur ordinateur, feuille du bas sur téléphone.
 * « À revoir » d'abord, « Déposer » ensuite. Rien n'est publié sans le clic « Publier ».
 */
export function PanneauSources({
  ouvert,
  onFermer,
  donnees,
  onChange,
}: {
  ouvert: boolean;
  onFermer: () => void;
  donnees: SourcesResponse | null;
  onChange: () => Promise<void>;
}) {
  const fenetre = useRef<HTMLDialogElement>(null);
  const fichierRef = useRef<HTMLInputElement>(null);
  const titreRef = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [champs, setChamps] = useState(VIDE);
  const [options, setOptions] = useState(false);
  const [etape, setEtape] = useState<"saisie" | "verifier">("saisie");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [fait, setFait] = useState<string | null>(null);
  const [aRetirer, setARetirer] = useState<string | null>(null);

  useEffect(() => {
    const d = fenetre.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    if (!ouvert && d.open) d.close();
  }, [ouvert]);

  const sources = donnees?.sources ?? [];
  const aRevoir = sources.filter((s) => s.statut === "a_revoir");
  // On ne remplace qu'une source encore en vigueur ou à revoir.
  const remplacables = sources.filter(
    (s) => s.statut === "en_vigueur" || s.statut === "a_revoir",
  );
  const remplacee = remplacables.find((s) => s.media_id === champs.remplace);

  function maj(patch: Partial<typeof VIDE>) {
    setChamps((c) => ({ ...c, ...patch }));
    setEtape("saisie");
    setErreur(null);
    setFait(null);
  }

  /** Recharge la liste après une écriture réussie ; un échec garde la liste et le dit. */
  async function rafraichir() {
    try {
      await onChange();
    } catch {
      setErreur("C'est enregistré, mais la liste n'a pas pu être rechargée. Ferme puis rouvre les sources.");
    }
  }

  async function agir(s: SourceFormation, statut: "en_vigueur" | "retiree") {
    setEnCours(true);
    setErreur(null);
    setFait(null);
    try {
      await changerStatut(s.media_id, statut);
      setARetirer(null);
    } catch (e) {
      setErreur(messageDepot(e));
      setEnCours(false);
      return;
    }
    await rafraichir();
    setEnCours(false);
  }

  function preparerRemplacement(s: SourceFormation) {
    setFait(null);
    setErreur(null);
    setEtape("saisie");
    setChamps((c) => ({
      ...c,
      remplace: s.media_id,
      niveau: s.niveau,
      auteur: c.auteur || s.auteur,
    }));
    setOptions(true);
    titreRef.current?.focus();
  }

  function verifier() {
    if (!fichier) return setErreur("Choisis un fichier PDF, .txt ou .md.");
    const probleme = verifierFichier(fichier);
    if (probleme) return setErreur(probleme);
    if (!champs.titre.trim() || !champs.auteur.trim() || !champs.date)
      return setErreur("Renseigne le titre, l'auteur et la date.");
    setErreur(null);
    setEtape("verifier");
  }

  const revoirLe = champs.revoir_le || plusMois(new Date(), 12);

  async function publier() {
    if (!fichier) return;
    const depot: DepotSourceRequest = {
      fichier,
      titre: champs.titre.trim(),
      auteur: champs.auteur.trim(),
      date: champs.date,
      niveau: champs.niveau,
      revoir_le: revoirLe,
      remplace: champs.remplace,
    };
    setEnCours(true);
    setErreur(null);
    try {
      await deposerSource(depot);
      setFait(`« ${depot.titre} » est publiée. Elle sera citée dès la prochaine question.`);
      setFichier(null);
      if (fichierRef.current) fichierRef.current.value = "";
      setChamps(VIDE);
      setOptions(false);
      setEtape("saisie");
    } catch (e) {
      setErreur(messageDepot(e));
      setEtape("saisie");
      setEnCours(false);
      return;
    }
    await rafraichir();
    setEnCours(false);
  }

  return (
    <dialog
      ref={fenetre}
      aria-labelledby="titre-sources"
      onClose={onFermer}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className={cn(
        "fixed m-0 overflow-y-auto overscroll-contain border border-line bg-surface p-0 text-ink backdrop:bg-ink/45",
        // Téléphone : feuille du bas. Ordinateur : panneau à droite.
        "inset-x-0 top-auto bottom-0 max-h-[88dvh] w-full rounded-t-xl",
        "sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:h-dvh sm:w-[420px] sm:rounded-none sm:rounded-l-xl",
      )}
    >
      <div className="flex items-center gap-2 border-b border-line py-1.5 pr-1.5 pl-4">
        <h2 id="titre-sources" className="min-w-0 flex-1 text-[17px] leading-tight font-bold">
          Sources
        </h2>
        <button
          type="button"
          aria-label="Fermer"
          onClick={() => fenetre.current?.close()}
          className="grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-150 ease-hal hover:bg-sunk"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="flex flex-col gap-5 p-4">
        <section aria-labelledby="titre-a-revoir">
          <h3 id="titre-a-revoir" className="mb-2 text-[15px] font-bold">
            À revoir
          </h3>
          {aRevoir.length === 0 ? (
            <Note>Aucune source à revoir.</Note>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {aRevoir.map((s) => (
                <li key={s.media_id} className="rounded-lg border border-line bg-sunk p-3">
                  <p className="font-semibold [overflow-wrap:anywhere]">{s.titre}</p>
                  {s.motif && <Note className="mt-0.5">{s.motif}</Note>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="h-11 px-3.5 text-[15px]"
                      disabled={enCours}
                      onClick={() => agir(s, "en_vigueur")}
                    >
                      Garder
                    </Button>
                    <Button
                      variant="outline"
                      className="h-11 px-3.5 text-[15px]"
                      disabled={enCours}
                      onClick={() => preparerRemplacement(s)}
                    >
                      Remplacer
                    </Button>
                    <Button
                      variant="outline"
                      className="h-11 px-3.5 text-[15px]"
                      disabled={enCours}
                      onClick={() =>
                        aRetirer === s.media_id
                          ? agir(s, "retiree")
                          : setARetirer(s.media_id)
                      }
                    >
                      {aRetirer === s.media_id ? "Confirmer le retrait" : "Retirer"}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="titre-deposer" className="border-t border-line pt-4">
          <h3 id="titre-deposer" className="mb-2 text-[15px] font-bold">
            Déposer
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (etape === "saisie") verifier();
              else void publier();
            }}
          >
            {/* Pendant la publication, aucun champ ne change : la fin du dépôt ne peut pas effacer une saisie plus récente. */}
            <fieldset disabled={enCours} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <Champ libelle="Fichier (PDF, .txt ou .md, 4 Mo au plus)">
              {(id) => (
                <div className="flex items-center gap-3">
                  {/* Le champ natif reste dans la page, masqué : le bouton du kit l'ouvre. */}
                  <input
                    id={id}
                    ref={fichierRef}
                    type="file"
                    accept=".pdf,.txt,.md"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={(e) => {
                      setFichier(e.target.files?.[0] ?? null);
                      setEtape("saisie");
                      setErreur(null);
                      setFait(null);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => fichierRef.current?.click()}
                  >
                    Choisir un fichier
                  </Button>
                  <span className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {fichier ? fichier.name : "Aucun fichier"}
                  </span>
                </div>
              )}
            </Champ>
            <Champ libelle="Titre">
              {(id) => (
                <Input
                  id={id}
                  ref={titreRef}
                  value={champs.titre}
                  onChange={(e) => maj({ titre: e.target.value })}
                />
              )}
            </Champ>
            <div className="grid grid-cols-2 gap-2">
              <Champ libelle="Auteur">
                {(id) => (
                  <Input id={id} value={champs.auteur} onChange={(e) => maj({ auteur: e.target.value })} />
                )}
              </Champ>
              <Champ libelle="Date">
                {(id) => (
                  <Input id={id} type="date" value={champs.date} onChange={(e) => maj({ date: e.target.value })} />
                )}
              </Champ>
            </div>
            <fieldset>
              <legend className="mb-1 text-[13px] font-semibold text-muted-foreground">
                Niveau
              </legend>
              <div className="flex gap-2">
                {([1, 2, 3] as const).map((n) => (
                  <Puce
                    key={n}
                    active={champs.niveau === n}
                    className="min-w-14 font-mono"
                    onClick={() => maj({ niveau: n })}
                  >
                    {n}
                  </Puce>
                ))}
              </div>
            </fieldset>

            <details
              open={options}
              onToggle={(e) => setOptions(e.currentTarget.open)}
              className="rounded-md border border-line"
            >
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[15px] font-semibold">
                Options
              </summary>
              <div className="flex flex-col gap-3 border-t border-line p-3">
                <Champ libelle="À revoir le (par défaut dans 12 mois)">
                  {(id) => (
                    <Input
                      id={id}
                      type="date"
                      value={champs.revoir_le || revoirLe}
                      onChange={(e) => maj({ revoir_le: e.target.value })}
                    />
                  )}
                </Champ>
                <Champ libelle="Remplace">
                  {(id) => (
                    <select
                      id={id}
                      value={champs.remplace}
                      onChange={(e) => maj({ remplace: e.target.value })}
                      className="h-12 w-full rounded-md border border-line-strong bg-surface px-3 text-base text-ink"
                    >
                      <option value="">Aucune</option>
                      {remplacables.map((s) => (
                        <option key={s.media_id} value={s.media_id}>
                          {s.titre}
                        </option>
                      ))}
                    </select>
                  )}
                </Champ>
              </div>
            </details>

            {etape === "verifier" && fichier && (
              <div className="rounded-md bg-sunk p-3 text-[15px]">
                <p className="mb-1 font-semibold">Vérifie avant de publier</p>
                <p className="[overflow-wrap:anywhere]">{champs.titre}</p>
                <Note>
                  {champs.auteur}, <span className="font-mono">{champs.date}</span>, niveau{" "}
                  <span className="font-mono">{champs.niveau}</span>
                </Note>
                <Note>
                  {fichier.name}, à revoir le <span className="font-mono">{revoirLe}</span>
                </Note>
                {remplacee && <Note>Remplace : {remplacee.titre}</Note>}
              </div>
            )}

            {erreur && (
              <p role="alert" className="font-medium text-haute-text">
                {erreur}
              </p>
            )}
            {fait && <Fait>{fait}</Fait>}

            <div className="flex flex-wrap gap-2">
              {etape === "saisie" ? (
                <Button type="submit" disabled={enCours}>
                  Vérifier
                </Button>
              ) : (
                <>
                  <Button type="submit" disabled={enCours}>
                    {enCours ? "Publication" : "Publier"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={enCours}
                    onClick={() => setEtape("saisie")}
                  >
                    Modifier
                  </Button>
                </>
              )}
            </div>
            </fieldset>
          </form>
        </section>
      </div>
    </dialog>
  );
}
