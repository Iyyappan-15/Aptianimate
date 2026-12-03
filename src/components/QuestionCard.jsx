// src/components/QuestionCard.jsx

import BookmarkButton from './BookmarkButton';
import { resolveQuestionAnswer, isSelectedOptionCorrect } from '../utils/answerResolver';

export default function QuestionCard({
  question, onSubmit, submitted, selectedOption, onOptionSelect
}) {
  if (!question) return null;
  const resolved = resolveQuestionAnswer(question);
  const hasValidKey = resolved.status === 'valid';
  const verdict = submitted ? isSelectedOptionCorrect(question, selectedOption) : null;

  const getOptionClass = (key) => {
    if (!submitted) return selectedOption === key ? 'option-btn selected' : 'option-btn';
    if (!hasValidKey) return selectedOption === key ? 'option-btn selected' : 'option-btn';
    if (key === resolved.correctLabel) return 'option-btn correct';
    if (key === selectedOption && key !== resolved.correctLabel) return 'option-btn wrong';
    return 'option-btn';
  };

  return (
    <div className="question-card">
      {/* Header */}
      <div className="qc-header">
        <div>
          <div className="qc-meta">
            <span className="qc-concept">{question.concept_name}</span>
            <DiffBadge diff={question.difficulty} />
          </div>
        </div>
        <BookmarkButton questionId={question.id} />
      </div>

      {/* Question */}
      <div className="qc-question">{question.question_text}</div>

      {/* Options */}
      <div className="options-grid">
        {resolved.options.map((opt) => (
          <button
            key={opt.label}
            className={getOptionClass(opt.label)}
            onClick={() => !submitted && onOptionSelect(opt.label)}
            disabled={submitted}
          >
            <span className="opt-letter">{opt.label}</span>
            <span>{opt.text}</span>
            {submitted && hasValidKey && opt.label === resolved.correctLabel && (
              <span style={{ marginLeft: 'auto', color: 'var(--teal)' }}>✓</span>
            )}
            {submitted && hasValidKey && opt.label === selectedOption && opt.label !== resolved.correctLabel && (
              <span style={{ marginLeft: 'auto', color: 'var(--coral)' }}>✗</span>
            )}
          </button>
        ))}
      </div>

      {/* Actions */}
      <div className="qc-actions">
        {!submitted ? (
          <button
            className="btn btn-primary"
            onClick={() => selectedOption && onSubmit(selectedOption)}
            disabled={!selectedOption}
          >
            Submit Answer
          </button>
        ) : (
          <div style={{
            padding: '10px 16px', borderRadius: 'var(--radius-sm)',
            background: verdict === null
              ? 'rgba(245,158,11,0.1)'
              : verdict
                ? 'rgba(29,158,117,0.1)' : 'rgba(216,90,48,0.1)',
            border: `1px solid ${verdict === null ? 'var(--amber)' : verdict ? 'var(--teal)' : 'var(--coral)'}`,
            fontSize: '0.875rem', fontWeight: 600,
            color: verdict === null ? 'var(--amber)' : verdict ? 'var(--teal)' : 'var(--coral)',
            animation: 'slideDown 0.3s ease'
          }}>
            {verdict === null
              ? '⚠️ Official answer unavailable. Watch the explanation below ↓'
              : verdict
                ? '🎉 Correct! Watch the explanation below.'
                : `❌ Not quite. Correct answer: ${resolved.correctLabel}. See explanation ↓`}
          </div>
        )}
      </div>
    </div>
  );
}

function DiffBadge({ diff }) {
  const cls = { Easy: 'badge-easy', Medium: 'badge-medium', Hard: 'badge-hard' }[diff] || 'badge-easy';
  return <span className={`badge ${cls}`}>{diff}</span>;
}
