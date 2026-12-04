import {useAuth} from '../contexts/AuthContext';
import CodeMirror from '@uiw/react-codemirror';
import {java} from '@codemirror/lang-java';
import {cpp} from '@codemirror/lang-cpp';
import {python} from '@codemirror/lang-python';
import {EditorView} from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';
import {
  beginCoding,
  checkCodingAccess,
  clearAttemptStorage,
  codingApi,
  codingHeaders,
  codingSummary,
  fetchActiveCodingRound,
  hostedCoding,
  readAttempt,
  resultsKey,
  saveAttemptStorage,
} from '../services/hexawareCoding';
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
async function request(action,token,fields={}) {
  const res=await fetch(api+action,{method:'POST',headers:{'Content-Type':'application/json',...await codingHeaders()},body:JSON.stringify({token,...fields}),signal:AbortSignal.timeout(90000)});
  const payload=await res.json();
  if(!res.ok)throw Error(payload.error||'Coding service unavailable.');
  return payload;
}
export default function HexawareCoding({navigate}) {
  const {user}=useAuth();
  const [attempt,setAttempt]=useState(()=>readAttempt(user?.id));
  const [round,setRound]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[rows,setRows]=useState([]);
  const [now,setNow]=useState(Date.now),[confirm,setConfirm]=useState(false);
  const [available,setAvailable]=useState(hostedCoding?[]:['python']);
  const [access,setAccess]=useState(()=>({status:hostedCoding?(user?'checking':'signin'):'invited',message:''}));
  const [preferred,setPreferred]=useState('python');
  const language=attempt?.language || preferred;
  useEffect(()=>{
    const controller=new AbortController();
    checkCodingAccess(controller.signal).then(async(res)=>{
      if(controller.signal.aborted)return;
      setAccess(res);
      setAvailable(res.languages||[]);
      if(res.status!=='invited'&&res.message)setMessage(res.message);
      if(res.status==='invited'&&!readAttempt(user?.id)){
        const active=await fetchActiveCodingRound(controller.signal);
        if(!controller.signal.aborted&&active){
          const recovered={token:active.token,mcqState:null,drafts:{},index:0};
          saveAttemptStorage(recovered,user?.id);
          setAttempt(recovered);
          setRound(active);
        }
      }
    });
    return ()=>controller.abort();
  },[user?.id]);
  const lock=useRef(false),autoSent=useRef(false);
  function update(next){saveAttemptStorage(next,user?.id);setAttempt(next);}
  function finish(roundState){
    const result={...(attempt.mcqState||{sections:[]}),coding:codingSummary(roundState),combined:roundState.combined};
    sessionStorage.setItem(resultsKey,JSON.stringify(result));
    clearAttemptStorage(user?.id);navigate('hexaware-mock/results');
  }
  async function act(action){
    if(!attempt||lock.current)return;
    lock.current=true;setBusy(true);setMessage('');
    try{
      const problem=round?.problems[attempt.index];
      const fields={};
      if(action==='run'||action==='submit')Object.assign(fields,{id:problem.id,language,source:attempt.drafts[draftKey(problem.id,language)] ?? starters[language]});
      if(action==='open' && hostedCoding) fields.sections=(attempt.mcqState?.sections||[]).map(s=>({id:s.id,entries:s.questions.map(q=>({id:q.id,answer:s.answers[q.id]||null}))}));
      const data=await request(action,attempt.token,fields);
      if(data.finished){finish(data);return;}
      setRound(data);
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
    }catch(e){setMessage(e.message);}
    finally{lock.current=false;setBusy(false);}
  }
  useEffect(()=>{if(attempt)void act('open');},[attempt?.token]);
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),500);return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    if(!round?.pending)return;
    const poll=setInterval(()=>void act('read'),6000);
    return ()=>clearInterval(poll);
  },[round?.pending,attempt?.token,attempt?.index]);
  const left=round?Math.max(0,Math.ceil((round.deadline-now)/1000)):null;
  useEffect(()=>{if(left===0&&!busy&&!round?.pending&&!autoSent.current){autoSent.current=true;void act('finish');}},[left,busy,round?.pending]);
  function chooseLanguage(value) {
    setPreferred(value);
    if(attempt)update({...attempt,language:value});
    setMessage('');setRows([]);
  }
  const selector=<label className="hx-language">Language<select value={language} disabled={busy} onChange={e=>chooseLanguage(e.target.value)}>
    {Object.entries(languages).map(([id,name])=><option key={id} value={id} disabled={!available.includes(id)}>{name}{available.includes(id)?'':' · runner offline'}</option>)}
  </select></label>;
  const waiting=Boolean(round?.pending);
  if(!attempt||!round)return <div className="hx-room code-room">
    <button className="hx-link" onClick={()=>navigate('hexaware-mock')}>← All Hexaware tests</button>
    <header className="hx-hero"><small>Hexaware mock test</small><h1>Coding practice</h1><p>Three problems. One timed session. Your best submission for each problem counts.</p></header>
    <div className="hx-options"><section className="hx-panel"><h2>How scoring works</h2>
    <ol><li>Read the problem and inspect its sample inputs and outputs.</li><li>Run the public examples to check your program.</li><li>Submit to five private cases. Each passing case earns two marks.</li></ol></section>
    <section className="hx-panel"><h2>Start your round</h2><strong>45 minutes · 3 problems · 30 marks</strong>{access.status==='invited'?<>
    {selector}
    <button className="hx-primary" disabled={busy||(!available.length&&!attempt)} onClick={()=>{if(attempt)act('open');else{const created=beginCoding(null,user?.id);update({...created,language});}}}>{busy?'Opening…':attempt?'Retry opening round':'Start coding practice'}</button>
    </>:<div style={{marginTop:12,padding:'12px 14px',borderRadius:10,background:'rgba(245,158,11,0.1)',border:'1px solid rgba(245,158,11,0.35)',fontSize:'0.9rem',lineHeight:1.5}}>
      <strong>🔒 Logged-in & Invited Testers Only:</strong> {access.status==='checking'?'Checking your coding pilot access…':access.message||'Please sign in with an invited account to attend the coding problems.'}
    </div>}
    <p role="status">{message}</p></section></div></div>;
  const problem=round.problems[attempt.index],key=draftKey(problem.id,language),draft=attempt.drafts[key] ?? starters[language];
  return <div className="hx-room code-room">
    <header className="hx-workhead"><div><small>Hexaware mock test</small><h1>Coding round</h1></div><strong className="hx-clock" aria-label="Time remaining">{Math.floor(left/60)}:{String(left%60).padStart(2,'0')} remaining</strong></header>
    <nav className="hx-tabs" aria-label="Coding problems">{round.problems.map((p,i)=><button key={p.id} disabled={busy} aria-pressed={attempt.index===i} onClick={()=>{update({...attempt,index:i});setMessage('');setRows([]);}}>Problem {i+1} · {(round.best[p.id]||0)*2}/10</button>)}</nav>
    <div className="code-layout"><section className="hx-panel hx-problem"><small>Problem {attempt.index+1} of {round.problems.length}</small><h2>{problem.title}</h2><p>{problem.prompt}</p><h3>Public examples</h3>{problem.samples.map(([input,output],i)=><div key={i} className="hx-example"><div><small>Input {i+1}</small><pre>{input}</pre></div><div><small>Expected output</small><pre>{output}</pre></div></div>)}</section>
    <section className="hx-panel hx-editor"><div className="hx-editor-head"><h2>Solution editor</h2>{selector}</div><CodeMirror key={key} value={draft} extensions={editors[language]} height="350px" theme="dark" editable={!busy&&left>0} placeholder="# Read from input() and print your result" onChange={value=>update({...attempt,drafts:{...attempt.drafts,[key]:value}})}/>
    <div className="hx-actions"><button disabled={!draft.trim()||busy||waiting||!left||!available.includes(language)} onClick={()=>act('run')}>Run samples</button><button className="hx-primary" disabled={!draft.trim()||busy||waiting||!left||!available.includes(language)} onClick={()=>act('submit')}>Submit solution</button></div>
    <p role="status">{busy?'Working…':message}</p>{hostedCoding && !busy && message && !waiting && <button onClick={()=>act('read')}>Refresh grading status</button>}{rows.map((r,i)=><details key={i} open={r.status!=='Passed'}><summary>Sample {i+1} · {r.status}</summary><pre>{'Expected: '+r.expected+'\nActual: '+r.actual+(r.error?'\n'+r.error:'')}</pre></details>)}</section></div>
    <footer className="hx-finish">{confirm?<><p>Finish using your best submitted marks? Unsubmitted drafts earn no marks.</p><button disabled={busy} onClick={()=>act('finish')}>Finish and view score</button><button onClick={()=>setConfirm(false)}>Keep coding</button></>:<button disabled={busy||waiting} onClick={()=>setConfirm(true)}>Finish round</button>}</footer>
  </div>;
}
