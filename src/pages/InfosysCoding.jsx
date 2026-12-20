import { collectMock } from '../services/mistakes';
import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { assessmentKey, codingApi, beginCoding, checkCodingAccess, codingEnabled, readAttempt, reportKey } from '../services/hexawareCoding';
import { setGoal } from '../utils/localStorage';
import { TestRunner } from './HexawareAptitudeTest';
import questions from '../data/infosysAptitude.json';
import './HexawareCoding.css';

const track='infosys-mock';
const config=[{id:'aptitude',questions,totalSeconds:15*60}];

export default function InfosysCoding({navigate, assessment=false}){
  const {user}=useAuth();
  const sessionKey = assessmentKey(track, 'session', user?.id);
  const progressKey = assessmentKey(track, 'progress', user?.id);
  const [access,setAccess]=useState({status:'checking'});
  useEffect(()=>{
    if(!codingEnabled)return;
    const controller=new AbortController();
    checkCodingAccess(controller.signal).then(result=>{if(!controller.signal.aborted)setAccess(result);});
    return ()=>controller.abort();
  },[user?.id]);
  const canCode=codingEnabled && access.status==='invited';
  function start(){
    const next = { id: crypto.randomUUID(), withCoding: canCode };
    sessionStorage.setItem(sessionKey, JSON.stringify(next));
    setSession(next);
    navigate('infosys-mock/aptitude');
  }
  const [session, setSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(sessionKey) || 'null'); }
    catch { return null; }
  });
  if(assessment && session){
    if (session.submission) {
      return <GradeAptitude session={session} sessionKey={sessionKey} userId={user?.id} navigate={navigate} />;
    }
    function finish(submission) {
      sessionStorage.setItem(sessionKey, JSON.stringify({ ...session, submission }));
      sessionStorage.removeItem(progressKey);
      setSession({ ...session, submission });
    }
    return <TestRunner company="Infosys" sectionsConfig={config} sessionId={session.id} storageKey={progressKey} onOverallSubmit={finish}/>;
  }
  return <div className="hx-room">
    <button className="hx-link" onClick={()=>{ setGoal('Mock Tests'); navigate(''); }}>← Back to assessments</button>
    <header className="hx-hero"><small>Company practice</small><h1>Infosys mock test</h1>
    <p>Practice quantitative aptitude, logical reasoning and verbal ability. The coding round draws three or four distinct problems from 36 community-inspired topics.</p></header>
    <div className="hx-options"><article className="hx-panel"><small>Complete assessment</small><h2>Full mock test</h2>
      <p>Answer 12 aptitude questions.{canCode && ' Then solve three or four coding problems in the editor.'}</p>
      <strong>{canCode?'60 minutes · 42–52 marks':'15 minutes · 12 marks'}</strong>
      <button className="hx-primary" disabled={codingEnabled && access.status==='checking'} onClick={session?()=>navigate('infosys-mock/aptitude'):start}>{session?'Resume full mock':'Start full mock'} →</button></article>
    <article className="hx-panel"><small>Single section</small><h2>Coding practice</h2>
      <p>Each attempt selects from the combined Infosys lists. Run public examples and submit against private tests.</p>
      <strong>45 minutes · 3–4 problems · 30–40 marks</strong>
      {canCode?<button className="hx-primary" onClick={()=>navigate(track+'/coding')}>{readAttempt(user?.id,track)?'Resume coding round':'Start coding practice'} →</button>:
       <p role="status">{codingEnabled?(access.message||'Checking coding access…'):'Online coding is currently unavailable.'}</p>}
    </article></div></div>;
}

function GradeAptitude({ session, sessionKey, userId, navigate }) {
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function grade() {
      const { state, forced } = session.submission;
      const section = state.sections[0];
      const entries = section.questions.map(({ id }) => ({ id, answer: section.answers[id] || null }));
      const response = await fetch(codingApi + 'infosys-aptitude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]),
      });
      if (!response.ok) throw Error('Evaluation unavailable');
      const { gradedIds } = await response.json();
      if (!Array.isArray(gradedIds)) throw Error('Incomplete evaluation');
      if (controller.signal.aborted) return;
      const result = { ...state, sections: [{ ...section, gradedIds }] };
      collectMock(userId, 'Infosys', result);
      const continueCoding = session.withCoding && !forced;
      if (continueCoding) beginCoding(result, userId, track);
      else sessionStorage.setItem(reportKey(track, userId), JSON.stringify({
        ...result, codingSkipped: Boolean(session.withCoding),
      }));
      sessionStorage.removeItem(sessionKey);
      navigate(track + (continueCoding ? '/coding' : '/results'));
    }
    grade().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [retry, session, sessionKey, userId, navigate]);
  return <div className="hx-room"><section className="hx-panel" role="status">
    {error ? <>
      <p>Scoring is unavailable. Your answers are saved in this tab.</p>
      <button onClick={() => { setError(false); setRetry(retry + 1); }}>Retry scoring</button>
    </> : <p>Scoring your aptitude answers…</p>}
  </section></div>;
}
