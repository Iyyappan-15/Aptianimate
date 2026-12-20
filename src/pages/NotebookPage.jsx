import { useEffect, useState } from 'react';
import { checkRetry, notebookKey, readNotebook, schedule, updateCard } from '../services/mistakes';
import { chartBank } from '../data/diPractice';
import PracticeChart from '../components/PracticeChart';
import DataInterpretationVisualizer from '../components/DataInterpretationVisualizer';
import './HexawareCoding.css';
import '../components/mock-test/CompanyRoom.css';
import './NotebookPage.css';

const date = t => new Date(t).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
const label = i => String.fromCharCode(65+i);
const status = (item,now) => item.stage===4?'Mastered':item.due<=now?'Due now':'Next · '+date(item.due);

function Review({item, owner, finish, close}) {
  const [choice,setChoice]=useState(null);
  const [feedback,setFeedback]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function submit(){
    if (choice===null || busy || feedback) return;
    setBusy(true);
    setError('');
    try {
      const correct=await checkRetry(item,choice,owner);
      const next=schedule(item,correct,choice);
      if (!updateCard(owner,item,next)) {
        setError('This card changed or could not be saved. Return to the notebook and reopen it.');
        return;
      }
      setFeedback({correct,next});
    } catch { setError('Could not check this answer. Your schedule is unchanged. Please try again.'); }
    finally {setBusy(false);}
  }
  const di=item.chartData || item.tableData;
  const query = item.question+'\n\nOptions:\n'+item.options.map((o,i)=>label(i)+') '+o.text).join('\n');
  const explain = item.chartData && chartBank(item.id) ? '/ask?di='+encodeURIComponent(item.id) : '/ask?q='+encodeURIComponent(query);
  return <>
    <button className="hx-link" disabled={busy} onClick={close}>← Notebook</button>
    <section className="hx-panel cm-paper">
      <div className="cm-info"><strong>{item.topic}</strong><small>{item.source} · {item.misses} missed</small></div>
      {di ? (item.chartData && chartBank(item.id) ? <PracticeChart question={item}/> : <DataInterpretationVisualizer question={item}/>) : item.image && <img src={item.image} alt="Question figure"/>}
      <h2>{item.question}</h2>
      <div className="cm-options">{item.options.map((o,i)=>
        <button key={i} className="option-btn" disabled={busy || !!feedback} aria-pressed={choice===i} onClick={()=>setChoice(i)}>
          <b>{label(i)}</b>{o.image ? <img src={o.image} alt={o.text}/> : o.text}
        </button>)}</div>
      {error && <p role="alert">{error}</p>}
      {feedback ? <div className="nb-feedback" role="status">
        <h3>{feedback.correct?'Correct. Well done!':'Keep practising. Try this one again tomorrow.'}</h3>
        <p>Previous miss · {label(item.choice)} &nbsp; / &nbsp; Your retry · {label(choice)}
          {Number.isInteger(item.solution) && ' · Correct option '+label(item.solution)}</p>
        {item.explanation && <p>{item.explanation}</p>}
        <strong>{status(feedback.next,Date.now())}</strong>
      </div> : <p>Correct answers advance your schedule when due. Early practice keeps your next date.</p>}
      <div className="hx-actions">
        {!feedback ? <button className="hx-primary" disabled={choice===null||busy} onClick={submit}>{busy?'Checking…':'Check answer'}</button> :
          <button className="hx-primary" onClick={finish}>Continue →</button>}
        {(!di || (item.chartData && chartBank(item.id))) && !item.image && !item.options.some(o=>o.image) &&
          <a className="nb-explain" href={explain} target="_blank" rel="noopener noreferrer">Visual explanation ↗</a>}
      </div>
    </section>
  </>;
}

