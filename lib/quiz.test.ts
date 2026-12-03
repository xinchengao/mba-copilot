import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeQuiz, type QuizQuestion } from './quiz.ts';

const q = (answer: number): QuizQuestion => ({
  question: 'Q?',
  options: ['A', 'B', 'C', 'D'],
  answer,
  explanation: 'Because.',
  source: 'notes.pdf',
});

test('gradeQuiz counts the right answers', () => {
  const score = gradeQuiz([q(0), q(1), q(2)], [0, 3, 2]);
  assert.equal(score.right, 2);
  assert.equal(score.total, 3);
  assert.deepEqual(
    score.results.map((r) => r.correct),
    [true, false, true],
  );
});

test('gradeQuiz marks a skipped or missing pick wrong, never right', () => {
  const score = gradeQuiz([q(0), q(0)], [null]);
  assert.equal(score.right, 0);
  assert.deepEqual(
    score.results.map((r) => r.picked),
    [null, null],
  );
});

test('gradeQuiz handles a quiz with no questions', () => {
  assert.deepEqual(gradeQuiz([], []), { results: [], right: 0, total: 0 });
});
