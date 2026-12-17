import {useAuth} from '../contexts/AuthContext';
import CodeMirror from '@uiw/react-codemirror';
import {java} from '@codemirror/lang-java';
import {cpp} from '@codemirror/lang-cpp';
import {python} from '@codemirror/lang-python';
import {EditorView} from '@codemirror/view';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  enterExam,
  beginCoding,
  checkCodingAccess,
  clearAttemptStorage,
  codingApi,
  codingHeaders,
  codingSummary,
  fetchActiveCodingRound,
  hostedCoding,
  readAttempt,
  reportKey,
  saveAttemptStorage,
} from '../services/hexawareCoding';
import ExamGuard from './ExamGuard';
import './HexawareCoding.css';

const api=codingApi;
const languages = {python:'Python 3', java:hostedCoding?'Java 25':'Java 21', cpp:'C++17'};
const starters = {
  python: '',
  java: 'import java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        Scanner input = new Scanner(System.in);\n        // Read input and print your result.\n    }\n}',
  cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Read input and print your result.\n    return 0;\n}'
};
const editors = Object.fromEntries(Object.entries({python,java,cpp}).map(([id,mode]) => [id,[
  mode(), EditorView.contentAttributes.of({id:'solution','aria-label':languages[id]+' solution'})
]]));
const draftKey = (problem, language) => language === 'python' ? problem : problem + '-' + language;
async function request(action,token,fields,ownerId,signal) {
  const res=await fetch(api+action,{method:'POST',headers:{'Content-Type':'application/json',...await codingHeaders(ownerId)},body:JSON.stringify({token,...fields}),signal:AbortSignal.any([signal, AbortSignal.timeout(90000)])});
  const payload = await res.json().catch(() => null);
  if (!payload) throw Error('The coding API did not respond correctly. Please retry.');
  if(!res.ok)throw Error(payload.error||'Coding service unavailable.');
  return payload;
}
export default function HexawareCoding({navigate,track='hexaware'}) {
  const tcs=track==='tcs-nqt';
  const infosys=!tcs && track!=='hexaware';
  const mixed=track==='infosys-mock'||tcs;
  const name=tcs?'TCS NQT mock test':track==='infosys-mock'?'Infosys mock test':infosys?(track==='infosys-advanced'?'Infosys advanced coding':'Infosys coding foundations'):'Hexaware mock test';
  const base=(infosys||tcs)?track:'hexaware-mock';
  const {user}=useAuth();
  const [attempt,setAttempt]=useState(()=>readAttempt(user?.id,track));
  const [round,setRound]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[rows,setRows]=useState([]);
  const [now,setNow]=useState(Date.now),[confirm,setConfirm]=useState(false);
  const [available,setAvailable]=useState(hostedCoding?[]:['python']);
  const [access,setAccess]=useState(()=>({status:hostedCoding?(user?'checking':'signin'):'invited',message:''}));
  const [preferred,setPreferred]=useState('python');
  const [exam,setExam]=useState(false);
  const [blocked,setBlocked]=useState(false);
  const [cancelled,setCancelled]=useState(false);
  const [online,setOnline]=useState(navigator.onLine);
  const home=tcs?'tcs-ninja-mock':infosys?'infosys-mock':'hexaware-mock';
  const logo=tcs?'tcs':infosys?'infosys':'hexaware';
  useEffect(()=>{
    const sync=()=>setOnline(navigator.onLine);
    window.addEventListener('online',sync);
    window.addEventListener('offline',sync);
    return ()=>{
      window.removeEventListener('online',sync);
      window.removeEventListener('offline',sync);
    };
  },[]);
  useEffect(()=>{
    if(!round?.exam||cancelled)return;
    window.dispatchEvent(new CustomEvent('exam-mode',{detail:true}));
    return ()=>{
      window.dispatchEvent(new CustomEvent('exam-mode',{detail:false}));
      if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    };
  },[round?.exam,cancelled]);
  const returnHome=useEffectEvent(()=>navigate(home));
  useEffect(()=>{
    if(!cancelled)return;
    const timer=setTimeout(()=>returnHome(),6000);
    return ()=>clearTimeout(timer);
  },[cancelled]);
  function cancelExam(){
    heartbeat.current?.abort();
    pendingRequest.current?.abort();
    clearAttemptStorage(user?.id,track);
    if(attempt.nextAssessment)beginCoding(attempt.nextAssessment,user?.id,track);
    setCancelled(true);
  }
  async function start(){
    setMessage('');
    const strict=attempt?.exam??exam;
    try{
      if(strict)await enterExam();
      if(attempt?.exam!==undefined){void act('open');return;}
      const created=attempt||beginCoding(null,user?.id,track);
      update({...created,exam:strict,language});
    }catch(e){setMessage(e.message||'Allow fullscreen before starting the exam.');}
  }
  const language=attempt?.language || preferred;
  useEffect(()=>{
    const controller=new AbortController();
    checkCodingAccess(controller.signal).then(async(res)=>{
      if(controller.signal.aborted)return;
      setAccess(res);
      setAvailable(res.languages||[]);
      if(res.status!=='invited'&&res.message)setMessage(res.message);
      if(res.status==='invited'&&!readAttempt(user?.id,track)){
        const active=await fetchActiveCodingRound(controller.signal,track);
        if(!controller.signal.aborted && active && !readAttempt(user?.id,track)){
          const recovered={token:active.token,exam:active.exam,mcqState:null,drafts:{},index:0};
          saveAttemptStorage(recovered,user?.id,track);
          setAttempt(recovered);
          setRound(active);
        }
      }
    });
    return ()=>controller.abort();
  },[user?.id,track]);
  const lock = useRef(false), autoSent = useRef(false);
  const pendingRequest = useRef(null), heartbeat=useRef(null);
  useEffect(() => () => {
    pendingRequest.current?.abort();
    heartbeat.current?.abort();
    lock.current = false;
  }, []);
  function update(next){saveAttemptStorage(next,user?.id,track);setAttempt(next);}
  function finish(roundState){
    const result={...(attempt.mcqState||{sections:[]}),coding:codingSummary(roundState),combined:roundState.combined};
    sessionStorage.setItem(reportKey(track, user?.id),JSON.stringify(result));
    clearAttemptStorage(user?.id,track);
    if (attempt.nextAssessment) {
      setAttempt(beginCoding(attempt.nextAssessment, user?.id, track));
      setRound(null);
      setRows([]);
      setConfirm(false);
      autoSent.current = false;
      return;
    }
    navigate(base+'/results');
  }
  async function act(action){
    if(!attempt||lock.current||cancelled||(blocked&&['run','submit','finish'].includes(action)))return;
    const controller = new AbortController();

    heartbeat.current?.abort();
    const background=action==='heartbeat';
    if(background){heartbeat.current=controller;action='read';}
    if(!background){pendingRequest.current=controller;lock.current=true;setBusy(true);setMessage('');}
    try{
      const problem=round?.problems[attempt.index];
      const fields={exam:attempt.exam===true};
      if(action==='run'||action==='submit')Object.assign(fields,{id:problem.id,language,source:attempt.drafts[draftKey(problem.id,language)] ?? starters[language]});
      if(action==='open' && hostedCoding) fields.sections=(attempt.mcqState?.sections||[]).map(s=>({id:s.id,entries:s.questions.map(q=>({id:q.id,answer:s.answers[q.id]||null}))}));
      const data = await request(action, attempt.token, {...fields,track}, user?.id, controller.signal);
      if (controller.signal.aborted) return;
      if(background && !data.finished){
        setRound(prev=>prev && ({...prev,warnings:Math.max(prev.warnings,data.warnings)}));
        return;
      }
      if (data.token && data.token !== attempt.token) {
        // A concurrent tab already started this track. Adopt the server's assignment.
        const saved = readAttempt(user?.id, track);
        const resumed = saved?.token === data.token ? saved : {
          token: data.token, exam:data.exam, mcqState: null, drafts: {}, index: 0, language,
        };
        update({ ...resumed, nextAssessment: attempt.mcqState || attempt.nextAssessment || resumed.nextAssessment });
        setMessage('Resuming the active round for this account.');
        return;
      }
      if(data.cancelled){cancelExam();return;}
      if(action==='open' && data.exam!==attempt.exam){
        if(!data.exam && document.fullscreenElement)document.exitFullscreen().catch(()=>{});
        update({...attempt,exam:data.exam});
      }
      if(data.finished){finish(data);return;}
      setRound(prev=>({...data,warnings:Math.max(prev?.warnings||0,data.warnings||0)}));
      if(hostedCoding) {
        if(data.pending){setMessage(data.pending+' · Your submission is saved.');setRows([]);}
        else if(data.latest && data.latest.problem===data.problems[attempt.index]?.id){
          const last=data.latest;
          setRows(last.rows||[]);
          setMessage(last.error || (last.action==='submit'?last.passed+' / 5 private cases passed. Best score saved.':last.passed+' / 2 public cases passed.'));
        }
        return;
      }
      if(action==='run'){setRows(data.rows);setMessage(data.passed+' / '+data.rows.length+' public cases passed.');}
      if(action==='submit'){setRows([]);setMessage(data.passed+' / '+problem.privateCount+' private cases passed. Best score saved.');}
    } catch (error) {
      if (!controller.signal.aborted) {setMessage(error.message);if(action==='open'&&!round&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
    } finally {
      if (pendingRequest.current === controller) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  const perform=useEffectEvent(act);
  const ready=!!attempt && (attempt.exam!==undefined||!attempt.mcqState) && access.status==='invited';
  useEffect(()=>{if(ready)void perform('open');},[attempt?.token,ready]);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),500);return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    if(cancelled||!online||(!round?.pending&&!round?.exam))return;
    const poll=setInterval(()=>void perform(round.pending?'read':'heartbeat'),round.pending?6000:20000);
    return ()=>clearInterval(poll);
  },[round?.pending,round?.exam,attempt?.token,attempt?.index,cancelled,online]);
  const left=round?Math.max(0,Math.ceil((round.deadline-now)/1000)):null;
  useEffect(()=>{if(left===0&&!cancelled&&!blocked&&online&&!busy&&!round?.pending&&!autoSent.current){autoSent.current=true;void perform('finish');}},[left,busy,round?.pending,blocked,cancelled,online]);
  function chooseLanguage(value) {
    setPreferred(value);
    if(attempt)update({...attempt,language:value});
    setMessage('');setRows([]);
  }
  const selector=<label className="hx-language">Language<select value={language} disabled={busy} onChange={e=>chooseLanguage(e.target.value)}>
    {Object.entries(languages).map(([id,name])=><option key={id} value={id} disabled={!available.includes(id)}>{name}{available.includes(id)?'':' · runner offline'}</option>)}
  </select></label>;
  const waiting=Boolean(round?.pending);
  if(cancelled)return <div className="hx-room"><header className="hx-hero"><small>{name}</small><h1>Exam cancelled</h1>
    <p>Four violations ended this attempt. Confirmed marks are retained. Pending work was excluded. Returning to assessments in six seconds.</p></header>
    <button className="hx-primary" onClick={()=>navigate(home)}>Back to assessments</button></div>;
  if(!attempt||!round)return <div className="hx-room code-room">
    <button className="hx-link" onClick={()=>navigate(home)}>← {tcs?'TCS mock tests':infosys?'Infosys practice sets':'All Hexaware tests'}</button>
    <header className="hx-hero"><small>{name}</small><h1>Coding round</h1><p>{mixed?'Three or four randomly selected problems.':'Three problems.'} One timed session. Your best submission for each problem counts.</p></header>
    <div className="hx-options"><section className="hx-panel"><h2>How scoring works</h2>
    <ol><li>Read the problem and inspect its sample inputs and outputs.</li><li>Run the public examples to check your program.</li><li>Submit to five private cases. Each passing case earns two marks.</li></ol></section>
    <section className="hx-panel"><h2>Start your round</h2><strong>45 minutes · {mixed?'3–4 problems · 30–40 marks':'3 problems · 30 marks'}</strong>{access.status==='invited'?<>
    <div className="exam-choice" role="group" aria-label="Round mode">
      {['Practice','Exam'].map((label,i)=><button key={label} disabled={attempt?.exam!==undefined||busy} aria-pressed={(attempt?.exam??exam)===Boolean(i)} onClick={()=>setExam(Boolean(i))}>{label}</button>)}
    </div>
    {(attempt?.exam??exam)?<p>Stay in fullscreen on this tab. Copy, cut, paste, drops and developer tool shortcuts are restricted. Three warnings are allowed. A fourth violation cancels the exam. Only the event type, ID and time are recorded for warnings.</p>:<p>Practice allows switching tabs and using the clipboard.</p>}
    {selector}
    <button className="hx-primary" disabled={busy||!online||(!available.length&&!attempt)} onClick={start}>{busy?'Opening…':!online?'Offline':attempt?.exam!==undefined?'Resume round':exam?'Enter fullscreen and start exam':'Start coding practice'}</button>
    </>:<div style={{marginTop:12,padding:'12px 14px',borderRadius:10,background:'rgba(245,158,11,0.1)',border:'1px solid rgba(245,158,11,0.35)',fontSize:'0.9rem',lineHeight:1.5}}>
      <strong>🔒 Logged-in & Invited Testers Only:</strong> {access.status==='checking'?'Checking your coding pilot access…':access.message||'Please sign in with an invited account to attend the coding problems.'}
    </div>}
    <p role="status">{message}</p></section></div></div>;
  const problem=round.problems[attempt.index],key=draftKey(problem.id,language),draft=attempt.drafts[key] ?? starters[language];
  return <div className="hx-room code-room">
    {round.exam && (left>0||blocked) && <ExamGuard key={attempt.token} token={attempt.token} warnings={round.warnings} expired={left===0}
      onBlock={setBlocked} onCancel={cancelExam} report={async(event,signal)=>{
        const status=await request('incident',attempt.token,{track,...event},user?.id,signal);
        if(!signal.aborted)setRound(prev=>({...prev,warnings:Math.max(prev.warnings,status.warnings)}));
        return status;
      }}/>}
    <header className="coding-island">
      <img src={'/company-logos/'+logo+'.svg'} alt={name}/>
      <b>{round.exam?'Exam':'Practice'} · {attempt.index+1}/{round.problems.length}</b>
      <strong className={left<300?'urgent':''} aria-label="Time remaining">{Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</strong>
      {round.exam&&<span>{round.warnings}/3 warnings</span>}
      <span role="status">{!online?'Offline':waiting?round.pending:busy?'Working…':round.latest?.action==='submit'&&!round.latest.error?'Graded':'Ready'}</span>
    </header>
    {attempt.nextAssessment && <p role="status">Your aptitude answers are saved. Finish this earlier round to start the coding section of your full mock.</p>}
    <nav className="hx-tabs" aria-label="Coding problems">{round.problems.map((p,i)=><button key={p.id} disabled={busy} aria-pressed={attempt.index===i} onClick={()=>{update({...attempt,index:i});setMessage('');setRows([]);}}>Problem {i+1} · {(round.best[p.id]||0)*2}/10</button>)}</nav>
    <div className="code-layout"><section className="hx-panel hx-problem"><small>Problem {attempt.index+1} of {round.problems.length}</small><h2>{problem.title}</h2><p>{problem.prompt}</p><h3>Public examples</h3>{problem.samples.map(([input,output],i)=><div key={i} className="hx-example"><div><small>Input {i+1}</small><pre>{input}</pre></div><div><small>Expected output</small><pre>{output}</pre></div></div>)}</section>
    <section className="hx-panel hx-editor"><div className="hx-editor-head"><h2>Solution editor</h2>{selector}</div><CodeMirror key={key} value={draft} extensions={editors[language]} height="350px" theme="dark" editable={!busy&&left>0} placeholder="# Read from input() and print your result" onChange={value=>update({...attempt,drafts:{...attempt.drafts,[key]:value}})}/>
    <div className="hx-actions"><button disabled={!draft.trim()||busy||waiting||!online||blocked||!left||!available.includes(language)} onClick={()=>act('run')}>Run samples</button><button className="hx-primary" disabled={!draft.trim()||busy||waiting||!online||blocked||!left||!available.includes(language)} onClick={()=>act('submit')}>Submit solution</button></div>
    <p role="status">{busy?'Working…':message}</p>{hostedCoding && !busy && message && !waiting && <button onClick={()=>act('read')}>Refresh grading status</button>}{rows.map((r,i)=><details key={i} open={r.status!=='Passed'}><summary>Sample {i+1} · {r.status}</summary><pre>{'Expected: '+r.expected+'\nActual: '+r.actual+(r.error?'\n'+r.error:'')}</pre></details>)}</section></div>
    <footer className="hx-finish">{confirm?<><p>Finish using your best submitted marks? Unsubmitted drafts earn no marks.</p><button disabled={busy} onClick={()=>act('finish')}>{attempt.nextAssessment ? 'Finish and start full mock coding' : 'Finish and view score'}</button><button onClick={()=>setConfirm(false)}>Keep coding</button></>:<button disabled={busy||waiting} onClick={()=>setConfirm(true)}>Finish round</button>}</footer>
  </div>;
}