export default function NotebookPage({owner,navigate}) {
  const [items,setItems]=useState(()=>readNotebook(owner));
  const [filter,setFilter]=useState('All');
  const [topic,setTopic]=useState('');
  const [queue,setQueue]=useState([]);
  const [now,setNow]=useState(()=>Date.now());
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    function refresh(e){if(e.key===notebookKey(owner)||!e.key)setItems(readNotebook(owner));}
    window.addEventListener('storage',refresh);
    const interval=setInterval(()=>setNow(Date.now()),30000);
    return ()=>{window.removeEventListener('storage',refresh);clearInterval(interval);};
  },[owner]);
  function close(){
    setQueue([]); setItems(readNotebook(owner)); setNow(Date.now());
  }
  function finish(){
    if(queue.length>1)setQueue(queue.slice(1));
    else {close();setNotice('Review complete. Your schedule is up to date.');}
  }
  function start(cards){setNotice('');setQueue(cards);window.scrollTo(0,0);}
  const active=items.filter(i=>i.stage<4);
  const due=active.filter(i=>i.due<=now).sort((a,b)=>a.due-b.due);
  const topics=[...new Set(items.map(i=>i.topic))];
  const weak=topics.map(name=>({name,count:active.filter(i=>i.topic===name).length})).filter(t=>t.count).sort((a,b)=>b.count-a.count).slice(0,3);
  const groups={All:items,'Due now':due,Learning:active,Mastered:items.filter(i=>i.stage===4)};
  const visible=groups[filter].filter(i=>!topic||i.topic===topic);
  if(queue.length) return <div className="hx-room nb-room nb-session"><Review key={queue[0].key} item={queue[0]} owner={owner} close={close} finish={finish}/></div>;
  return <div className="hx-room nb-room">
    <header className="hx-hero">
      <small>PERSONAL REVISION &nbsp; / &nbsp; {owner?'THIS ACCOUNT':'GUEST'}</small>
      <h1>Smart Mistake Notebook</h1>
      <p>Start with missed questions. Review after 1, 3, 7 and 14 days to master them.</p>
      <div className="nb-stats">{Object.entries({'Saved':items.length,'Due now':due.length,Mastered:groups.Mastered.length}).map(([name,n])=>
        <div key={name}><strong>{n}</strong><small>{name}</small></div>)}
        {!!active.length && <button onClick={()=>start((due.length?due:active).slice(0,5))}>{due.length?'Review due':'Practise early'} · {Math.min(5,due.length||active.length)} →</button>}
      </div>
    </header>
    <p>Saved in this browser only. {owner?'Your account has a separate notebook.':'Guests using this browser share the same notebook.'}</p>
    {notice && <p role="status">{notice}</p>}
    {!items.length ? <section className="hx-panel nb-empty"><h2>No mistakes saved yet</h2><p>Wrong answers from topic practice, daily challenges and graded mock questions appear here automatically. Skips are excluded.</p>
      <button className="hx-primary" onClick={()=>navigate('')}>Find practice questions →</button></section> :
    <>
      {!!weak.length && <div className="nb-weak"><strong>Focus topics</strong>{weak.map(t=><button key={t.name} onClick={()=>{setTopic(t.name);setFilter('Learning');}}>{t.name} · {t.count}</button>)}</div>}
      <div className="hx-tabs">{Object.keys(groups).map(name=><button key={name} aria-pressed={filter===name} onClick={()=>setFilter(name)}>{name}</button>)}
        <select aria-label="Topic" value={topic} onChange={e=>setTopic(e.target.value)}><option value="">All topics</option>{topics.map(t=><option key={t}>{t}</option>)}</select>
      </div>
      {!visible.length && <p>No questions in this view.</p>}
      {visible.map(i=><article className="hx-panel nb-item" key={i.key}>
        <div><small>{i.source} · {i.topic} · {i.misses} missed</small><h3>{i.question}</h3>
        <p>Last miss · {label(i.choice)}. {i.options[i.choice].text}</p></div>
        <div><strong>{status(i,now)}</strong><small>{i.stage} of 4 reviews</small>
          <div className="hx-actions"><button className="hx-primary" onClick={()=>start([i])}>Retry</button>
          <button onClick={()=>{if(window.confirm('Remove this question from your notebook?')){updateCard(owner,i,null);close();setTopic('');}}}>Remove</button></div></div>
      </article>)}
    </>}
  </div>;
}
