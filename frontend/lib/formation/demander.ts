// Formation tab: asks a question and returns a structured answer.
// Live: POST /api/formation/question through @/lib/api.
// NEXT_PUBLIC_USE_MOCKS=1: the frequent questions are answered from
// frontend/lib/mocks/formation-demo.json (precision step included).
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

/** Most frequent questions for the junior's job (provisional, see the mock file). */
export const questionsCourantes: QuestionCourante[] = QUESTIONS.map(
  ({ id, libelle }) => ({ id, libelle }),
);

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
    const locale = depuisDemo(question, precisions);
    if (locale) {
      await attendre(700);
      return locale;
    }
  }
  // `precisions` is ignored by the server until the J08 zone prompt lands.
  const corps = (
    precisions.length > 0 ? { question, precisions } : { question }
  ) as FormationQuestionRequest;
  return askFormation(corps);
}
