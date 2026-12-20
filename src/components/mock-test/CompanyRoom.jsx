import { useState } from 'react';
import SubmitModal from './SubmitModal';
import { MOCK_TEST_CONFIG } from '../../config/mockTestConfig';
import '../../pages/HexawareCoding.css';
import './CompanyRoom.css';

export function Brand({company}) {
  return <img className="cm-brand" src={'/company-logos/'+company.toLowerCase()+'.svg'} alt={company}/>;
}

export function PreTestScreen({ company, onStart, navigate, track }) {
  const [fullscreen,setFullscreen] = useState(false);
  const [warning,setWarning] = useState(false);
  const {aptitude,technical} = MOCK_TEST_CONFIG[company];
  async function start() {
    if (fullscreen) {
      try { await document.documentElement.requestFullscreen(); }
      catch { setWarning(true); setFullscreen(false); return; }
    }
    onStart();
  }
  return <div className="hx-room cm-intro">
    <button className="hx-link" onClick={()=>navigate(track+'-mock')}>← Back to assessments</button>
    <header className="hx-hero cm-banner">
      <div><small>COMPANY PRACTICE &nbsp; / &nbsp; FULL MOCK</small>
      <h1>{company} mock test</h1><p>{aptitude.questions + technical.questions} questions · {(aptitude.duration + technical.duration)/60} minutes · No negative marking</p></div>
      <Brand company={company}/>
    </header>
    <div className="hx-options">
      <section className="hx-panel"><small>01 &nbsp; / &nbsp; Test structure</small><h2>Two timed sections</h2>
        {[aptitude,technical].map((s,i)=><div key={i} className="cm-line"><strong>{i?'Technical':'Aptitude'}</strong><span>{s.questions} questions · {s.duration/60} min</span></div>)}
        <p>Each correct answer earns one mark. You can revisit flagged questions until you submit that section.</p>
        {company==='Hexaware' && <p>Invited coding testers continue to a separate 45-minute coding round.</p>}
      </section>
      <section className="hx-panel"><small>02 &nbsp; / &nbsp; Before you start</small><h2>Ready to begin?</h2>
        <p>Stay in this tab. Switching away four times submits the test automatically. The timer keeps running during warnings.</p>
        <label className="cm-check"><input type="checkbox" checked={fullscreen} onChange={e=>setFullscreen(e.target.checked)}/> Start in fullscreen</label>
        {warning && <p role="alert">Fullscreen unavailable. Start again in windowed mode.</p>}
        <button className="hx-primary" onClick={start}>Start Test →</button>
      </section>
    </div>
  </div>;
}

export function SectionView({company,activeSection:s,currentQuestion:q,unansweredCount,navigate,selectAnswer,clearAnswer,toggleMark,submitSection}) {
  const [confirm,setConfirm]=useState(false);
  if(!q)return null;
  const {questions,answers,marked,currentIndex:i,secondsLeft:t}=s;
  const n=questions.length, done=n-unansweredCount;
  const flags=Object.values(marked).filter(Boolean).length;
  const move=j=>{navigate(j);window.scrollTo(0,0);};
  const clock=[Math.floor(t/60),t%60].map(x=>String(x).padStart(2,'0')).join(':');
  return <div className="hx-room cm-work">
    <header className="cm-strip">
      <div><small>{company} &nbsp; / &nbsp; {s.id.toUpperCase()}</small><h3>{done} of {n} answered</h3></div>
      <div role="timer" className={'cm-time'+(t<300?' urgent':'')}>{clock} <small>left</small></div>
      <button onClick={()=>setConfirm(true)}>Submit Section</button>
      <progress value={done} max={n} aria-label="Answered"/>
    </header>
    <div className="cm-body">
      <section className="hx-panel cm-paper">
        <div className="cm-info"><strong>Question {i+1} / {n}</strong><small>{q.topic} · {q.difficulty} · +1 mark</small></div>
        <h2>{q.question}</h2>
        <div className="cm-options">{['A','B','C','D'].map((letter,index)=>
          <button key={letter} className="option-btn" aria-pressed={answers[q.id]===letter} onClick={()=>selectAnswer(q.id, letter)}>
            <b>{letter}</b><span>{Array.isArray(q.options)?q.options[index]:q.options[letter]}</span>
          </button>)}</div>
        <div className="cm-toolbar">
          <button aria-pressed={!!marked[q.id]} onClick={()=>toggleMark(q.id)}>{marked[q.id]?'Unmark':'Mark for Review'}</button>
          <button disabled={!answers[q.id]} onClick={()=>clearAnswer(q.id)}>Clear</button>
          <button disabled={!i} onClick={()=>move(i-1)}>← Prev</button>
          <button className="hx-primary" onClick={()=>i===n-1?setConfirm(true):move(i+1)}>{i===n-1?'Review & submit':'Save & Next →'}</button>
        </div>
      </section>
      <aside className="hx-panel cm-map"><h3>Question palette</h3>
        <small>{unansweredCount} unanswered · {flags} marked</small>
        <div className="cm-grid">{questions.map(({id},j)=>
          <button key={id} aria-label={'Question '+(j+1)+(answers[id]?', answered':'')+(marked[id]?', marked':'')}
            aria-current={i===j?'step':undefined} data-answered={!!answers[id]} data-flag={!!marked[id]} onClick={()=>move(j)}>{j+1}</button>)}</div>
        <small className="cm-legend"><span>Answered</span><span>Marked</span><span>Current</span></small>
      </aside>
    </div>
    {confirm && <SubmitModal unansweredCount={unansweredCount} totalQuestions={n} markedCount={flags}
      onConfirm={()=>{setConfirm(false);submitSection();window.scrollTo(0,0);}} onCancel={()=>setConfirm(false)}/>}
  </div>;
}
