// TypeScript types of the API contract, docs/API.md v1.9.
// Field names stay in French: they are the JSON keys of the contract.

/** ISO 8601 date with time zone, e.g. "2026-12-05T09:04:00+01:00". */
export type IsoDateTime = string;

export type SourceType = "signalement" | "video" | "document";

/** Where a piece of information comes from. */
export type Source = {
  type: SourceType;
  id: string;
  /** "Léna, 9h04" for a report, "Michel · portes" for a video. */
  titre: string;
  auteur: string;
  date: IsoDateTime | null;
  /** "12:34" for a video, null otherwise. */
  minute: string | null;
  /** Cited page of a PDF (from 1), null otherwise. */
  page: number | null;
  /**
   * "/media/<file>#t=<s>" or "/media/<file>#page=<n>".
   * null for a report, and for a validated « Retour terrain » card (no file).
   */
  url: string | null;
  /**
   * O25, optional: the exact words of the cited passage, 280 characters at most
   * (transcript at that minute, text of the PDF page, description of the report).
   * « … » marks a cut. Absent or null in answers recorded before O25.
   */
  extrait?: string | null;
  /**
   * O32, Formation sources only. Absent: the source is in force (and in every
   * answer recorded before O32). « a_revoir »: still cited, with its warning.
   * A replaced or withdrawn source is never cited.
   */
  statut?: StatutSource;
  /** O32: the sentence to show next to the source, e.g. « À revoir : revue dépassée depuis le 01.12.2026 ». */
  avertissement?: string;
  /** O32: the older source this one replaced (an upload with « remplace »). */
  remplace?: SourceRef;
};

// ---- Sources of Formation (O32) ----

/** Life of a Formation source. « a_revoir » also when `revoir_le` is passed (computed on reading). */
export type StatutSource = "en_vigueur" | "a_revoir" | "remplacee" | "retiree";

/** Another Formation source, named. */
export type SourceRef = { media_id: string; titre: string };

/** One source of the Formation base, as the referent (level 3) sees it. GET /api/formation/sources. */
export type SourceFormation = {
  media_id: string;
  titre: string;
  auteur: string;
  /** "video" for video and audio, "document" for written sources (as in Source). */
  type: "video" | "document";
  /** ISO 8601 (AAAA-MM-JJ for an upload), null when unknown. */
  date: string | null;
  niveau: Niveau;
  statut: StatutSource;
  /** Next review, AAAA-MM-JJ; null: no date. */
  revoir_le: string | null;
  /** Why it is to review or withdrawn, e.g. « Retour terrain validé le 06.12 : 3 signalements ». */
  motif: string | null;
  /** The source that replaced this one (statut « remplacee »). */
  remplace_par: SourceRef | null;
  /** The source this one replaced. */
  remplace: SourceRef | null;
  /** Ready to show; null when in force. */
  avertissement: string | null;
};

/** GET /api/formation/sources: to review first; `a_revoir` counts them. */
export type SourcesResponse = { sources: SourceFormation[]; a_revoir: number };

/** PATCH /api/formation/sources/<media_id>. « remplacee » only comes from an upload. */
export type PatchSourceRequest = { statut: "en_vigueur" | "a_revoir" | "retiree"; motif?: string; revoir_le?: string };

export type SourceResponse = { source: SourceFormation };

/** POST /api/formation/sources (multipart). PDF, .txt or .md, 4 Mo at most. */
export type DepotSourceRequest = {
  fichier: Blob;
  /** Only its extension tells Markdown from text; the server reads the type in the content. */
  nomFichier?: string;
  titre: string;
  auteur: string;
  /** AAAA-MM-JJ, default today. */
  date?: string;
  /** Default 1. */
  niveau?: Niveau;
  /** AAAA-MM-JJ, default 12 months from today. */
  revoir_le?: string;
  /** media_id of the source this upload replaces: it becomes « remplacee ». */
  remplace?: string;
};

