/**
 * Notes de démo d'Informer : la scène se joue sans micro.
 * Le texte est la transcription enregistrée de chaque note (frontend/lib/api/replay/,
 * étapes `transcrire-lena` et `transcrire-reparation`). En mode rejoué, le relais rend
 * l'enregistrement de la personne nommée dans `auteur` ; en direct, le texte est lu
 * par le serveur comme une note écrite.
 */
export type NoteDemo = {
  cle: "lena" | "marc";
  auteur: string;
  /** Libellé du bouton : qui, et à quelle heure de la journée de démo. */
  libelle: string;
  texte: string;
};

export const NOTES_DEMO: NoteDemo[] = [
  {
    cle: "lena",
    auteur: "Léna",
    libelle: "Léna, 9h04",
    texte:
      "Ici Léna, il est 9h04. Je suis gare de Lyon, voie 11, sur la rame 63B, un train pour la Suisse. La porte de la deuxième voiture ne se verrouille plus. J'ai fait le réarmement depuis le pupitre, ça ne suffit pas. C'est urgent, le train ne peut pas partir comme ça.",
  },
  {
    cle: "marc",
    auteur: "Marc",
    libelle: "Marc, 14h10",
    texte:
      "Ici Marc, il est 14h10, gare de Lyon, voie 11 sur la rame 63B. Je nettoie le capteur de fin de course de la porte de la deuxième voiture. Elle se verrouille de nouveau, c'est réparé.",
  },
];
