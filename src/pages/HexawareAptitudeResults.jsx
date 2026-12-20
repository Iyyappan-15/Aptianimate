import { useAuth } from '../contexts/AuthContext';
import {reportKey} from '../services/hexawareCoding';
import { useState, useEffect, useMemo } from 'react';
import './HexawareCoding.css';
import { Brand } from '../components/mock-test/CompanyRoom';

function pad(n) { return String(n).padStart(2, '0'); }

function formatTime(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${pad(m)}m ${pad(s)}s`;
}

function calculateSectionStats(sectionState) {
  const { questions, answers, totalSeconds, secondsLeft } = sectionState;
  const timeUsed = totalSeconds - secondsLeft;
  
  let correct = 0;
  let incorrect = 0;
  let skipped = 0;
  const topics = {};

  const LABELS = ['A', 'B', 'C', 'D'];


  const breakdown = questions.map((q) => {
    const userAnswer = answers[q.id];
    const isAttempted = !!userAnswer;
    const isCorrect = isAttempted && (sectionState.gradedIds
      ? sectionState.gradedIds.includes(q.id)
      : userAnswer === q.correctAnswer);

    if (!isAttempted) skipped++;
    else if (isCorrect) correct++;
    else incorrect++;

    // Topic Analysis
    if (q.topic) {
      if (!topics[q.topic]) topics[q.topic] = { total: 0, correct: 0 };
      topics[q.topic].total++;
      if (isCorrect) topics[q.topic].correct++;
    }

    const optionsObj = Array.isArray(q.options)
      ? LABELS.reduce((acc, l, i) => { acc[l] = q.options[i] ?? ''; return acc; }, {})
      : q.options;

    return {
      id: q.id,
      question: q.question,
      options: optionsObj,
      correctAnswer: q.correctAnswer,
      userAnswer: userAnswer || null,
      isCorrect,
      isAttempted,
      topic: q.topic || 'General',
    };
  });

  const total = questions.length;
  const attempted = correct + incorrect;
  const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

  return {
    total, attempted, correct, incorrect, skipped, accuracy, percentage,
    timeUsed, timeRemaining: secondsLeft, breakdown, topics
  };
}

export default function HexawareAptitudeResults({ navigate,track='hexaware' }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [resultsState, setResultsState] = useState(null);
  const [activeTab, setActiveTab] = useState('overall'); // overall | aptitude | technical

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(reportKey(track, userId));
      if (saved) {
        setResultsState(JSON.parse(saved));
      }
    } catch {
      // ignore
    }
  }, []);

  const { overall, sections } = useMemo(() => {
    if (!resultsState) return { overall: null, sections: {} };
    
    const processedSections = {};
    let totalQs = 0, totalCorrect = 0, totalTimeUsed = 0, totalTime = 0;

    resultsState.sections.forEach(sec => {
      const stats = calculateSectionStats(sec);
      processedSections[sec.id] = stats;
      totalQs += stats.total;
      totalCorrect += stats.correct;
      totalTimeUsed += stats.timeUsed;
      totalTime += sec.totalSeconds;
    });

    if(resultsState.coding){
      totalCorrect+=resultsState.coding.score;
      totalQs+=resultsState.coding.total;
      totalTimeUsed+=resultsState.coding.timeUsed;
      totalTime+=45*60;
    }
    if(resultsState.combined){totalCorrect=resultsState.combined.score;totalQs=resultsState.combined.total;}
    const overallPct = totalQs > 0 ? Math.round((totalCorrect / totalQs) * 100) : 0;

    return {
      overall: {
        score: totalCorrect,
        total: totalQs,
        percentage: overallPct,
        timeUsed: totalTimeUsed,
        timeRemaining: totalTime - totalTimeUsed
      },
      sections: processedSections
    };
  }, [resultsState]);

  const company = track.startsWith('tcs-') ? 'TCS' : track==='hexaware' ? 'Hexaware' : 'Infosys';
  const home = company === 'TCS' ? 'tcs-ninja-mock' : company==='Hexaware' ? 'hexaware-mock' : 'infosys-mock';
  if (!resultsState) return <div className="hx-room"><section className="hx-panel"><h1>No results yet</h1><p>Complete an assessment to see your score here.</p><button onClick={()=>navigate(home)}>Choose a test</button></section></div>;
  const coding=resultsState.coding;
  const section=sections[activeTab];
  const sectionIds=Object.keys(sections);
  return <div className="hx-room hx-report">
    <button className="hx-link" onClick={()=>navigate(home)}>← {company+' assessments'}</button>
    <div className="cm-banner"><h1>{company} {sectionIds.length?'mock test results':'coding results'}</h1><Brand company={company}/></div>
    <section className="hx-score"><div><small>Overall Performance</small><strong>{overall.score} / {overall.total}</strong><p>Marks earned</p></div><div><strong>{overall.percentage}%</strong><p>{formatTime(overall.timeUsed)} used</p></div></section>
    {sectionIds.length>0&&<nav className="hx-tabs" aria-label="Report sections">{['overall',...sectionIds].map(id=><button key={id} aria-pressed={id===activeTab} onClick={()=>setActiveTab(id)}>{id[0].toUpperCase()+id.slice(1)}</button>)}</nav>}
    {activeTab==='overall'&&<>
      {resultsState.codingSkipped && <p>Coding not started. Only aptitude is included in your score.</p>}
      {coding&&<section className="hx-panel"><h2>Coding · {coding.score} / {coding.total}</h2>{coding.reason&&<p>{coding.reason}</p>}
      {coding.problems.map(p=><div className="hx-row" key={p.title}><strong>{p.title}</strong><strong>{p.points} / 10</strong><small>{p.passed} of {p.cases} private cases passed</small><progress aria-label={p.title+' cases passed'} value={p.passed} max={p.cases}/></div>)}</section>}
      <div className="hx-options">{sectionIds.map(id=><section className="hx-panel" key={id}><h2>{id[0].toUpperCase()+id.slice(1)} · {sections[id].correct} / {sections[id].total}</h2><p>{sections[id].attempted} attempted · {sections[id].incorrect} incorrect · {sections[id].skipped} skipped</p><button onClick={()=>setActiveTab(id)}>Review section</button></section>)}</div>
      {sectionIds.length>0 && <section className="hx-panel cm-banner"><div><h3>Smart Mistake Notebook</h3>
        <p>{sectionIds.reduce((n,id)=>n+sections[id].incorrect,0)} incorrect · Skipped questions stay out of revision.</p></div>
        <button onClick={()=>navigate('mistakes')}>Open notebook →</button></section>}
    </>}
    {section&&<section className="hx-panel"><h2>Section performance</h2><dl>{Object.entries({Correct:section.correct,Incorrect:section.incorrect,Skipped:section.skipped,Attempted:section.attempted,Accuracy:section.accuracy+'%','Time used':formatTime(section.timeUsed),'Time remaining':formatTime(section.timeRemaining)}).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <h3>Topic breakdown</h3>{Object.entries(section.topics).map(([topic,data])=><div className="hx-row" key={topic}><strong>{topic}</strong><span>{data.correct} / {data.total}</span></div>)}</section>}
    <button className="hx-primary" onClick={()=>navigate(home)}>Choose another test →</button>
  </div>;
}
