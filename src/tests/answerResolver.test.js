import { describe, it, expect } from 'vitest';
import {
  resolveQuestionAnswer,
  isSelectedOptionCorrect,
  getQuestionExplanation,
} from '../utils/answerResolver';

describe('answerResolver', () => {
  it('resolves numeric 0-based index against array options', () => {
    const q = { options: ['16', '20', '24', '12'], correctAnswer: 1 };
    const r = resolveQuestionAnswer(q);
    expect(r.status).toBe('valid');
    expect(r.correctIndex).toBe(1);
    expect(r.correctLabel).toBe('B');
    expect(r.correctText).toBe('20');
    expect(isSelectedOptionCorrect(q, '20')).toBe(true);
    expect(isSelectedOptionCorrect(q, 'B')).toBe(true);
    expect(isSelectedOptionCorrect(q, '16')).toBe(false);
  });

  it('resolves letter keys against object and {label,text} options', () => {
    const qObj = { options: { A: '10', B: '20', C: '30', D: '40' }, correct_answer: 'C' };
    expect(resolveQuestionAnswer(qObj).correctText).toBe('30');
    expect(isSelectedOptionCorrect(qObj, 'C')).toBe(true);

    const qLabeled = {
      options: [
        { label: 'A', text: 'First' },
        { label: 'B', text: 'Second' },
      ],
      correct_answer: 'B',
    };
    expect(resolveQuestionAnswer(qLabeled).correctIndex).toBe(1);
    expect(isSelectedOptionCorrect(qLabeled, 'B')).toBe(true);
  });

  it('treats "Not Available", empty, or null keys as unavailable (never index 0)', () => {
    for (const bad of ['Not Available', 'N/A', '', null, undefined]) {
      const q = { options: ['17', '25', '5', '10'], correct_answer: bad };
      const r = resolveQuestionAnswer(q);
      expect(r.status).toBe('unavailable');
      expect(r.correctIndex).toBeNull();
      expect(isSelectedOptionCorrect(q, '17')).toBeNull();
    }
  });

  it('flags mismatched answer keys as invalid instead of defaulting to index 0', () => {
    const q = { options: ['2', '3', '4', 'All 10 digits'], correctAnswer: '3 (actually all)' };
    const r = resolveQuestionAnswer(q);
    expect(r.status).toBe('invalid');
    expect(r.correctIndex).toBeNull();
    expect(isSelectedOptionCorrect(q, '2')).toBeNull();
  });

  it('extracts explanation from explanation, solution, or stepByStepSolution', () => {
    expect(getQuestionExplanation({ explanation: 'Exp' })).toBe('Exp');
    expect(getQuestionExplanation({ solution: 'Sol' })).toBe('Sol');
    expect(getQuestionExplanation({ stepByStepSolution: ['Step 1', 'Step 2'] })).toBe('Step 1\nStep 2');
  });
});
