"use client";

import { FileText, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import type {
  PrecisionDemandee,
  ReponseFormation,
  SourceFormation,
} from "@/lib/formation/demander";

/** "[1]" in the server text becomes a small citation mark. */
function TexteCite({ texte }: { texte: string }) {
  const morceaux = texte.split(/\s*(\[\d+\])/g);
  return (
    <>
      {morceaux.map((m, i) =>
        /^\[\d+\]$/.test(m) ? (
          <sup
            key={i}
            className="ml-0.5 font-mono text-sm text-muted-foreground"
            aria-label={`source ${m.slice(1, -1)}`}
          >
            {m.slice(1, -1)}
          </sup>
        ) : (
          <span key={i}>{m}</span>
        ),
      )}
    </>
  );
}

function dateCourte(iso: string) {
  return new Date(iso).toLocaleDateString("fr-CH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}

/** Date (mono) and occasion if known, otherwise the source title. */
function ContexteSource({ source: s }: { source: SourceFormation }) {
  const occasion = s.occasion ?? (s.date ? null : s.titre);
  return (
    <p className="text-sm text-muted-foreground">
      {s.date && <span className="font-mono">{dateCourte(s.date)}</span>}
      {s.date && occasion && " · "}
      {occasion}
    </p>
  );
}

function LigneSource({
  source,
  rang,
  onVideo,
}: {
  source: SourceFormation;
  rang: number;
  onVideo: (s: SourceFormation) => void;
}) {
  const action =
    source.type === "video" && source.url
      ? { libelle: `Voir la vidéo à ${source.minute ?? "0:00"}`, icone: Play }
      : source.type === "document" && source.url
        ? {
            libelle: source.page ? `Lire la page ${source.page}` : "Lire",
            icone: FileText,
          }
        : null;

  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-baseline gap-2">
        <span className="font-mono text-sm text-muted-foreground">{rang}</span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-semibold">{source.auteur}</p>
          <ContexteSource source={source} />
        </div>
      </div>
      {action &&
        (source.type === "video" ? (
          <Button
            variant="ghost"
            className="-ml-3 self-start"
            onClick={() => onVideo(source)}
          >
            <action.icone aria-hidden />
            {action.libelle}
          </Button>
        ) : (
          <a
            href={source.url ?? undefined}
            target="_blank"
            rel="noreferrer"
            className="-ml-3 inline-flex h-12 items-center gap-2 self-start rounded-md px-3 font-semibold transition-colors duration-150 ease-hal hover:bg-muted"
          >
            <action.icone aria-hidden className="size-5" />
            {action.libelle}
          </a>
        ))}
    </li>
  );
}

/** Structured answer: one sentence, numbered steps, then the source box. */
export function ReponseStructuree({
  reponse,
  onVideo,
}: {
  reponse: ReponseFormation;
  onVideo: (s: SourceFormation) => void;
}) {
  if (!reponse.sait) {
    return <p className="font-semibold">Je ne sais pas.</p>;
  }

  const etapes = reponse.etapes ?? [];

  return (
    <div className="flex flex-col gap-6">
      <p className="font-semibold">
        <TexteCite texte={reponse.reponse} />
      </p>

      {etapes.length > 0 && (
        <ol className="flex flex-col gap-4" aria-label="Étapes">
          {etapes.map((etape, i) => (
            <li key={i} className="flex gap-4">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-raised font-mono text-sm font-semibold"
              >
                {i + 1}
              </span>
              <p className="pt-1">
                <TexteCite texte={etape} />
              </p>
            </li>
          ))}
        </ol>
      )}

      {reponse.sources.length > 0 && (
        <section
          aria-labelledby="titre-source"
          className="rounded-lg bg-surface-raised p-6"
        >
          <h3
            id="titre-source"
            className="mb-4 text-sm font-semibold text-muted-foreground"
          >
            {reponse.sources.length > 1 ? "Sources" : "Source"}
          </h3>
          <ul className="flex flex-col divide-y divide-outline/40">
            {reponse.sources.map((s, i) => (
              <LigneSource
                key={`${s.id}-${i}`}
                source={s}
                rang={i + 1}
                onVideo={onVideo}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Precision question from the server: 2 to 4 clickable options. */
export function QuestionPrecision({
  demande,
  onChoisir,
}: {
  demande: PrecisionDemandee;
  onChoisir: (choix: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 font-semibold">{demande.question}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {demande.options.map((option) => (
          <Button
            key={option}
            variant="secondary"
            className="h-auto min-h-12 justify-start whitespace-normal py-3 text-left"
            onClick={() => onChoisir(option)}
          >
            {option}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
