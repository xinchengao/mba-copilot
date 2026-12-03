/**
 * Marking a quiz. Free of React and Next.js imports so `node --test` runs it directly.
 */

/** One multiple-choice question; `answer` is the position of the correct option. */
export interface QuizQuestion {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  source: string;
}

export interface QuizResult {
  question: QuizQuestion;
  /** The option the student chose, or null if they skipped the question. */
  picked: number | null;
  correct: boolean;
}

export interface QuizScore {
  results: QuizResult[];
  right: number;
  total: number;
}

/** Mark the student's picks (one per question, null for none) against the answers. */
export function gradeQuiz(
  questions: readonly QuizQuestion[],
  picks: readonly (number | null)[],
): QuizScore {
  const results = questions.map((question, i) => {
    const picked = picks[i] ?? null;
    return { question, picked, correct: picked === question.answer };
  });
  return {
    results,
    right: results.filter((r) => r.correct).length,
    total: questions.length,
  };
}
