// src/utils/answerResolver.js
// Unified answer-key normalization and grading helper across all question banks.

const DEFAULT_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const UNAVAILABLE_MARKERS = new Set([
  'not available',
  'n/a',
  'na',
  'unavailable',
  'tbd',
  'unknown',
]);

export function getOptionText(opt) {
  if (opt === null || opt === undefined) return '';
  if (typeof opt === 'object') {
    if (typeof opt.text === 'string') return opt.text;
    if (opt.text !== undefined && opt.text !== null) return String(opt.text);
    if (opt.image) return '(Image Option)';
    return '';
  }
  return String(opt);
}

export function normalizeOptions(options) {
  if (!options) return [];

  if (Array.isArray(options)) {
    return options.map((opt, index) => {
      const label =
        typeof opt === 'object' && opt !== null && opt.label
          ? String(opt.label).trim().toUpperCase()
          : DEFAULT_LABELS[index] || String(index + 1);
      const image = typeof opt === 'object' && opt !== null ? opt.image || null : null;
      return {
        index,
        label,
        text: getOptionText(opt),
        image,
        raw: opt,
      };
    });
  }

  if (typeof options === 'object') {
    return Object.entries(options).map(([key, val], index) => {
      const image = typeof val === 'object' && val !== null ? val.image || null : null;
      return {
        index,
        label: String(key).trim().toUpperCase(),
        text: getOptionText(val),
        image,
        raw: val,
      };
    });
  }

  return [];
}

export function isUnavailableAnswerKey(rawKey) {
  if (rawKey === null || rawKey === undefined) return true;
  if (typeof rawKey === 'string') {
    const trimmed = rawKey.trim().toLowerCase();
    return trimmed === '' || UNAVAILABLE_MARKERS.has(trimmed);
  }
  return false;
}

/**
 * Resolve a question's correct option without ever silently falling back to index 0.
 * @returns {{
 *   status: 'valid' | 'unavailable' | 'invalid',
 *   correctIndex: number | null,
 *   correctLabel: string | null,
 *   correctText: string,
 *   options: Array<{ index: number, label: string, text: string, image: string|null, raw: any }>
 * }}
 */
export function resolveQuestionAnswer(question) {
  const options = normalizeOptions(question?.options);
  const rawKey =
    question?.correctAnswer ??
    question?.correct_answer ??
    question?.answer ??
    question?.correctOption;

  if (options.length === 0 || isUnavailableAnswerKey(rawKey)) {
    return {
      status: 'unavailable',
      correctIndex: null,
      correctLabel: null,
      correctText: '',
      options,
    };
  }

  // 1. Numeric 0-based index
  if (typeof rawKey === 'number') {
    if (Number.isInteger(rawKey) && rawKey >= 0 && rawKey < options.length) {
      const hit = options[rawKey];
      return {
        status: 'valid',
        correctIndex: rawKey,
        correctLabel: hit.label,
        correctText: hit.text,
        options,
      };
    }
    return { status: 'invalid', correctIndex: null, correctLabel: null, correctText: '', options };
  }

  if (typeof rawKey === 'string') {
    const trimmed = rawKey.trim();

    // 2. Exact option text match first (so numeric option text like "2" matches text "2", not index 2)
    const exactTextIdx = options.findIndex((o) => o.text.trim() === trimmed);
    if (exactTextIdx !== -1) {
      const hit = options[exactTextIdx];
      return {
        status: 'valid',
        correctIndex: exactTextIdx,
        correctLabel: hit.label,
        correctText: hit.text,
        options,
      };
    }

    // 3. Label match ("A", "b", "Option A", "A)")
    const labelMatch = trimmed.match(/^(?:option\s*)?([A-Z])(?:\)|\.|:)?$/i);
    if (labelMatch) {
      const letter = labelMatch[1].toUpperCase();
      const labelIdx = options.findIndex((o) => o.label === letter);
      if (labelIdx !== -1) {
        const hit = options[labelIdx];
        return {
          status: 'valid',
          correctIndex: labelIdx,
          correctLabel: hit.label,
          correctText: hit.text,
          options,
        };
      }
    }

    // 4. Case-insensitive text match
    const ciTextIdx = options.findIndex(
      (o) => o.text.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (ciTextIdx !== -1) {
      const hit = options[ciTextIdx];
      return {
        status: 'valid',
        correctIndex: ciTextIdx,
        correctLabel: hit.label,
        correctText: hit.text,
        options,
      };
    }

    // 5. Numeric index stored as string ("0".."3")
    if (/^\d+$/.test(trimmed)) {
      const numIdx = Number(trimmed);
      if (numIdx >= 0 && numIdx < options.length) {
        const hit = options[numIdx];
        return {
          status: 'valid',
          correctIndex: numIdx,
          correctLabel: hit.label,
          correctText: hit.text,
          options,
        };
      }
    }
  }

  return { status: 'invalid', correctIndex: null, correctLabel: null, correctText: '', options };
}

/**
 * Grade a user's selected option (label, text, option object, or index).
 * Returns null if the question has no valid answer key (must not reduce accuracy).
 */
export function isSelectedOptionCorrect(question, selectedValue) {
  const resolved = resolveQuestionAnswer(question);
  if (resolved.status !== 'valid') return null;

  const target = resolved.options[resolved.correctIndex];
  if (selectedValue === null || selectedValue === undefined) return false;

  if (typeof selectedValue === 'number') {
    return selectedValue === resolved.correctIndex;
  }

  if (typeof selectedValue === 'object') {
    if (selectedValue === target.raw) return true;
    if (selectedValue.label && String(selectedValue.label).trim().toUpperCase() === target.label) {
      return true;
    }
    return getOptionText(selectedValue).trim() === target.text.trim();
  }

  const selStr = String(selectedValue).trim();
  if (selStr.toUpperCase() === target.label) return true;
  if (selStr === target.text.trim()) return true;
  return false;
}

export function getQuestionExplanation(question) {
  if (!question) return '';
  if (typeof question.explanation === 'string' && question.explanation.trim()) {
    return question.explanation.trim();
  }
  if (typeof question.solution === 'string' && question.solution.trim()) {
    return question.solution.trim();
  }
  if (Array.isArray(question.stepByStepSolution) && question.stepByStepSolution.length > 0) {
    return question.stepByStepSolution.join('\n');
  }
  return '';
}
