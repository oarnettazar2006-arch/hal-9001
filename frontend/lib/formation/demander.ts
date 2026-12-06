// Formation tab: asks a question and returns a structured answer.
// Live: POST /api/formation/question through @/lib/api.
// NEXT_PUBLIC_USE_MOCKS=1: the frequent questions are answered from
// frontend/lib/mocks/formation-demo.json (the replay's answers at the start of
// the demo); any other question gets "Je ne sais pas." (O30), like the server
// without a reliable source. The relay's mock would always cite the door procedure.
//
// The optional fields below (etapes, precision, occasion) are proposed to
// Oscar (zone prompt J08). Until they land, every one of them may be absent.
import {
  askFormation,
  type FormationQuestionRequest,
  type Reponse,
  type Source,
} from "@/lib/api";
import demo from "@/lib/mocks/formation-demo.json";
import inconnue from "@/lib/mocks/formation-question-inconnue.json";

export type SourceFormation = Source & { occasion?: string | null };

export type PrecisionDemandee = { question: string; options: string[] };

/** A choice already made by the user, sent back with the question. */
export type Precision = { question: string; choix: string };

export type ReponseFormation = Omit<Reponse, "sources"> & {
  sources: SourceFormation[];
  etapes?: string[];
  precision?: PrecisionDemandee | null;
};

export type QuestionCourante = { id: string; libelle: string };

type QuestionDemo = QuestionCourante & {
  reponse: ReponseFormation;
  apres_precision?: Record<string, ReponseFormation>;
};

const QUESTIONS = demo.questions as QuestionDemo[];

/** Frequent questions for the junior's job (the same ones as the replay). */
export const questionsCourantes: QuestionCourante[] = QUESTIONS.filter(
  (q) => !(q as { cachee?: boolean }).cachee,
).map(({ id, libelle }) => ({ id, libelle }));

export const poste: string = demo.poste;

/** At most two precision rounds, then the server must answer. */
export const PRECISIONS_MAX = 2;

const enMock = process.env.NEXT_PUBLIC_USE_MOCKS === "1";

function attendre(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function depuisDemo(
  question: string,
  precisions: Precision[],
): ReponseFormation | null {
  const trouvee = QUESTIONS.find((q) => q.libelle === question);
  if (!trouvee) return null;
  const dernier = precisions.at(-1);
  if (dernier && trouvee.apres_precision?.[dernier.choix]) {
    return trouvee.apres_precision[dernier.choix];
  }
  return trouvee.reponse;
}

export async function demander(
  question: string,
  precisions: Precision[] = [],
): Promise<ReponseFormation> {
  if (enMock) {
    await attendre(700);
    return depuisDemo(question, precisions) ?? (inconnue as ReponseFormation);
  }
  // `precisions` is ignored by the server until the J08 zone prompt lands.
  const corps = (
    precisions.length > 0 ? { question, precisions } : { question }
  ) as FormationQuestionRequest;
  return askFormation(corps);
}