/** 201: the new source, and the replaced one (now « remplacee ») or null. */
export type DepotSourceResponse = { source: SourceFormation; remplacee: SourceFormation | null };

/**
 * O25: where an answer was computed. `modeles` lists only the local models
 * really called (« Je ne sais pas. » without Ministral: ["bge-m3"]).
 * Say « aucune IA externe », never « rien ne sort du site ».
 */
export type Calcul = {
  local: true;
  ia_externe: false;
  /** In order of first call: "whisper-small", "ministral-3:14b", "bge-m3". */
  modeles: string[];
  /** Measured on the server, from the request read to the answer ready. */
  duree_ms: number;
  /** When the answer was ready (Europe/Paris). */
  mesure: IsoDateTime;
};

export type Gravite = "haute" | "moyenne" | "basse";
export type Statut = "ouvert" | "resolu";

/** `resolution` field of a resolved report. */
export type Resolution = {
  par: string;
  /**
   * When the problem was settled (Europe/Paris). O27: the `heure` sent with the PATCH
   * (time said in the repair note) when it lies between the report and now, else the
   * server time of the PATCH.
   */
  le: IsoDateTime;
  note: string;
};

/** Report card without id, as sent to POST /api/signalements. */
export type FicheBase = {
  /** UUID v4 from transcription, or generated once for a manual draft. Reuse it on retry. */
  operation_id?: string;
  materiel: string;
  organe: string;
  heure: IsoDateTime;
  /** Lieu may stay empty. */
  lieu: string;
  /** An id from GET /api/secteurs. */
  secteur: string;
  gravite: Gravite;
  description: string;
  auteur: string;
  transcription?: string;
};

/** Saved report card. */
export type Fiche = FicheBase & {
  id: string;
  statut: Statut;
  transcription: string;
  resolution: Resolution | null;
  /**
   * O11. "/api/signalements/<id>/photo" when a photo was joined at validation,
   * else null. Use it as is in <img src>. Optional for older mocks.
   */
  photo_url?: string | null;
};

/** O11. Draft fields read on the photo only (not in the note): the agent confirms them. */
export type ChampLuSurPhoto = "materiel" | "lieu" | "organe";

/**
 * Draft card returned by POST /api/signalements/transcrire. Nothing is saved.
 * Any field the note does not give is "" (to fill in on screen).
 */
export type FicheBrouillon = Omit<FicheBase, "secteur" | "gravite"> & {
  secteur: string;
  gravite: Gravite | "";
  statut: "ouvert";
  transcription: string;
  resolution?: null;
};

export type Secteur = { id: string; nom: string };

// ---- Requests ----

export type TranscrireTexteRequest = { texte: string; auteur: string };

/**
 * `heure` (O27, optional): the `fiche.heure` of the repair draft (« il est 14h10 »).
 * Becomes `resolution.le` if it lies between the report and now; else the server time.
 */
export type ResoudreRequest = { statut: "resolu"; par: string; note: string; heure?: IsoDateTime };
export type RouvrirRequest = { statut: "ouvert" };
export type PatchSignalementRequest = ResoudreRequest | RouvrirRequest;

export type BriefParams = { secteur: string; depuis?: IsoDateTime };

export type BriefQuestionRequest = { secteur: string; depuis?: IsoDateTime; question: string };

export type FormationQuestionRequest = { question: string };

/** Body of POST /api/formation/propositions/<id>/valider. Without `texte`: the proposed text. */
export type ValiderPropositionRequest = { par: string; texte?: string };

/** Body of POST /api/formation/propositions/<id>/rejeter. */
export type RejeterPropositionRequest = { par?: string };

// ---- Voice closing (O05) ----

/** What a dictated note is about. */
export type Nature = "probleme" | "reparation";

/** Open report a dictated repair may close. Nothing is closed until the front sends the PATCH. */
export type CloturePossible = {
  id: string;
  /** "Ce message règle-t-il le problème de Sami de 10h15 ?" */
  texte: string;
};

