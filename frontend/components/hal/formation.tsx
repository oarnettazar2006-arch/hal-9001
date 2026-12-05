"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";

import { LecteurVideo } from "@/components/hal/lecteur-video";
import {
  QuestionPrecision,
  ReponseStructuree,
} from "@/components/hal/reponse-formation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import {
  demander,
  PRECISIONS_MAX,
  questionsCourantes,
  type Precision,
  type ReponseFormation,
  type SourceFormation,
} from "@/lib/formation/demander";

type Demande = { question: string; precisions: Precision[] };

type Vue =
  | { etat: "accueil" }
  | ({ etat: "chargement" } & Demande)
  | ({ etat: "reponse"; reponse: ReponseFormation } & Demande)
  | ({ etat: "erreur"; message: string } & Demande);

function messageErreur(e: unknown) {
  if (e instanceof ApiError) {
    if (e.code === "QUESTION_VIDE") {
      return "La question est vide. Écrivez-la, puis appuyez sur Demander.";
    }
    if (
      e.code === "BACKEND_INDISPONIBLE" ||
      e.code === "MODELE_INDISPONIBLE" ||
      e.status >= 500
    ) {
      return "Le serveur ne répond pas. Attendez quelques secondes, puis réessayez.";
    }
  }
  return "La réponse n'est pas arrivée. Vérifiez la connexion, puis réessayez.";
}

/** Formation tab: ask the seniors' knowledge, get a structured answer. */
export function Formation() {
  const [vue, setVue] = useState<Vue>({ etat: "accueil" });
  const [saisie, setSaisie] = useState("");
  const [champVide, setChampVide] = useState(false);
  const [video, setVideo] = useState<SourceFormation | null>(null);
  const titreRef = useRef<HTMLHeadingElement>(null);
  const appel = useRef(0);

  useEffect(() => {
    if (vue.etat === "reponse" || vue.etat === "erreur") {
      titreRef.current?.focus();
    }
  }, [vue.etat]);

  async function lancer(question: string, precisions: Precision[] = []) {
    const numero = ++appel.current;
    setVue({ etat: "chargement", question, precisions });
    try {
      const reponse = await demander(question, precisions);
      if (numero !== appel.current) return;
      setVue({ etat: "reponse", question, precisions, reponse });
    } catch (e) {
      if (numero !== appel.current) return;
      setVue({
        etat: "erreur",
        question,
        precisions,
        message: messageErreur(e),
      });
    }
  }

  function envoyer(e: React.FormEvent) {
    e.preventDefault();
    const question = saisie.trim();
    if (!question) {
      setChampVide(true);
      return;
    }
    setChampVide(false);
    setSaisie("");
    lancer(question);
  }

  function retour() {
    appel.current++;
    setVue({ etat: "accueil" });
  }

  const enCours = vue.etat === "chargement";

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold leading-tight">Formation</h1>
        <p className="text-muted-foreground">
          Les réponses viennent des anciens du métier, avec leur source.
        </p>
      </header>

      <form onSubmit={envoyer} className="flex flex-col gap-2" noValidate>
        <label htmlFor="question" className="text-sm font-semibold">
          Votre question
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="question"
              value={saisie}
              onChange={(e) => {
                setSaisie(e.target.value);
                if (champVide) setChampVide(false);
              }}
              placeholder="Par exemple : la porte ne se verrouille plus"
              autoComplete="off"
              enterKeyHint="search"
              aria-invalid={champVide || undefined}
              aria-describedby={champVide ? "question-erreur" : undefined}
              className="pl-12"
            />
          </div>
          <Button type="submit" disabled={enCours} className="sm:px-6">
            Demander
          </Button>
        </div>
        {champVide && (
          <p id="question-erreur" className="text-sm text-danger">
            Écrivez une question, puis appuyez sur Demander.
          </p>
        )}
      </form>

      {vue.etat === "accueil" ? (
        <section
          aria-labelledby="titre-courantes"
          className="flex flex-col gap-4"
        >
          <h2
            id="titre-courantes"
            className="text-sm font-semibold text-muted-foreground"
          >
            Questions fréquentes à votre poste
          </h2>
          <ul className="flex flex-col divide-y divide-outline/40 overflow-hidden rounded-lg bg-surface-raised">
            {questionsCourantes.map((q) => (
              <li key={q.id}>
                <button
                  type="button"
                  onClick={() => lancer(q.libelle)}
                  className="flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left transition-colors duration-150 ease-hal hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="flex-1">{q.libelle}</span>
                  <ChevronRight
                    aria-hidden
                    className="size-5 shrink-0 text-muted-foreground"
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section
          aria-labelledby="titre-question"
          aria-busy={enCours}
          className="flex flex-col gap-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 duration-250 ease-hal"
        >
          <div className="flex flex-col gap-2">
            <h2
              id="titre-question"
              ref={titreRef}
              tabIndex={-1}
              className="text-2xl font-semibold leading-tight outline-none"
            >
              {vue.question}
            </h2>
            {vue.precisions.length > 0 && (
              <p className="font-mono text-sm text-muted-foreground">
                {vue.precisions.map((p) => p.choix).join(" · ")}
              </p>
            )}
          </div>

          <div aria-live="polite">
            {vue.etat === "chargement" && (
              <div className="flex flex-col gap-4">
                <p className="text-muted-foreground">
                  Je cherche dans ce que les anciens ont transmis.
                </p>
                <div className="h-5 w-11/12 animate-pulse rounded-sm bg-surface-raised" />
                <div className="h-5 w-3/4 animate-pulse rounded-sm bg-surface-raised" />
                <div className="h-24 animate-pulse rounded-lg bg-surface-raised" />
              </div>
            )}

            {vue.etat === "erreur" && (
              <div className="flex flex-col items-start gap-4">
                <p className="text-danger">{vue.message}</p>
                <Button onClick={() => lancer(vue.question, vue.precisions)}>
                  Réessayer
                </Button>
              </div>
            )}

            {vue.etat === "reponse" &&
              (vue.reponse.precision &&
              vue.precisions.length < PRECISIONS_MAX ? (
                <QuestionPrecision
                  demande={vue.reponse.precision}
                  onChoisir={(choix) =>
                    lancer(vue.question, [
                      ...vue.precisions,
                      { question: vue.reponse.precision!.question, choix },
                    ])
                  }
                />
              ) : (
                <ReponseStructuree reponse={vue.reponse} onVideo={setVideo} />
              ))}
          </div>

          <Button variant="ghost" className="-ml-3 self-start" onClick={retour}>
            <ArrowLeft aria-hidden />
            Questions fréquentes
          </Button>
        </section>
      )}

      {video && <LecteurVideo source={video} onFermer={() => setVideo(null)} />}
    </div>
  );
}
