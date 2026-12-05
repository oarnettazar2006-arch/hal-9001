"use client";

import { useState } from "react";
import { ChevronDown, Play } from "lucide-react";

import {
  BadgeGravite,
  EtiquetteSource,
  graviteDepuisApi,
} from "@/components/hal/etiquettes";
import { LecteurVideo } from "@/components/hal/lecteur-video";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  heureCourte,
  type Brief,
  type Probleme,
  type Source,
} from "@/lib/hal/types";

/** Brief du Direct : problèmes en cartes, du plus grave au moins grave. */
export function BriefDirect({
  brief,
  nomSecteur,
  priseDeService,
  finPrecedent,
  actionService,
}: {
  brief: Brief;
  nomSecteur: string;
  priseDeService: string;
  /** End of the previous shift: start of the handover. */
  finPrecedent: string;
  /** "Mon service" button, top right of the header. */
  actionService?: React.ReactNode;
}) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [video, setVideo] = useState<Source | null>(null);

  const graves = brief.problemes.filter(
    (p) => p.fiche.gravite === "haute",
  ).length;
  const total = brief.problemes.length;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <p className="font-mono text-[32px] font-semibold leading-tight">
            {heureCourte(priseDeService)}
          </p>
          {actionService}
        </div>
        <p className="text-muted-foreground">
          Depuis la fin du service précédent,{" "}
          {finPrecedent.slice(0, 10) < priseDeService.slice(0, 10) && "hier "}
          {heureCourte(finPrecedent)} · {nomSecteur}
        </p>
      </header>

      {total === 0 && brief.resolus.length === 0 ? (
        <p className="text-muted-foreground">
          Rien de signalé depuis votre dernier service.
        </p>
      ) : (
        <>
          <section
            className="flex flex-col gap-4"
            aria-labelledby="titre-problemes"
          >
            <h1
              id="titre-problemes"
              className="text-2xl font-semibold leading-tight"
            >
              {total} problème{total > 1 ? "s" : ""}
              {graves > 0 && ` · ${graves} grave${graves > 1 ? "s" : ""}`}
            </h1>
            <ul className="flex flex-col gap-4">
              {brief.problemes.map((p, i) => (
                <CarteProbleme
                  key={p.source.id}
                  probleme={p}
                  rang={i}
                  ouvert={ouvert === p.source.id}
                  onBasculer={() =>
                    setOuvert(ouvert === p.source.id ? null : p.source.id)
                  }
                  onVideo={setVideo}
                />
              ))}
            </ul>
          </section>

          {brief.resolus.length > 0 && (
            <section
              className="flex flex-col gap-4"
              aria-labelledby="titre-resolus"
            >
              <h2
                id="titre-resolus"
                className="text-2xl font-semibold leading-tight"
              >
                Réglé depuis
              </h2>
              <ul className="flex flex-col gap-4">
                {brief.resolus.map((r) => (
                  <li
                    key={r.source.id}
                    className="flex flex-col gap-2 rounded-lg bg-surface-raised p-6"
                  >
                    <div>
                      <BadgeGravite gravite="resolu" />
                    </div>
                    <p className="font-semibold">
                      {r.fiche.materiel} · {r.fiche.organe}
                    </p>
                    <p className="text-muted-foreground">{r.texte}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {video && <LecteurVideo source={video} onFermer={() => setVideo(null)} />}
    </div>
  );
}

function CarteProbleme({
  probleme,
  rang,
  ouvert,
  onBasculer,
  onVideo,
}: {
  probleme: Probleme;
  rang: number;
  ouvert: boolean;
  onBasculer: () => void;
  onVideo: (s: Source) => void;
}) {
  const { fiche, source, pont } = probleme;
  const idDetail = `detail-${source.id}`;

  return (
    <li
      className="rounded-lg bg-surface-raised animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-250 ease-hal"
      style={{ animationDelay: `${rang * 80}ms` }}
    >
      <button
        type="button"
        aria-expanded={ouvert}
        aria-controls={idDetail}
        onClick={onBasculer}
        className="flex w-full flex-col gap-2 rounded-lg p-6 text-left"
      >
        <span className="flex items-center justify-between gap-4">
          <BadgeGravite gravite={graviteDepuisApi(fiche.gravite)} />
          <ChevronDown
            aria-hidden
            className={cn(
              "size-5 text-muted-foreground transition-transform duration-150 ease-hal",
              ouvert && "rotate-180",
            )}
          />
        </span>
        <span className="font-semibold">
          {fiche.materiel} · {fiche.organe}
        </span>
        <span className="text-muted-foreground">{fiche.lieu}</span>
        <span>
          <EtiquetteSource>
            {source.auteur} · {heureCourte(fiche.heure)}
          </EtiquetteSource>
        </span>
      </button>

      {ouvert && (
        <div id={idDetail} className="flex flex-col gap-4 px-6 pb-6">
          <p>{fiche.description}</p>
          {pont && (
            <div className="flex flex-col gap-4 rounded-md bg-surface p-4 animate-in fade-in slide-in-from-top-4 duration-250 ease-hal">
              <p>{pont.texte}</p>
              <div>
                <EtiquetteSource>
                  {pont.source.auteur} ·{" "}
                  {pont.source.minute ?? `page ${pont.source.page}`}
                </EtiquetteSource>
              </div>
              {pont.source.type === "video" ? (
                <Button
                  className="self-start"
                  onClick={() => onVideo(pont.source)}
                >
                  <Play aria-hidden />
                  Ouvrir la vidéo
                </Button>
              ) : (
                pont.source.url && (
                  <a
                    href={pont.source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-12 items-center self-start rounded-md bg-primary px-4 font-semibold text-on-primary hover:bg-primary-hover"
                  >
                    Ouvrir l&apos;interview
                  </a>
                )
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
