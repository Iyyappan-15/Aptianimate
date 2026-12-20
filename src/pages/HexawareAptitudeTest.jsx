import { useAuth } from '../contexts/AuthContext';
import {checkCodingAccess,codingEnabled,hostedCoding,assessmentKey} from '../services/hexawareCoding';
import { useState, useEffect, useCallback, useRef } from 'react';
import { PreTestScreen, SectionView } from '../components/mock-test/CompanyRoom';
import { startCompanyMock } from '../services/mockTestService';
import CompanyScoring from '../components/mock-test/CompanyScoring';
import { useMockTest } from '../hooks/useMockTest';
// Generate a unique session ID per test
function generateSessionId() {
  return `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export default function HexawareAptitudeTest({ navigate, company = 'Hexaware' }) {
  const { user } = useAuth();
  const userId = user?.id;
  const track = company === 'TCS' ? 'tcs-ninja' : 'hexaware';
  const [phase, setPhase] = useState('instructions'); // instructions | loading | test | results
  const [startError,setStartError]=useState('');
  const [sectionsConfig, setSectionsConfig] = useState([]);
  const [sessionId] = useState(generateSessionId);
  const [canCode, setCanCode] = useState(!hostedCoding && codingEnabled);

  const ticket = useRef(null);
  const pendingKey = assessmentKey(track, 'pending-score', userId);
  const [submission, setSubmission] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(pendingKey)); }
    catch { return null; }
  });

  // ── Start test: fetch questions ───────────────────────
  const handleStart = useCallback(async () => {
    setPhase('loading');
    try {
      let allowCoding = company === 'Hexaware' && !hostedCoding && codingEnabled;
      if (company === 'Hexaware' && hostedCoding) {
        const access = await checkCodingAccess();
        allowCoding = access.status === 'invited';
      }
      setCanCode(allowCoding);
      const assignment = await startCompanyMock(company, userId);
      ticket.current = assignment.ticket;
      setSectionsConfig(assignment.sections);
      setPhase('test');
    } catch (err) {
      console.error('Failed to load questions:', err);
      setStartError(err.message);
      setPhase('error');
    }
  }, [userId, company]);

  const handleOverallSubmit = useCallback(({ state, forced = false }) => {
    const pending = { state, forced, canCode, ticket: ticket.current };
    sessionStorage.setItem(pendingKey, JSON.stringify(pending));
    setSubmission(pending);
  }, [canCode, pendingKey]);

  if (submission) return <CompanyScoring submission={submission} storageKey={pendingKey}
    track={track} userId={userId} navigate={navigate} />;

  if (phase === 'instructions') {
    return <PreTestScreen company={company} track={track} navigate={navigate} onStart={handleStart} />;
  }

  if (phase === 'loading') {
    return (
      <div style={{
        minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: '16px', color: 'var(--muted)',
      }}>
        <div style={{
          width: '48px', height: '48px', border: '4px solid var(--border)',
          borderTopColor: 'var(--violet)', borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
        <p style={{ fontWeight: 600 }}>Loading mock test environment…</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div style={{
        minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', textAlign: 'center', gap: '12px', padding: '40px 20px',
      }}>
        <div style={{ fontSize: '3rem' }}>❌</div>
        <h2 style={{ color: 'var(--text)' }}>Unable to start the mock</h2><p>{startError}</p>
        <button
          onClick={handleStart}
          style={{
            padding: '12px 28px', borderRadius: '10px', border: 'none', background: 'var(--violet)',
            color: '#fff', fontWeight: 700, cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (phase === 'test' && sectionsConfig.length > 0) {
    return <TestRunner company={company} storageKey={assessmentKey(track, 'progress', userId)} sectionsConfig={sectionsConfig} sessionId={sessionId} onOverallSubmit={handleOverallSubmit} />;
  }

  return null;
}

// ──────────────────────────────────────────────────────────
// Helper Runner Wrapper
// ──────────────────────────────────────────────────────────
export function TestRunner({ sectionsConfig, sessionId, onOverallSubmit, company='Hexaware', storageKey }) {
  const {
    state,
    activeSection,
    currentQuestion,
    unansweredCount,
    navigate,
    selectAnswer,
    clearAnswer,
    toggleMark,
    submitSection
  } = useMockTest({ sectionsConfig, onSubmitOverall: onOverallSubmit, sessionId, storageKey });

  const [cheatStrikes, setCheatStrikes] = useState(0);
  const [showCheatWarning, setShowCheatWarning] = useState(false);
  const [showFullscreenWarning, setShowFullscreenWarning] = useState(false);
  
  // Use a ref to always have the latest state for the event listener without re-binding
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setCheatStrikes(prev => {
          const newStrikes = prev + 1;
          if (newStrikes >= 4) {
             onOverallSubmit({ state: stateRef.current, forced:true });
          } else {
             setShowCheatWarning(true);
          }
          return newStrikes;
        });
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setShowFullscreenWarning(true);
      } else {
        setShowFullscreenWarning(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [onOverallSubmit]);

  const sectionConfig = sectionsConfig[state.currentSectionIndex];

  return (
    <>
      <SectionView key={activeSection.id}
        company={company} sectionConfig={sectionConfig}
        activeSection={activeSection}
        currentQuestion={currentQuestion}
        unansweredCount={unansweredCount}
        navigate={navigate}
        selectAnswer={selectAnswer}
        clearAnswer={clearAnswer}
        toggleMark={toggleMark}
        submitSection={submitSection}
      />
      {showCheatWarning && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 99999, textAlign: 'center', padding: '20px'
        }}>
          <div style={{ fontSize: '4rem', marginBottom: '16px' }}>⚠️</div>
          <h2 style={{ color: '#ef4444', fontSize: '2rem', fontWeight: 900, marginBottom: '12px' }}>Tab Switch Detected</h2>
          <p style={{ color: '#fff', fontSize: '1.1rem', maxWidth: '400px', lineHeight: 1.6, marginBottom: '32px' }}>
            Warning {cheatStrikes} of 3. Please do not leave this window or switch tabs during the test. Your test will automatically submit upon the 4th violation. The timer is still running.
          </p>
          <button
            onClick={() => setShowCheatWarning(false)}
            style={{
              padding: '14px 32px', borderRadius: '12px', border: 'none', background: 'linear-gradient(135deg, #ef4444, #dc2626)',
              color: '#fff', fontWeight: 800, fontSize: '1.1rem', cursor: 'pointer', boxShadow: '0 8px 24px rgba(239,68,68,0.4)',
            }}
          >
            Continue Test
          </button>
        </div>
      )}
      {showFullscreenWarning && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(12px)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 99999, textAlign: 'center', padding: '20px'
        }}>
          <div style={{ fontSize: '4rem', marginBottom: '16px' }}>📺</div>
          <h2 style={{ color: '#f59e0b', fontSize: '2rem', fontWeight: 900, marginBottom: '12px' }}>Fullscreen Exited</h2>
          <p style={{ color: '#fff', fontSize: '1.1rem', maxWidth: '400px', lineHeight: 1.6, marginBottom: '32px' }}>
            For the best experience and to prevent accidental tab switches, please return to fullscreen mode.
          </p>
          <button
            onClick={() => {
              document.documentElement.requestFullscreen().catch(() => {});
              setShowFullscreenWarning(false);
            }}
            style={{
              padding: '14px 32px', borderRadius: '12px', border: 'none', background: 'linear-gradient(135deg, #f59e0b, #d97706)',
              color: '#fff', fontWeight: 800, fontSize: '1.1rem', cursor: 'pointer', boxShadow: '0 8px 24px rgba(245,158,11,0.4)',
            }}
          >
            Return to Fullscreen
          </button>
          <button
            onClick={() => setShowFullscreenWarning(false)}
            style={{
              marginTop: '16px', padding: '10px 24px', borderRadius: '8px', border: 'none', background: 'transparent',
              color: 'var(--muted)', fontWeight: 600, fontSize: '0.95rem', cursor: 'pointer', textDecoration: 'underline'
            }}
          >
            Continue Windowed
          </button>
        </div>
      )}
    </>
  );
}