// ---- Loop from the field to Formation (O05) ----

export type StatutProposition = "proposee" | "validee" | "rejetee";

/** Who validated or rejected a proposal, at what server time. */
export type Decision = { par: string; le: IsoDateTime };

/** Training card proposed to the referent after 3 close reports. */
export type Proposition = {
  id: string;
  statut: StatutProposition;
  secteur: string;
  organe: string;
  /** "Retour terrain · Porte · Rame 63B" */
  titre: string;
  /** Fill-in-the-blanks text, no language model. Frozen once decided. */
  texte: string;
  nombre: number;
  creee_le: IsoDateTime;
  /** Source reports, oldest first, with their `resolution`. */
  fiches: Fiche[];
  decision: Decision | null;
  /** Formation source once validated (type "document", auteur "Retour terrain", url null). */
  source: Source | null;
};

// ---- Responses ----

export type SecteursResponse = { secteurs: Secteur[] };

export type TranscrireResponse = {
  transcription: string;
  fiche: FicheBrouillon;
  /** false: the local AI (Ollama) did not answer; most fields are empty. */
  assistee: boolean;
  /** "" when `assistee` is false. */
  nature: Nature | "";
  /** For a repair: the closest open report of the same sector, else null. */
  cloture_possible: CloturePossible | null;
  /** O11. Fields whose value comes from the photo only, e.g. ["materiel"]. [] without photo. */
  lu_sur_photo?: ChampLuSurPhoto[];
  /** O11. Inscriptions the local AI read on the photo ("RAME 63B"), "" otherwise. */
  texte_photo?: string;
  /** O25. Local models really called and server time. Absent in mocks and old recordings. */
  calcul?: Calcul | null;
};

export type PropositionsResponse = { propositions: Proposition[] };

export type PropositionResponse = { proposition: Proposition };

export type FicheResponse = { fiche: Fiche };

/** Expert bridge: fill-in-the-blanks text, no language model. */
export type Pont = { texte: string; source: Source };

export type BriefProbleme = {
  fiche: Fiche;
  source: Source;
  /** null under the similarity threshold or when the local AI is off. */
  pont: Pont | null;
};

export type BriefResolu = {
  fiche: Fiche;
  source: Source;
  /** Ready to display. */
  texte: string;
};

export type BriefResponse = {
  secteur: string;
  depuis: IsoDateTime;
  problemes: BriefProbleme[];
  resolus: BriefResolu[];
  /** O14: counts of the last 7 days, ready to show. Absent from answers recorded before O14. */
  metriques?: BriefMetriques;
};

// ---- Metrics (O14): exact SQL counts, no language model ----

export type MetriquesParams = { secteur: string; depuis?: IsoDateTime; jusqua?: IsoDateTime };

/** Reports of one part, one piece of equipment or one place. */
export type MetriqueCompte = {
  /** Counting key: "porte", "rame 63b", "voie 11" ("" when the field was empty). */
  cle: string;
  /** As shown: "Porte", "Rame 63B", "voie 11". */
  libelle: string;
  /** Reported during the period. */
  nombre: number;
  ouverts: number;
  regles: number;
  /** Reported during the previous period of the same length. */
  precedent: number;
  /** nombre - precedent. */
  ecart: number;
};

export type ResolutionMoyenne = {
  nombre: number;
  /** null when no report of the period is resolved. */
  minutes: number | null;
  /** "5 h 12 min", or "aucun problème réglé". */
  texte: string;
};

/** A problem that comes back: the same part at the same place. */
export type MetriqueRecurrent = {
  organe: string;
  lieu: string;
  nombre: number;
  ouverts: number;
  materiels: number;
  dernier: IsoDateTime;
  texte: string;
};

