'use client';

import { CheckCircle2, GraduationCap, Loader2, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { gradeQuiz, type QuizQuestion } from '@/lib/quiz';

interface QuizModalProps {
  /** Documents to quiz on, as for a chat question: undefined is all of them, [] none. */
  documentIds: string[] | undefined;
  chatModel: string;
  onClose: () => void;
}

/**
 * Five multiple-choice questions about the ticked documents. Render it only while it is
 * open: closing it unmounts it, which also starts the next quiz from scratch.
 */
export default function QuizModal({ documentIds, chatModel, onClose }: QuizModalProps) {
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0); // Bumped by "Try again" to fetch a new quiz
  const [current, setCurrent] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/backend/quiz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ document_ids: documentIds, chat_model: chatModel }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || 'Could not write a quiz.');
        if (cancelled) return;
        setQuestions(data.questions);
        setPicks(data.questions.map(() => null));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not write a quiz.');
      }
    })();
    return () => {
      cancelled = true;
    };
    // The quiz is written once per open (or retry): ticking documents meanwhile doesn't restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const tryAgain = () => {
    setQuestions(null);
    setError(null);
    setCurrent(0);
    setPicks([]);
    setFinished(false);
    setAttempt((n) => n + 1);
  };

  const choose = (option: number) => setPicks((prev) => prev.map((p, i) => (i === current ? option : p)));

  const score = questions && finished ? gradeQuiz(questions, picks) : null;
  const question = questions?.[current];
  const isLast = questions !== null && current === questions.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-columbia-600" />
            <h2 className="text-lg font-semibold text-slate-800">Quiz me</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg transition-colors" title="Close">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error ? (
            <div className="text-center py-6">
              <p className="text-sm text-red-700 mb-4">{error}</p>
              <button
                onClick={tryAgain}
                className="px-4 py-2 bg-columbia-600 text-white rounded-lg hover:bg-columbia-700 transition-colors"
              >
                Try again
              </button>
            </div>
          ) : !questions ? (
            <div className="flex flex-col items-center gap-3 py-10 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-columbia-500" />
              <p className="text-sm">Writing your quiz from your documents…</p>
            </div>
          ) : score ? (
            <div className="space-y-5">
              <div className="text-center">
                <p className="text-3xl font-semibold text-slate-800">
                  {score.right} / {score.total}
                </p>
                <p className="text-sm text-slate-600">
                  {score.right === score.total
                    ? 'Perfect. You got every question right.'
                    : `You got ${score.right} right.`}
                </p>
              </div>
              {score.results.map((r, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="flex items-start gap-2">
                    {r.correct ? (
                      <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" aria-label="Right" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-600 flex-shrink-0" aria-label="Wrong" />
                    )}
                    <p className="text-sm font-medium text-slate-800">
                      {i + 1}. {r.question.question}
                    </p>
                  </div>
                  {!r.correct && (
                    <p className="text-sm text-red-700">
                      Your answer: {r.picked === null ? 'none' : r.question.options[r.picked]}
                    </p>
                  )}
                  <p className="text-sm text-green-700">Right answer: {r.question.options[r.question.answer]}</p>
                  {r.question.explanation && <p className="text-sm text-slate-600">{r.question.explanation}</p>}
                  {r.question.source && <p className="text-xs text-slate-500">Source: {r.question.source}</p>}
                </div>
              ))}
              <div className="flex justify-end gap-3">
                <button onClick={onClose} className="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors">
                  Close
                </button>
                <button
                  onClick={tryAgain}
                  className="px-4 py-2 bg-columbia-600 text-white rounded-lg hover:bg-columbia-700 transition-colors"
                >
                  New quiz
                </button>
              </div>
            </div>
          ) : question ? (
            <div className="space-y-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                Question {current + 1} of {questions.length}
              </p>
              <p className="text-base font-medium text-slate-800">{question.question}</p>
              <div className="space-y-2">
                {question.options.map((option, i) => (
                  <button
                    key={i}
                    onClick={() => choose(i)}
                    className={`w-full text-left px-4 py-3 text-sm rounded-lg border transition-colors ${
                      picks[current] === i
                        ? 'border-columbia-500 bg-columbia-50 text-slate-800'
                        : 'border-slate-200 text-slate-700 hover:border-columbia-400 hover:bg-columbia-50'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => (isLast ? setFinished(true) : setCurrent((n) => n + 1))}
                  disabled={picks[current] === null}
                  className="px-4 py-2 bg-columbia-600 text-white rounded-lg hover:bg-columbia-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isLast ? 'See my score' : 'Next'}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
