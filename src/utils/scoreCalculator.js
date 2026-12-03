import { resolveQuestionAnswer, isSelectedOptionCorrect } from './answerResolver';

/**
 * scoreCalculator.js
 * Pure utility function: takes user answers and questions, returns full analytics.
 */

/**
 * @param {Array} questions  - Array of question objects (with .id and .correctAnswer)
 * @param {Object} answers   - Map of { questionId: selectedOption }
 * @param {Object} marked    - Map of { questionId: true/false } for "Mark for Review"
 * @param {number} timeTakenSeconds - Actual seconds used during the test
 * @param {number} totalSeconds     - Total allowed seconds (e.g. 3000 for 50 mins)
 * @returns {Object} Full analytics object
 */
export function calculateScore({ questions, answers, marked, timeTakenSeconds, totalSeconds }) {
  let correct = 0;
  let incorrect = 0;
  let unattempted = 0;

  const LABELS = ['A', 'B', 'C', 'D'];

  const breakdown = questions.map((q) => {
    const userAnswer = answers[q.id];
    const isAttempted = !!userAnswer;
    const resolved = resolveQuestionAnswer(q);
    const verdict = isAttempted ? isSelectedOptionCorrect(q, userAnswer) : null;
    const isCorrect = verdict === true;
    const isMarkedQ = !!marked[q.id];

    if (!isAttempted) unattempted++;
    else if (verdict === true) correct++;
    else if (verdict === false) incorrect++;

    // Build options as object for consistent usage in results page
    const optionsObj = Array.isArray(q.options)
      ? LABELS.reduce((acc, l, i) => { acc[l] = q.options[i] ?? ''; return acc; }, {})
      : q.options;

    return {
      id: q.id,
      question: q.question,
      options: optionsObj,
      correctAnswer: resolved.status === 'valid' ? resolved.correctLabel : null,
      userAnswer: userAnswer || null,
      isCorrect,
      isAttempted,
      isMarked: isMarkedQ,
      topic: q.topic,
    };
  });

  const attempted = correct + incorrect;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  const score = correct; // 1 mark per correct, no negative marking
  const timeTaken = timeTakenSeconds;
  const timeRemaining = totalSeconds - timeTakenSeconds;

  return {
    score,
    total: questions.length,
    correct,
    incorrect,
    unattempted,
    attempted,
    accuracy,
    timeTaken,
    timeRemaining,
    breakdown,
  };
}
