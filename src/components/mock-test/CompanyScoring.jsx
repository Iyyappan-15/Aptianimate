import { collectMock } from '../../services/mistakes';
import { useEffect, useState } from 'react';
import { gradeCompanyMock } from '../../services/mockTestService';
import { beginCoding, reportKey } from '../../services/hexawareCoding';

export default function CompanyScoring({ submission, storageKey, track, userId, navigate }) {
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    async function finish() {
      const result = await gradeCompanyMock(submission, userId, controller.signal);
      if (controller.signal.aborted) return;
      collectMock(userId, submission.ticket.company, result);
      const next = submission.canCode && !submission.forced;
      if (next) {
        beginCoding(result, userId);
      } else {
        if (submission.canCode && submission.forced) {
          result.coding = { score: 0, total: 30, timeUsed: 0, problems: [], reason: 'Mock automatically submitted before coding.' };
        }
        sessionStorage.setItem(reportKey(track, userId), JSON.stringify(result));
      }
      sessionStorage.removeItem(storageKey);
      navigate(track + '-mock/' + (next ? 'coding' : 'results'));
    }
    finish().catch(err => {
      if (!controller.signal.aborted) setError(err.status === 410 ? 'expired' : 'retry');
    });
    return () => controller.abort();
  }, [submission, retry, storageKey, track, userId, navigate]);

  return <div className="hx-room"><section className="hx-panel" role="status">
    {!error ? <p>Scoring your answers…</p> : <>
      <p>{error === 'expired' ? 'This paper has expired.' : 'Scoring is unavailable. Your answers are saved in this tab.'}</p>
      {error !== 'expired' && <button className="hx-primary" onClick={() => { setError(null); setRetry(retry + 1); }}>Retry scoring</button>}
      <button onClick={() => {
        if (window.confirm('Discard this submission and return to the mock test?')) {
          sessionStorage.removeItem(storageKey);
          navigate(track + '-mock');
        }
      }}>Discard submission</button>
    </>}
  </section></div>;
}
