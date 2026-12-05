import type { Metadata } from "next";
import { Mic } from "lucide-react";

import { BandeauSimule } from "@/components/hal/bandeau-simule";
import { BadgeGravite, EtiquetteSource } from "@/components/hal/etiquettes";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Référence de design · HAL 9001" };

const COULEURS = [
  {
    nom: "primary",
    valeur: "#0A84FF",
    role: "Action principale, focus",
    classe: "bg-primary",
  },
  {
    nom: "primary-hover",
    valeur: "#409CFF",
    role: "Survol et appui",
    classe: "bg-primary-hover",
  },
  {
    nom: "surface",
    valeur: "#191C22",
    role: "Fond de page",
    classe: "bg-surface ring-1 ring-inset ring-outline",
  },
  {
    nom: "surface-raised",
    valeur: "#242830",
    role: "Cartes et champs",
    classe: "bg-surface-raised ring-1 ring-inset ring-outline",
  },
  {
    nom: "on-surface",
    valeur: "#F3F1EC",
    role: "Texte",
    classe: "bg-on-surface",
  },
  {
    nom: "muted",
    valeur: "#AEB6C8",
    role: "Texte secondaire",
    classe: "bg-muted-foreground",
  },
  { nom: "outline", valeur: "#7586AA", role: "Bordures", classe: "bg-outline" },
  {
    nom: "danger",
    valeur: "#FF453A",
    role: "Grave, erreur",
    classe: "bg-danger",
  },
  {
    nom: "warning",
    valeur: "#FF9F0A",
    role: "À surveiller",
    classe: "bg-warning",
  },
  { nom: "success", valeur: "#30D158", role: "Résolu", classe: "bg-success" },
  { nom: "info", valeur: "#64D2FF", role: "Info", classe: "bg-info" },
];

const ESPACES = [
  { nom: "xs", px: 4 },
  { nom: "sm", px: 8 },
  { nom: "md", px: 16 },
  { nom: "lg", px: 24 },
  { nom: "xl", px: 32 },
  { nom: "2xl", px: 48 },
];

function Section({
  titre,
  children,
}: {
  titre: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold leading-tight">{titre}</h2>
      {children}
    </section>
  );
}

export default function PageDesign() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <BandeauSimule />
      <main className="mx-auto flex w-full max-w-[680px] flex-col gap-12 px-4 py-8 md:px-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold leading-tight">
            Référence de design
          </h1>
          <p className="text-muted-foreground">
            Pétrole et crème. Source : DESIGN.md. Thème unique, sombre.
          </p>
        </header>

        <Section titre="Couleurs">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {COULEURS.map((c) => (
              <li
                key={c.nom}
                className="flex items-center gap-4 rounded-lg bg-surface-raised p-2 pr-4"
              >
                <span
                  className={`size-12 shrink-0 rounded-md ${c.classe}`}
                  aria-hidden
                />
                <span className="flex flex-col">
                  <span className="font-semibold">{c.nom}</span>
                  <span className="font-mono text-sm text-muted-foreground">
                    {c.valeur} · {c.role}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section titre="Typographie">
          <div className="flex flex-col gap-4 rounded-lg bg-surface-raised p-6">
            <p className="text-[32px] font-semibold leading-tight font-mono">
              07:42
            </p>
            <p className="text-2xl font-semibold leading-tight">
              Titre · Geist 24 px, 600
            </p>
            <p>
              Texte · Geist 16 px, 400. Phrases courtes, verbe d&apos;action.
            </p>
            <p className="text-sm text-muted-foreground">
              Petit texte · Geist 14 px, 400
            </p>
            <p className="font-mono text-sm text-muted-foreground">
              Source · Geist Mono 14 px · Léna · 9h04
            </p>
          </div>
        </Section>

        <Section titre="Espaces">
          <ul className="flex flex-col gap-2">
            {ESPACES.map((e) => (
              <li key={e.nom} className="flex items-center gap-4">
                <span className="w-12 font-mono text-sm text-muted-foreground">
                  {e.nom}
                </span>
                <span
                  className="h-4 rounded-sm bg-primary"
                  style={{ width: e.px }}
                  aria-hidden
                />
                <span className="font-mono text-sm text-muted-foreground">
                  {e.px} px
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section titre="Boutons">
          <div className="flex flex-col items-start gap-4">
            <Button>Valider</Button>
            <Button disabled>Valider</Button>
            <Button variant="ghost">Ouvrir la vidéo</Button>
          </div>
          <div className="flex flex-col items-center gap-2 py-4">
            <button
              type="button"
              aria-label="Signaler"
              className="flex size-[120px] items-center justify-center rounded-full bg-primary text-on-primary transition-colors duration-150 ease-hal hover:bg-primary-hover"
            >
              <Mic className="size-10" aria-hidden />
            </button>
            <span className="font-semibold">Signaler</span>
          </div>
        </Section>

        <Section titre="Champs">
          <div className="flex flex-col gap-2">
            <label htmlFor="champ-lieu" className="font-semibold">
              Lieu
            </label>
            <Input id="champ-lieu" placeholder="Quai 3, aiguillage nord" />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="champ-erreur" className="font-semibold">
              Secteur
            </label>
            <Input
              id="champ-erreur"
              aria-invalid
              aria-describedby="champ-erreur-msg"
              defaultValue=""
            />
            <p id="champ-erreur-msg" className="text-sm text-danger">
              Le secteur manque. Choisissez un secteur dans la liste.
            </p>
          </div>
        </Section>

        <Section titre="Étiquettes">
          <div className="flex flex-wrap items-center gap-2">
            <BadgeGravite gravite="grave" />
            <BadgeGravite gravite="a_surveiller" />
            <BadgeGravite gravite="info" />
            <BadgeGravite gravite="resolu" />
            <EtiquetteSource>Léna · 9h04</EtiquetteSource>
            <EtiquetteSource>Vidéo de Michel · 3:12</EtiquetteSource>
          </div>
        </Section>

        <Section titre="Carte de problème">
          <Card>
            <CardContent className="flex flex-col gap-2">
              <div>
                <BadgeGravite gravite="grave" />
              </div>
              <p className="font-semibold leading-snug">
                Aiguillage bloqué en position droite
              </p>
              <p className="text-muted-foreground">Quai 3, secteur nord</p>
              <div className="pt-2">
                <EtiquetteSource>Léna · 9h04</EtiquetteSource>
              </div>
            </CardContent>
          </Card>
          <div className="rounded-lg bg-surface-raised p-6 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <p className="font-semibold">Élément flottant</p>
            <p className="text-sm text-muted-foreground">
              Seule ombre de l&apos;app : lecteur vidéo, feuille du bas.
            </p>
          </div>
        </Section>
      </main>
    </div>
  );
}