export type MetriquePeriode = {
  depuis: IsoDateTime;
  jusqua: IsoDateTime;
  total: number;
  ouverts: number;
  regles: number;
  resolution_moyenne: ResolutionMoyenne;
};

export type MetriquesResponse = {
  secteur: string;
  depuis: IsoDateTime;
  jusqua: IsoDateTime;
  fuseau: string;
  total: number;
  ouverts: number;
  regles: number;
  /** Simulated history reports among `total` (show "données simulées"). */
  simulees: number;
  /** total - precedente.total. */
  ecart: number;
  resolution_moyenne: ResolutionMoyenne;
  par_organe: MetriqueCompte[];
  par_materiel: MetriqueCompte[];
  par_lieu: MetriqueCompte[];
  recurrents: MetriqueRecurrent[];
  precedente: MetriquePeriode;
  /** O23: questions asked to HAL over the same period. Absent or null: no question log. */
  questions?: QuestionsMetriques | null;
};

/** Questions of one theme over the period (O23). */
export type ThemeQuestions = {
  /** Theme key, found without AI: "porte", "pantographe", "autre". */
  cle: string;
  /** As shown: "Porte", "Autre". */
  libelle: string;
  nombre: number;
  /** Answered "Je ne sais pas." (sait = false): knowledge to record with an expert. */
  sans_reponse: number;
  /** Latest question of the theme left without answer, else the latest one. */
  exemple: string;
};

/** Questions asked to HAL (O23): the sector's brief questions and every Formation question. */
export type QuestionsMetriques = {
  total: number;
  sans_reponse: number;
  /** Simulated history questions among `total` (show "données simulées" when > 0). */
  simulees: number;
  /** 5 at most, most asked first. */
  par_theme: ThemeQuestions[];
};

/** GET /api/fil (O10): live feed of the big screen. Poll every 5 s at most. */
export type FilParams = { depuis?: IsoDateTime; limite?: number };

/** Latest validated reports of every sector, newest first. */
export type FilResponse = {
  /** The start asked for (Paris time), or null: the latest ones, whatever their date. */
  depuis: IsoDateTime | null;
  /** Server time of the answer. */
  maintenant: IsoDateTime;
  fiches: Fiche[];
};

/** Line of the brief: "Cette semaine sur ton secteur : 7 portes, 2 freins." */
export type BriefMetriques = {
  texte: string;
  /** "Problème qui revient : porte, voie 11, 7 fois en 7 jours.", or null. */
  alerte: string | null;
  detail: MetriquesResponse;
};

/** Cited answer. `[n]` in `reponse` refers to `sources[n-1]`. */
export type Reponse = {
  reponse: string;
  sources: Source[];
  /** false: "Je ne sais pas.", no sources. */
  sait: boolean;
  /** O25. Local models really called and server time. Absent in old recordings. */
  calcul?: Calcul | null;
};

// ---- Recording requests (O25) ----

/** A theme of `metriques.questions.par_theme` that HAL asks the expert to record. */
export type DemandeEnregistrement = {
  /** "dem_3f9a1c2b7d4e" */
  id: string;
  /** Key of `metriques.questions.par_theme[].cle`, e.g. "pantographe". */
  theme: string;
  /** "Pantographe" */
  libelle: string;
  /** Latest question of the theme left without an answer (else the latest question). */
  exemple: string;
  statut: "a_enregistrer";
  /** Server time of the request (Europe/Paris). */
  creee: IsoDateTime;
};

/** POST /api/formation/demandes */
export type DemandeEnregistrementRequest = { theme: string };

/** GET /api/formation/demandes: latest first. */
export type DemandesResponse = { demandes: DemandeEnregistrement[] };

// ---- Demo state (O12, replay mode) ----

/**
 * lena: Léna's card validated. resolu: Marc's repair validated or a card resolved.
 * boucle (O16): the loop's "Retour terrain" card validated.
 */
