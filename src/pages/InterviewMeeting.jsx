import InterviewReport from '../components/interview/InterviewReport';
import {useState,useEffect,useRef} from 'react';
import MeetingRobot from '../components/interview/MeetingRobot';
import useMeetingAudio from '../components/interview/useMeetingAudio';
import {extractTextFromPDF,extractTextFromDOCX} from '../utils/resumeParser';
import './InterviewMeeting.css';
import {sessionHeaders} from '../services/privateSession';

const api=(import.meta.env.VITE_API_URL||'https://aptianimate-api.onrender.com')+'/api/meetings/';

const roleGroups={
  'Software development':['Full Stack Developer','Frontend Developer','Backend Developer','Mobile Developer','Software Architect','QA Automation Engineer'],
  'AI and data':['AI Developer','Machine Learning Engineer','Data Scientist','Data Engineer','Data Analyst','Business Intelligence Analyst'],
  'Cloud and operations':['Cloud Engineer','DevOps Engineer','Site Reliability Engineer','Platform Engineer','Database Administrator'],
  'Security and IT':['Cybersecurity Analyst','Security Engineer','Network Engineer','IT Support Engineer','Systems Analyst','IT Project Manager']
};
const secretKey=(owner,id)=>'apt-meeting-key-'+owner+':'+id;
function fromReport(owner){
  if(!new URLSearchParams(location.search).has('report'))return '';
  try{
    const report=JSON.parse(localStorage.getItem('resume_prep_data:'+owner)||'{}');
    return [...(report.detectedSkills||[]),...(report.detectedProjects||[]).map(p=>typeof p==='string'?p:[p.name,p.description].filter(Boolean).join(' — '))].join('\n');
  }catch{return '';}
}
function draftKey(s){return 'apt-meeting-draft-'+s.id+'-'+s.turns.length;}
export default function InterviewMeeting({owner}){
  const [meetingId]=useState(()=>new URLSearchParams(location.search).get('meeting'));
  const [session,setSession]=useState(null),[resume,setResume]=useState(()=>fromReport(owner)),[role,setRole]=useState(''),[jd,setJD]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[joined,setJoined]=useState(false);
  const [mode,setMode]=useState(()=>meetingId?(sessionStorage.getItem('apt-meeting-typed-'+meetingId)==='true'?'type':'voice'):'');
  function changeMode(value){audio.stop();setLastActivity(null);setMode(value);setPhrase('');if(currentId)sessionStorage.setItem('apt-meeting-typed-'+currentId,String(value==='type'));}
  const [phrase,setPhrase]=useState(''),[answer,setAnswer]=useState(''),[now,setNow]=useState(Date.now),[copied,setCopied]=useState(false);
  const lock=useRef(false),token=useRef(meetingId?localStorage.getItem(secretKey(owner,meetingId)):null);
  const audio=useMeetingAudio(), latestAnswer=useRef(''), expirySent=useRef(false), reportRequested=useRef('');
  const currentId=session?.id;
  const [roleChoice,setRoleChoice]=useState('');
  const [turnPhase,setTurnPhase]=useState('reading');
  const [lastActivity,setLastActivity]=useState(null);
  function touch(){const t=Date.now();setLastActivity(t);setNow(t);}
  function startMic(s){
    const prefix=latestAnswer.current.trim();
    setLastActivity(null);
    audio.listen(t=>{touch();edit([prefix,t].filter(Boolean).join(' '),s);},{
      onReady:touch,onActivity:touch,onFailure:()=>{setLastActivity(null);}
    });
  }
  function openAnswer(s){
    setTurnPhase('answer');
    if(mode==='voice')startMic(s);
  }
  function readQuestion(s){
    setLastActivity(null);
    setTurnPhase('reading');
    audio.speak(s.question,()=>openAnswer(s),()=>setTurnPhase('caption'));
  }
  const answerOpen=turnPhase==='answer'&&!busy;
  const silence=lastActivity===null?0:Math.floor((now-lastActivity)/1000);
  const countdown=silence>=10 ? Math.max(0,18-silence) : null;

  function edit(value,s=session){
    value=value.slice(0,4000);
    latestAnswer.current=value;setAnswer(value);
    if(s?.status==='active')sessionStorage.setItem(draftKey(s),value);
  }
  async function act(action,fields={}){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');
    try{
      if(!token.current)throw Error('Open this private meeting in the browser where you created it.');
      const res=await fetch(api+action,{method:'POST',headers:await sessionHeaders(owner),body:JSON.stringify({secret:token.current,...fields}),signal:AbortSignal.timeout(45000)});
      const data=await res.json();
      if(!res.ok){if(data.state)setSession(data.state);throw Error(data.error||'Meeting request failed.');}
      if(action==='delete'){
        localStorage.removeItem(secretKey(owner,currentId));
        sessionStorage.removeItem('apt-meeting-typed-'+currentId);
        for(const key of Object.keys(sessionStorage))if(key.startsWith('apt-meeting-draft-'+currentId+'-'))sessionStorage.removeItem(key);
        location.replace('/resume-interview');return;
      }
      if(action==='create'){
        localStorage.setItem(secretKey(owner,data.id),token.current);
        history.replaceState(null,'','/resume-interview?meeting='+data.id);
      }
      if(session?.status==='active'&&data.turns.length!==session.turns.length)sessionStorage.removeItem(draftKey(session));
      setSession(data);
      if(data.status==='active'){
        const draft=sessionStorage.getItem(draftKey(data))||'';
        latestAnswer.current=draft;setAnswer(draft);
        readQuestion(data);
      }
    }catch(e){setError(e.message||'Connection interrupted. Retry this step.');}
    finally{lock.current=false;setBusy(false);}
  }
  useEffect(()=>{if(meetingId)void act('read');},[]); // resume from the server on page load
  useEffect(()=>{
    if(session?.status!=='active')return;
    const tick=setInterval(()=>setNow(Date.now()),500);return ()=>clearInterval(tick);
  },[session?.status]);
  const remaining=session?.deadline?Math.max(0,Math.ceil((session.deadline-now)/1000)):480;
  function submit(action,skip=false){
    lastActivity.current=null;audio.stop();return act(action,{index:session.turns.length,answer:skip?'':latestAnswer.current,skip});
  }
  useEffect(()=>{
    if(session?.status==='active'&&remaining===0&&!busy&&!expirySent.current){expirySent.current=true;void submit('finish');}
  },[remaining,busy,session?.status]);
  useEffect(()=>{
    if(session?.status==='finished'&&!session.report&&!busy&&reportRequested.current!==currentId){
      reportRequested.current=currentId;void act('report');
    }
  },[session?.status,currentId,busy]);
  useEffect(()=>{
    if(session?.status==='active'&&remaining>0&&answerOpen&&countdown===0&&lastActivity.current!==null){
      void submit('answer',!latestAnswer.current.trim());
    }
  },[countdown,answerOpen,remaining,session?.status]);
  async function parse(file){
    if(!file)return;
    setError('');setBusy(true);
    try{
      if(file.size>10*1024*1024)throw Error('Choose a resume under 10 MB.');
      const ext=file.name.split('.').pop().toLowerCase();
      if(!['pdf','docx'].includes(ext))throw Error('Choose a PDF or DOCX file.');
      const text=await (ext==='pdf'?extractTextFromPDF:extractTextFromDOCX)(file);
      if(!text.trim())throw Error('No readable text found. Paste the resume details below.');
      setResume(text.slice(0,12000));
      if(text.length>12000)setError('The first 12,000 characters are shown. Edit the relevant details before creating the meeting.');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function create(){
    token.current??=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
    void act('create',{profile:{resume,role,jd}});
  }
  const voiceState=busy?'Thinking':audio.state;
  return <main className="interview-meeting">
    <h1>{session?.status==='finished'?'Interview report':'Resume Interview'}</h1>
    {error&&<p role="alert">{error}</p>}
    {!session&&!meetingId&&<section>
      <h2>Prepare your interview</h2><p>Your resume and answers are processed by AI. Meeting access expires after 24 hours. Delete the meeting earlier to remove its saved report.</p>
      <label>Upload resume (PDF or DOCX)<input type="file" accept=".pdf,.docx" disabled={busy} onChange={e=>parse(e.target.files[0])}/></label>
      <label>Confirm your experience, projects and skills<textarea value={resume} maxLength={12000} rows={7} placeholder="Upload above or paste your resume here. Correct any missing details." onChange={e=>setResume(e.target.value)}/></label>
      <label>Target role<select value={roleChoice} onChange={e=>{const v=e.target.value;setRoleChoice(v);setRole(v==='custom'?'':v);}}>
        <option value="">Choose an IT role</option>
        {Object.entries(roleGroups).map(([group,roles])=><optgroup key={group} label={group}>{roles.map(r=><option key={r}>{r}</option>)}</optgroup>)}
        <option value="custom">Other — enter your role</option>
      </select></label>
      {roleChoice==='custom'&&<label>Your role<input autoFocus value={role} maxLength={150} placeholder="e.g. Embedded Systems Developer" onChange={e=>setRole(e.target.value)}/></label>}
      <label>Job description<textarea value={jd} rows={3} maxLength={4000} placeholder="Enter a role above or paste the job description here." onChange={e=>setJD(e.target.value)}/></label>
      <p>Your confirmed profile and answers go to AptiAnimate and Gemini for interview practice. This browser holds your access key. Meetings expire after 24 hours.</p>
      <button disabled={busy||resume.trim().length<30||(!role.trim()&&!jd.trim())} onClick={create}>{busy?'Preparing…':'Create interview'}</button>
    </section>}
    {!session&&meetingId&&<section><p>{busy?'Opening your private meeting…':'Meeting access is required.'}</p><button disabled={busy} onClick={()=>act('read')}>Retry opening</button> <a href="/resume-interview">Create another meeting</a></section>}
    {session&&session.status!=='finished'&&<section className={session.status==='active'?'studio-room':''}>
      <aside className="studio-host"><MeetingRobot state={voiceState}/>
      <h2>{session.profile.role||'Job description interview'}</h2></aside>
      {session.status==='lobby'&&!joined&&<><p>Your private interview is ready. You have {session.questionCount===8?'12 minutes for 8 questions':'8 minutes for 6 questions'}.</p>
        <button onClick={()=>{setJoined(true);setMode('');}}>Join meeting</button>
        <button onClick={async()=>{try{await navigator.clipboard.writeText(location.href);setCopied(true);}catch{setError('Copy the meeting URL from the address bar.');}}}>{copied?'Link copied':'Copy meeting link'}</button>
        <p>Reopen this link in the same browser to resume.</p></>}
      {session.status==='lobby'&&joined&&<><fieldset className="response-choice"><legend>How would you like to answer?</legend>
        {['voice','type'].map(value=><label key={value}><input type="radio" name="answerMode" value={value} checked={mode===value} onChange={()=>changeMode(value)}/><span><strong>{value==='voice'?'Speak my answers':'Type my answers'}</strong><small>{value==='voice'?'The microphone opens after each question.':'Write and review each response at your pace.'}</small></span></label>)}</fieldset>
        <label>Interviewer voice<select value={audio.voiceURI} onChange={e=>audio.selectVoice(e.target.value)}><option value="">Recommended English voice</option>{audio.voices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}</select></label>
        <button onClick={()=>audio.speak('Welcome to your interview. Can you hear me clearly?')}>Test speaker</button>
        {mode==='voice'&&<><p>Say “I am ready” to check the microphone. Your browser may use an online transcription service.</p><button onClick={()=>{setPhrase('');audio.listen(setPhrase);}}>Test microphone</button><p aria-live="polite">{phrase||'Waiting for a test phrase'}</p></>}
        <button className="turn-primary" disabled={busy||!mode||(mode==='voice'&&!phrase.trim())} onClick={()=>{audio.stop();act('begin');}}>Begin interview</button></>}
      {session.status==='active'&&<div className="meeting-turn">
        <header><span>Question {session.turns.length+1} of {session.questionCount||6}</span><strong>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')} remaining</strong></header>
        <progress aria-label="Interview progress" max={session.questionCount||6} value={session.turns.length+1}/>
        {session.scripted&&<small>Guided practice question · live generation was unavailable</small>}
        <small>{session.topic||(session.turns.length===0?'Introduction':'Interview question')}</small><h3>{session.question}</h3>
        <p className="turn-status" role="status">{busy?'Saving your response…':turnPhase==='reading'?'Listen to your interviewer…':turnPhase==='caption'?'Read the question to continue.':countdown!==null?'Silence detected · advancing in '+countdown+'s':audio.state==='Listening'?'Your turn · microphone is listening':'Your turn'}</p>
        <div className="turn-tools">
          <button disabled={busy} onClick={()=>readQuestion(session)}>Replay question</button>
          {turnPhase==='caption'&&<button disabled={busy} onClick={()=>openAnswer(session)}>I’ve read the question</button>}
          <button disabled={!answerOpen} onClick={()=>{if(audio.state==='Listening'){audio.stop();lastActivity.current=null;}else {changeMode('voice');startMic(session);}}}>{audio.state==='Listening'?'Stop microphone':'Speak answer'}</button>
          {mode==='voice'&&answerOpen&&<button onClick={()=>changeMode('type')}>Switch to typing</button>}
          {countdown!==null&&answerOpen&&<button onClick={()=>startMic(session)}>Keep answering</button>}
        </div>
        <label>Your answer<textarea rows={4} maxLength={4000} disabled={!answerOpen} value={answer} placeholder={answerOpen?'Speak or type your response…':'Your answer opens after the question.'} onChange={e=>{if(mode==='voice')changeMode('type');edit(e.target.value);}}/></label>
        <div className="turn-tools"><button className="turn-primary" disabled={!answerOpen||!answer.trim()||!remaining} onClick={()=>submit('answer')}>Done answering</button>
        <button disabled={!answerOpen||!remaining} onClick={()=>submit('answer',true)}>Skip question</button>
        <button disabled={busy} onClick={()=>submit('finish')}>Finish interview</button></div></div>}
      {audio.state==='Listening'&&<label>Microphone level <meter min="0" max="100" value={audio.level}/></label>}
      {audio.message&&<p role="status">{audio.message}</p>}
    </section>}
    {session?.status==='finished'&&<InterviewReport session={session} busy={busy} retry={()=>act('report')}/>}
    {session&&<button disabled={busy} onClick={()=>{if(window.confirm('Delete this interview and its transcript?')){audio.stop();act('delete');}}}>Delete meeting</button>}
  </main>;
}
