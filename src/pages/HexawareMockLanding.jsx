import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { checkCodingAccess, codingEnabled, hostedCoding, readAttempt } from '../services/hexawareCoding';
import { setGoal } from '../utils/localStorage';
import './HexawareCoding.css';

export default function HexawareMockLanding({ navigate }) {
  const { user } = useAuth();
  const [access, setAccess] = useState(() => ({
    status: hostedCoding ? (user ? 'checking' : 'signin') : 'invited',
    message: '',
  }));

  useEffect(() => {
    if (!codingEnabled) return;
    const controller = new AbortController();
    checkCodingAccess(controller.signal).then((res) => {
      if (!controller.signal.aborted) setAccess(res);
    });
    return () => controller.abort();
  }, [user?.id]);

  const canAttendCoding = codingEnabled && access.status === 'invited';
  const existingAttempt = readAttempt(user?.id);

  return <div className="hx-room">
    <button className="hx-link" onClick={() => { setGoal('Mock Tests'); navigate(''); }}>← Back to assessments</button>
    <header className="hx-hero"><small>Company practice</small><h1>Hexaware mock test</h1>
      <p>Choose a timed assessment. The full mock combines aptitude and technical reasoning{canAttendCoding && ' with hands-on coding'}.</p></header>
    <div className="hx-options"><article className="hx-panel"><small>Complete assessment</small><h2>Full mock test</h2>
      <p>Work through quantitative, logical, verbal and technical questions in sequence.{canAttendCoding && ' Finish by solving three coding problems.'}</p>
      <strong>{canAttendCoding ? '120 minutes · Up to 100 marks' : '75 minutes · Up to 70 marks'}</strong>
      <button className="hx-primary" onClick={() => navigate('hexaware-mock/aptitude')}>Start full mock →</button></article>
    {codingEnabled && (
      <article className="hx-panel">
        <small>{hostedCoding ? 'Invite-only pilot · Single section' : 'Single section'}</small>
        <h2>Coding practice</h2>
        {canAttendCoding ? (
          <>
            <p>Write solutions in the editor, check public examples and submit against private tests for partial credit.</p>
            <strong>45 minutes · 3 problems · 30 marks</strong>
            <button className="hx-primary" onClick={() => navigate('hexaware-mock/coding')}>
              {existingAttempt ? 'Resume coding round' : 'Start coding practice'} →
            </button>
          </>
        ) : (
          <>
            <p>Solve 3 coding problems in Python, Java, or C++ with real test-case grading.</p>
            <div style={{
              marginTop: 12,
              padding: '12px 14px',
              borderRadius: 10,
              background: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              fontSize: '0.88rem',
              lineHeight: 1.5,
            }}>
              <strong>🔒 Logged-in & Invited Testers Only:</strong>{' '}
              {access.status === 'checking'
                ? 'Checking coding pilot access…'
                : access.status === 'signin'
                  ? 'Please sign in with an invited Google account to attend the coding problems.'
                  : access.message || 'Only invited accounts can attend the coding problems right now. You can still take the 70-mark MCQ mock test.'}
            </div>
          </>
        )}
      </article>
    )}</div>
  </div>;
}
