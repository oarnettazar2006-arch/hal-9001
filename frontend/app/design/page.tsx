import type { Metadata } from "next";

import { BandeauSimule } from "@/components/hal/bandeau-simule";
import { Compteur, PastilleGravite } from "@/components/hal/fil";
import { MotEcho, Symbole } from "@/components/hal/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const metadata: Metadata = { title: "Référence de design · Écho" };

const COULEURS = [
  { nom: "mist", role: "Fond de page", classe: "bg-mist" },
  { nom: "surface", role: "Cartes et champs", classe: "bg-surface" },
  { nom: "sunk", role: "En creux : réglé, repos", classe: "bg-sunk" },
  { nom: "line", role: "Bordure fine", classe: "bg-line" },
  { nom: "line-strong", role: "Bordure de bouton", classe: "bg-line-strong" },
  { nom: "ink", role: "Texte, bulle", classe: "bg-ink" },
  {
    nom: "teal",
    role: "Ardoise #3D5157 : logo, filet du pont",
    classe: "bg-teal",
  },
  {
    nom: "teal-text",
    role: "Ardoise #3D5157 : actif, action principale",
    classe: "bg-teal-text",
  },
  { nom: "teal-bg", role: "Ardoise pâle : citation", classe: "bg-teal-bg" },
  { nom: "haute", role: "Gravité haute, erreur", classe: "bg-haute" },
  { nom: "haute-bg", role: "Fond d'une alerte", classe: "bg-haute-bg" },
  { nom: "moyenne-bg", role: "Gravité moyenne", classe: "bg-moyenne-bg" },
];

const ESPACES = [4, 8, 12, 16, 20, 28];

function Section({
  titre,
  children,
}: {
  titre: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-bold">{titre}</h2>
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
          <div className="flex items-center gap-2.5">
            <Symbole className="size-7" />
            <MotEcho className="h-5 w-auto" />
          </div>
          <h1 className="mt-4 text-[28px] leading-[1.15] font-bold tracking-[-0.01em]">
            Référence de design
          </h1>
          <p className="text-muted-foreground">
            Un seul verre : le dock. Le reste est plat et opaque. Source :
            DESIGN.md.
          </p>
        </header>

        <Section titre="Couleurs">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {COULEURS.map((c) => (
              <li
                key={c.nom}
                className="flex items-center gap-4 rounded-lg border border-line bg-surface p-2 pr-4"
              >
                <span
                  className={`size-12 shrink-0 rounded-md border border-line ${c.classe}`}
                  aria-hidden
                />
                <span className="flex flex-col">
                  <span className="font-mono text-sm">{c.nom}</span>
                  <span className="text-sm text-muted-foreground">
                    {c.role}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section titre="Typographie">
          <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
            <p className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em]">
              Titre d&apos;écran, Instrument Sans 28 px, 700
            </p>
            <p className="text-xl font-bold">Titre de partie, 20 px, 700</p>
            <p>Texte, 16 px, 400. Phrases courtes, verbe d&apos;action.</p>
            <p className="text-sm text-muted-foreground">Note, 14 px, 400</p>
            <p className="font-mono text-sm text-muted-foreground">
              Heure et source, Fragment Mono 14 px : 9h04, 00:07
            </p>
          </div>
        </Section>

        <Section titre="Espaces">
          <ul className="flex flex-col gap-2">
            {ESPACES.map((px) => (
              <li key={px} className="flex items-center gap-4">
                <span
                  className="h-4 rounded-sm bg-ink"
                  style={{ width: px }}
                  aria-hidden
                />
                <span className="font-mono text-sm text-muted-foreground">
                  {px} px
                </span>
              </li>
            ))}
          </ul>
        </Section>

        <Section titre="Boutons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Valider</Button>
            <Button disabled>Valider</Button>
            <Button variant="outline">Corriger</Button>
            <Button variant="ghost">Annuler</Button>
          </div>
        </Section>

        <Section titre="Champs">
          <div className="flex flex-col gap-2">
            <label htmlFor="champ-lieu" className="text-sm font-semibold">
              Lieu
            </label>
            <Input id="champ-lieu" placeholder="Voie 11, quai" />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="champ-erreur" className="text-sm font-semibold">
              Secteur
            </label>
            <Input
              id="champ-erreur"
              aria-invalid
              aria-describedby="champ-erreur-msg"
              defaultValue=""
            />
            <p id="champ-erreur-msg" className="text-sm text-haute-text">
              Le secteur manque. Choisis un secteur dans la liste.
            </p>
          </div>
        </Section>

        <Section titre="Pastilles">
          <div className="flex flex-wrap items-center gap-2">
            <PastilleGravite gravite="haute" />
            <PastilleGravite gravite="moyenne" />
            <PastilleGravite gravite="basse" />
            <PastilleGravite gravite="regle" />
            <Compteur>3</Compteur>
          </div>
        </Section>

        <Section titre="Cartes">
          <div className="rounded-lg border border-line bg-surface p-4">
            <p className="font-semibold">Carte plate</p>
            <p className="text-sm text-muted-foreground">
              Une bordure fine, aucune ombre. Rayon 14 px.
            </p>
          </div>
          <div className="rounded-lg bg-sunk p-4">
            <p className="font-semibold">Carte en creux</p>
            <p className="text-sm text-muted-foreground">
              Ce qui est réglé ou au repos.
            </p>
          </div>
        </Section>
      </main>
    </div>
  );
}
