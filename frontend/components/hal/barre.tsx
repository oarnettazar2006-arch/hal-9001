"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Camera, Mic, X } from "lucide-react";

import { useCoque } from "@/components/hal/coque";
import { cn } from "@/lib/utils";

/** Durée d'une note vocale : 20 secondes au plus. */
export const DUREE_MAX = 20;

/** « 0:07 » à partir de millisecondes. */
export function duree(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const ROND =
  "grid size-[46px] shrink-0 place-items-center rounded-full transition-[background-color,color,transform,opacity] duration-150 ease-hal active:scale-[0.94] disabled:opacity-50";

type Props = {
  /** Nom du champ, lu par les lecteurs d'écran. */
  libelle: string;
  placeholder: string;
  valeur: string;
  onValeur: (v: string) => void;
  onTexte: (texte: string) => void;
  /** Avec lui, le micro apparaît : la note vocale part à la fin de la dictée. */
  onAudio?: (audio: Blob, ms: number) => void;
  /** Avec lui, l'appareil photo apparaît. */
  onPhoto?: (fichier: File) => void;
  photo?: string | null;
  onRetirerPhoto?: () => void;
  /** Une demande est en route : l'envoi attend. */
  occupe?: boolean;
  erreur?: string | null;
  onErreur?: (message: string | null) => void;
};

/**
 * Barre de chat de l'écran courant, posée dans le dock.
 * Au repos : champ, micro, envoi. Pendant la dictée : annuler, minuteur, onde, envoyer.
 */
export function BarreDock(props: Props) {
  const { emplacementBarre } = useCoque();
  if (!emplacementBarre) return null;
  return createPortal(<Barre {...props} />, emplacementBarre);
}

function Barre({
  libelle,
  placeholder,
  valeur,
  onValeur,
  onTexte,
  onAudio,
  onPhoto,
  photo,
  onRetirerPhoto,
  occupe = false,
  erreur,
  onErreur,
}: Props) {
  const { ecoute, setEcoute } = useCoque();
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  const micro = useRef<HTMLButtonElement>(null);
  const texte = valeur.trim();

  // En quittant l'écran pendant une dictée, le dock retrouve ses onglets.
  useEffect(() => () => setEcoute(false), [setEcoute]);

  function fermerEcoute() {
    setEcoute(false);
    requestAnimationFrame(() => micro.current?.focus());
  }

  return (
    <form
      aria-label="Barre de chat"
      onSubmit={(e) => {
        e.preventDefault();
        if (!texte) return champ.current?.focus();
        if (!occupe) onTexte(texte);
      }}
    >
      {erreur && (
        <p
          role="alert"
          className="px-4 pt-1 pb-2 text-sm font-medium text-haute-text"
        >
          {erreur}
        </p>
      )}
      {photo && (
        <div className="flex items-center gap-3 px-2 pt-1 pb-2">
          <span className="relative shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt="Photo à joindre à la note"
              className="size-14 rounded-md border border-line object-cover"
            />
            <button
              type="button"
              aria-label="Retirer la photo"
              onClick={onRetirerPhoto}
              className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-ink text-surface before:absolute before:-inset-2.5 before:content-['']"
            >
              <X className="size-3.5" strokeWidth={2.5} aria-hidden />
            </button>
          </span>
          <p className="text-sm text-pretty text-muted-foreground">
            Photographie le matériel, pas les personnes.
          </p>
        </div>
      )}
      {ecoute && onAudio ? (
        <Ecoute
          onAudio={(audio, ms) => {
            fermerEcoute();
            onAudio(audio, ms);
          }}
          onAnnuler={fermerEcoute}
          onMicroBloque={() => {
            fermerEcoute();
            onErreur?.(
              "Le micro est bloqué. Écris ta note, ou autorise le micro dans les réglages du navigateur.",
            );
          }}
        />
      ) : (
        <div className="flex h-14 items-center gap-1.5 rounded-full bg-(--glass-bar) pr-1.5 pl-4 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ink">
          <label htmlFor={id} className="sr-only">
            {libelle}
          </label>
          <input
            id={id}
            ref={champ}
            value={valeur}
            onChange={(e) => onValeur(e.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="send"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted-foreground"
          />
          {onPhoto && (
            <label
              className={cn(
                ROND,
                "cursor-pointer text-muted-foreground hover:bg-ink/6 hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
              )}
            >
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  const fichier = e.target.files?.[0];
                  if (fichier) onPhoto(fichier);
                  e.target.value = "";
                }}
              />
              <Camera className="size-5" aria-hidden />
              <span className="sr-only">
                {photo ? "Changer la photo" : "Joindre une photo"}
              </span>
            </label>
          )}
          {onAudio && (
            <button
              ref={micro}
              type="button"
              aria-label="Dicter une note vocale"
              disabled={occupe}
              onClick={() => {
                onErreur?.(null);
                setEcoute(true);
              }}
              className={cn(
                ROND,
                "bg-teal-text text-surface hover:bg-(--teal-hover)",
              )}
            >
              <Mic className="size-5" aria-hidden />
            </button>
          )}
          <button
            type="submit"
            aria-label="Envoyer le message"
            disabled={occupe}
            className={cn(
              ROND,
              texte && !onAudio
                ? "bg-teal-text text-surface hover:bg-(--teal-hover)"
                : texte
                  ? "text-ink hover:bg-ink/6"
                  : "text-muted-foreground hover:bg-ink/6 hover:text-ink",
            )}
          >
            <ArrowUp className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </form>
  );
}

/**
 * Dictée : le micro enregistre 20 s au plus. L'onde suit la voix,
 * pour que l'agent voie qu'il est entendu.
 */
function Ecoute({
  onAudio,
  onAnnuler,
  onMicroBloque,
}: {
  onAudio: (audio: Blob, ms: number) => void;
  onAnnuler: () => void;
  onMicroBloque: () => void;
}) {
  const [ms, setMs] = useState(0);
  const [pret, setPret] = useState(false);
  const enregistreur = useRef<MediaRecorder | null>(null);
  const morceaux = useRef<Blob[]>([]);
  const annule = useRef(false);
  const debut = useRef(0);
  const toile = useRef<HTMLCanvasElement>(null);
  const annuler = useRef<HTMLButtonElement>(null);
  // Les rappels du parent changent à chaque rendu : l'effet du micro lit les derniers.
  const rappels = useRef({ onAudio, onAnnuler, onMicroBloque });
  useEffect(() => {
    rappels.current = { onAudio, onAnnuler, onMicroBloque };
  });

  useEffect(() => {
    let flux: MediaStream | null = null;
    let contexte: AudioContext | null = null;
    let image = 0;
    let horloge = 0;
    let actif = true;
    const immobile = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    // Ne rejette jamais : tout le corps est dans le try.
    void (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!actif) return flux.getTracks().forEach((p) => p.stop());
        const r = new MediaRecorder(flux);
        r.ondataavailable = (e) =>
          e.data.size > 0 && morceaux.current.push(e.data);
        r.onstop = () => {
          flux?.getTracks().forEach((p) => p.stop());
          if (!annule.current)
            rappels.current.onAudio(
              new Blob(morceaux.current, { type: r.mimeType }),
              performance.now() - debut.current,
            );
        };
        r.start();
        enregistreur.current = r;
        debut.current = performance.now();
        setPret(true);
        annuler.current?.focus();

        horloge = window.setInterval(() => {
          const passe = performance.now() - debut.current;
          setMs(passe);
          if (passe >= DUREE_MAX * 1000 && r.state === "recording") r.stop();
        }, 200);

        // L'onde : un trait toutes les 50 ms, à la hauteur du niveau du micro.
        contexte = new AudioContext();
        const analyseur = contexte.createAnalyser();
        analyseur.fftSize = 256;
        contexte.createMediaStreamSource(flux).connect(analyseur);
        const signal = new Uint8Array(analyseur.fftSize);
        const niveaux: number[] = [];
        let dernier = performance.now();
        const dessiner = (maintenant: number) => {
          const c = toile.current;
          if (c) {
            while (maintenant - dernier >= 50) {
              dernier += 50;
              analyseur.getByteTimeDomainData(signal);
              let pic = 0;
              for (const v of signal) pic = Math.max(pic, Math.abs(v - 128));
              niveaux.push(Math.min(1, 0.06 + (pic / 128) * 2.2));
              if (niveaux.length > 240) niveaux.shift();
            }
            const { width: l, height: h } = c.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (c.width !== Math.round(l * dpr)) {
              c.width = Math.round(l * dpr);
              c.height = Math.round(h * dpr);
            }
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              ctx.clearRect(0, 0, l, h);
              ctx.fillStyle = getComputedStyle(c).color;
              const trait = 3;
              const pas = 5;
              const glisse = immobile ? 0 : ((maintenant - dernier) / 50) * pas;
              for (let i = 0; i < Math.ceil(l / pas) + 1; i++) {
                const x = l - trait - i * pas - glisse + pas;
                if (x < -trait) break;
                const haut = Math.max(
                  trait,
                  (niveaux[niveaux.length - 1 - i] ?? 0) * h,
                );
                ctx.globalAlpha = 0.9 * Math.min(1, Math.max(0, x / (l * 0.2)));
                ctx.beginPath();
                ctx.roundRect(x, (h - haut) / 2, trait, haut, trait / 2);
                ctx.fill();
              }
              ctx.globalAlpha = 1;
            }
          }
          image = requestAnimationFrame(dessiner);
        };
        image = requestAnimationFrame(dessiner);
      } catch {
        if (actif) rappels.current.onMicroBloque();
      }
    })();

    return () => {
      actif = false;
      cancelAnimationFrame(image);
      clearInterval(horloge);
      // Déjà fermé : rien à faire.
      contexte?.close().catch(() => undefined);
      if (enregistreur.current?.state === "recording") {
        annule.current = true;
        enregistreur.current.stop();
      }
      flux?.getTracks().forEach((p) => p.stop());
    };
  }, []);

  // Échap annule la note vocale.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      annule.current = true;
      rappels.current.onAnnuler();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  return (
    <div className="flex h-[72px] items-center gap-1.5 rounded-full bg-(--glass-bar) px-1.5">
      <button
        ref={annuler}
        type="button"
        aria-label="Annuler l'enregistrement"
        onClick={() => {
          annule.current = true;
          onAnnuler();
        }}
        className={cn(
          ROND,
          "text-muted-foreground hover:bg-ink/6 hover:text-ink",
        )}
      >
        <X className="size-5" aria-hidden />
      </button>
      <span className="flex items-center gap-1.5 font-semibold" role="status">
        <span aria-hidden className="bat size-[9px] rounded-full bg-ink" />
        {pret ? "Écoute" : "Micro"}
      </span>
      <span
        role="timer"
        aria-label={`Durée ${duree(ms)}, ${DUREE_MAX} secondes au plus`}
        className="min-w-10 font-mono text-[15px] tabular-nums"
      >
        {duree(ms)}
      </span>
      {/* L'onde est décorative : masquée aux lecteurs d'écran par son enveloppe
          (aria-hidden sur un canvas compte comme sur un élément focalisable). */}
      <span aria-hidden className="block h-9 min-w-10 flex-1">
        <canvas ref={toile} className="block size-full text-ink" />
      </span>
      <button
        type="button"
        aria-label="Envoyer la note vocale"
        disabled={!pret}
        onClick={() => {
          if (enregistreur.current?.state === "recording")
            enregistreur.current.stop();
        }}
        className="grid size-[58px] shrink-0 place-items-center rounded-full bg-teal-text text-surface transition-[background-color,transform,opacity] duration-150 ease-hal hover:bg-(--teal-hover) active:scale-[0.94] disabled:opacity-50"
      >
        <ArrowUp className="size-6" aria-hidden />
      </button>
    </div>
  );
}