/** O32: « revoir », Michel's video shown « à revoir »; « depot », version 2 uploaded in its place. */
export type EtapeDemo = "lena" | "resolu" | "boucle" | "revoir" | "depot";

/** O16: a demo scene, opened by its link (cookies set, then redirect). */
export type SceneDemo = {
  nom: "depart" | "apres-lena" | "apres-marc" | "boucle" | "referent" | "stagiaire" | "depot";
  titre: string;
  etapes: EtapeDemo[];
  /** Demo account signed in by the scene, null: signed out. */
  compte: string | null;
  /** Page opened when the link has no ?vers=. */
  page: string;
  /** /api/demo/scene/<nom>, add ?vers=/<page> to open another page. */
  lien: string;
};

/** GET /api/demo and POST /api/demo/reset. O16 fields: only in GET /api/demo. */
export type DemoStateResponse = {
  etapes: EtapeDemo[];
  compte?: string | null;
  scene?: SceneDemo["nom"] | null;
  scenes_actives?: boolean;
  scenes?: SceneDemo[];
};

// ---- Sign-in and access levels (O15) ----

/** Level of a Formation chunk: 1 everyone, 2 technician and up, 3 referent and up. */
export type Niveau = 1 | 2 | 3;

export type Role = "stagiaire" | "technicien" | "referent" | "admin";

/** The signed-in user. `voit_tout`: the admin, who reads every level. */
export type Utilisateur = { identifiant: string; nom: string; role: Role; niveau: Niveau; voit_tout: boolean };

/** POST /api/auth/connexion body. */
export type ConnexionRequest = { identifiant: string; mot_de_passe: string };

/**
 * POST /api/auth/connexion, POST /api/auth/deconnexion, GET /api/auth/moi, POST /api/auth/demo.
 * Without session: `{ utilisateur: null, niveau: 1, voit_tout: false }`.
 * O27, demo session (loginDemo): `{ utilisateur: null, niveau: 1, voit_tout: false, demo: true }`.
 * No account behind it: show « Démo », never a person's name.
 */
export type SessionResponse = {
  utilisateur: Utilisateur | null;
  niveau: Niveau;
  voit_tout: boolean;
  /** O27: true only for the demo session (recorded answers only). Absent otherwise. */
  demo?: boolean;
};

// ---- Errors ----

export type ApiErrorCode =
  | "REQUETE_INVALIDE"
  | "MODELE_INDISPONIBLE"
  | "AUDIO_ILLISIBLE"
  // Voice note or photo above its cap (O24):
  | "NOTE_TROP_LONGUE"
  | "PHOTO_TROP_GRANDE"
  | "TRANSCRIPTION_VIDE"
  | "CHAMP_MANQUANT"
  | "SECTEUR_INCONNU"
  | "SIGNALEMENT_INCONNU"
  | "QUESTION_VIDE"
  | "PROPOSITION_INCONNUE"
  | "PROPOSITION_TRAITEE"
  // Recording request (O25): theme absent from the asked questions.
  | "THEME_INCONNU"
  | "PHOTO_ILLISIBLE"
  | "PHOTO_ABSENTE"
  // Sign-in (O15):
  | "IDENTIFIANTS_INVALIDES"
  | "SESSION_INVALIDE"
  | "CONNEXION_REQUISE"
  | "ACCES_REFUSE"
  // Sources of Formation (O32):
  | "SOURCE_INCONNUE"
  | "DOCUMENT_ILLISIBLE"
  | "FICHIER_TROP_LOURD"
  | "REQUETE_TROP_LOURDE"
  | "FORMAT_REFUSE"
  // Added by the Next.js relay (frontend/app/api/):
  | "BACKEND_INDISPONIBLE"
  | "MOCK_ABSENT"
  | "MOCK_INVALIDE"
  // Added by the client when the answer is not the expected JSON:
  | "REPONSE_ILLISIBLE";

export type ApiErrorBody = { error: { code: ApiErrorCode | (string & {}); message: string } };
