import {useRef} from 'react';

const paper = `
@page{size:A4;margin:17mm 18mm}
*{box-sizing:border-box}body{font:11pt/1.5 Arial,sans-serif;color:#182839;margin:0}
h1{font-size:23pt;margin:0}h2{font-size:16pt;margin:8mm 0 3mm}h3{font-size:12pt;margin:2mm 0}
h2,h3,strong,small{break-after:avoid}small{display:block;font-weight:bold;color:#315264}
p,blockquote{margin:2mm 0;white-space:pre-wrap;overflow-wrap:anywhere;orphans:3;widows:3}
article{padding:3mm 0;border-top:1px solid #acb8bf}blockquote{padding-left:3mm;border-left:2px solid #68848a}
.report-overview{border-bottom:2px solid #274c56;padding-bottom:4mm}
.report-grade{font-size:19pt;font-weight:bold}button,meter{display:none}.report-transcript{margin-top:7mm}
*{print-color-adjust:exact;-webkit-print-color-adjust:exact}
h1{color:#243e67;border-bottom:2pt solid #268479;padding-bottom:3mm}
.report-overview{margin:4mm 0;background:#e7f5f2;padding:4mm;border:0;border-left:4pt solid #14766e}
.report-overview h2{margin:0;color:#183c49}.report-grade{color:#08564e}
.practice-focus{padding:3mm 4mm;background:#fff1d4;border-left:4pt solid #a3610d}.practice-focus p{margin:1mm 0}
.skill-reviews article{border-top:0;border-left:3pt solid #8271c3;padding:2mm 4mm;margin:3mm 0;background:#f6f4fb}
.skill-reviews article:nth-child(even){border-color:#20877d;background:#eef7f5}
.report-transcript small{color:#325e88}blockquote{color:#30435b}

`;

function printReport(node){
  const frame=document.createElement('iframe');
  frame.title='Printable interview report';
  frame.style.cssText='position:fixed;width:1px;height:1px;bottom:0;left:0;border:0';
  document.body.append(frame);
  const doc=frame.contentDocument;
  doc.title='AptiAnimate Interview Report';
  const style=doc.createElement('style');style.textContent=paper;doc.head.append(style);
  const heading=doc.createElement('h1');heading.textContent='AptiAnimate | Interview report';
  doc.body.append(heading,doc.importNode(node,true));
  frame.contentWindow.addEventListener('afterprint',()=>setTimeout(()=>frame.remove(),500),{once:true});
  frame.contentWindow.focus();frame.contentWindow.print();
}

export default function InterviewReport({session,busy,retry}){
  const printable=useRef(null);
  const {profile,turns,report}=session;
  const seconds=Math.max(0,Math.round((session.ended-session.started)/1000));
  const assessed=report?.ratings.filter(r=>Number.isFinite(r.score))||[];
  const focus=assessed.reduce((lowest,r)=>!lowest||r.score<lowest.score?r:lowest,null);
  const practiceQuestion=focus?.questionNumber || (focus?.quote ? turns.findIndex(t=>t.answer===focus.quote)+1 : 0);
  return <section className="report-sheet">
    <div ref={printable}>
      <div className="report-overview"><div><small>Practice assessment</small><h2>{profile.role||'Role-specific interview'}</h2>
      <p>{new Date(session.ended).toLocaleDateString()} · {Math.floor(seconds/60)}m {seconds%60}s · {turns.filter(t=>!t.skipped).length} of {turns.length} answered</p></div>
      <div><small>Interview mark</small><strong className="report-grade">{report?(report.overall===null?'Insufficient evidence':report.overall+' / 100'):(busy?'Evaluating…':'Awaiting evaluation')}</strong></div></div>
      {focus&&<aside className="practice-focus"><small>Your next practice step</small><h3>{focus.category}</h3><p>{practiceQuestion?`Try question ${practiceQuestion} again.`:'Choose one question on this skill.'} Explain what you would do, why you would do it, and how you would check the result.</p></aside>}
      {report?<><h2>Skill breakdown</h2><p>The mark is the rounded average of the assessed skills. Each assessment cites a response from this interview.</p>
        <div className="skill-reviews">{report.ratings.map(r=><article key={r.category}><h3>{r.category}</h3><strong>{r.score===null?'Insufficient evidence':r.score+' / 100'}</strong>
        {r.score!==null&&<div className="skill-track" aria-hidden="true"><span style={{width:r.score+'%'}}/></div>}
        {r.feedback&&<p>{r.feedback}</p>}{r.quote&&<><small>Answer evidence{r.questionNumber?' · Q'+r.questionNumber:''}</small><blockquote>{r.quote}</blockquote></>}</article>)}</div></>:
        <p role="status">{busy?'Evaluating the saved answers…':session.providerAttempts>=8?'Evaluation unavailable for this session. The transcript is available below.':'Your answers are saved. Retry to calculate your interview mark.'}</p>}
      <div className="report-transcript"><h2>Interview transcript</h2>{turns.map((t,i)=><article key={i}><small>Q{String(i+1).padStart(2,'0')} · Interviewer{t.topic?' · '+t.topic:''}</small><h3>{t.question}</h3><small>Your response</small><p>{t.skipped?'Skipped':t.answer}</p></article>)}</div>
    </div>
    <div className="turn-tools">{!report&&session.providerAttempts<8&&<button disabled={busy} onClick={retry}>Retry evaluation</button>}<button className="turn-primary" onClick={()=>printReport(printable.current)}>Print / save PDF</button></div>
  </section>;
}
