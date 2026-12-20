import { codingApi } from './hexawareCoding';
import { normalizeOptions, getQuestionExplanation } from '../utils/answerResolver';

export const notebookKey = owner => 'apti-notebook-v1:' + (owner || 'guest');
const day = 86400000;
const intervals = [1, 3, 7, 14];

export function readNotebook(owner) {
  try {
    const items = JSON.parse(localStorage.getItem(notebookKey(owner)) || '[]');
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}

function write(owner, items) {
  try {
    localStorage.setItem(notebookKey(owner), JSON.stringify(items));
    window.dispatchEvent(new Event('notebook-change'));
    return true;
  } catch {
    window.dispatchEvent(new Event('notebook-full'));
    return false;
  }
}

export function saveMiss(owner, q, source, choice, solution, extra = {}) {
  const options = normalizeOptions(q.options);
  if (!q.question || !options[choice] || choice === solution ||
      (!options[solution] && !extra.receipt && source !== 'Infosys')) return;
  const key = JSON.stringify([source, extra.section, q.question.trim(), options.map(o => o.text)]);
  const items = readNotebook(owner);
  const old = items.find(item => item.key === key);
  if (old && extra.event && old.event === extra.event) return;
  const now = Date.now();
  const entry = {
    key, source, id:q.id, topic:q.topic || q.subtopic || q.category || 'General',
    question:q.question, options:options.map(({ text, image }) => ({ text, image })),
    image:q.image, chartData:q.chartData, tableData:q.tableData,
    explanation:getQuestionExplanation(q), choice, solution, ...extra,
    misses:(old?.misses || 0)+1, stage:0, due:now+day, updated:now
  };
  write(owner,[entry,...items.filter(item=>item.key!==key)]);
}

export function collectMock(owner, source, state) {
  for (const section of state.sections) {
    for (const q of section.questions) {
      const answer = section.answers[q.id];
      if (!answer || section.gradedIds.includes(q.id)) continue;
      saveMiss(owner,q,source,'ABCD'.indexOf(answer),null,{
        event:state.sessionId, section:section.id, receipt:section.reviews?.[q.id]
      });
    }
  }
}

export function collectStandard(owner, result, questions) {
  const details = new Map((result.analytics?.detailed_results || []).map(d=>[d.question_id,d]));
  for (const q of questions) {
    const row = details.get(q.id);
    if (row?.status !== 'incorrect') continue;
    saveMiss(owner,q,'Standard mock',q.options.indexOf(result.user_answers[q.id]),
      q.options.indexOf(row.correct_answer),{event:result.id});
  }
}

export function schedule(item, correct, choice, now = Date.now()) {
  // Early practice is allowed, but cannot graduate a card repeatedly in one day.
  const stage = !correct ? 0 : item.due > now ? item.stage : Math.min(4,item.stage+1);
  return {...item, stage, updated:now, choice:correct?item.choice:choice,
    misses:item.misses+(correct?0:1),
    due:stage===4 ? null : correct && item.due>now ? item.due : now+day*intervals[stage]};
}

export function updateCard(owner,item,next) {
  const list=readNotebook(owner);
  const current=list.find(row=>row.key===item.key);
  if(!current || current.updated!==item.updated) return false;
  return write(owner,list.flatMap(row=>row.key===item.key ? (next?[next]:[]) : [row]));
}

export async function checkRetry(item, choice, owner) {
  if (item.receipt) {
    const {retryCompanyQuestion} = await import('./mockTestService');
    const {correct} = await retryCompanyQuestion({company:item.source,id:item.id,section:item.section,
      receipt:item.receipt, answer:'ABCD'[choice]},owner);
    if(typeof correct!=='boolean') throw Error('Incomplete grade');
    return correct;
  }
  if(item.source==='Infosys') {
    const {default:questions} = await import('../data/infosysAptitude.json');
    if(!questions.some(q=>q.id===item.id)) throw Error('Unavailable question');
    const entries=questions.map(q=>({id:q.id,answer:q.id===item.id?'ABCD'[choice]:null}));
    const res=await fetch(codingApi+'infosys-aptitude',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({entries}),signal:AbortSignal.timeout(20000)});
    if(!res.ok) throw Error('Unavailable');
    return (await res.json()).gradedIds.includes(item.id);
  }
  return item.solution===choice;
}
