const banks={DI_PIE:'pie-charts',DI_BAR:'bar-charts',DI_LINE:'line-graphs'};
export function chartBank(id) {
  return banks[String(id).split('_').slice(0,2).join('_')];
}
export async function loadChartQuestion(id) {
  const bank=chartBank(id);
  if (!bank) throw new Error('Unknown chart question.');
  const response=await fetch('/data/quantitative-aptitude/data-interpretation/'+bank+'.json');
  if (!response.ok) throw new Error('The practice chart could not be loaded.');
  const q=(await response.json()).find(item=>item.id===id);
  if (!q) throw new Error('This chart question could not be found.');
  return q;
}
const fmt=n=>n.toLocaleString('en-IN');
export function chartLesson(q) {
  const c=q.chartData, pie=c.type==='pie';
  const names=c.data.map(row=>String(row[pie?c.nameKey:c.xKey]));
  const text=q.question.toLowerCase().replaceAll('department','dept');
  const mentioned=names.map((name,i)=>text.includes(name.toLowerCase())?i:-1).filter(i=>i>=0);
  const yearRange=q.question.match(/(20\d\d) to (20\d\d)/);
  const range=yearRange && names.map((n,i)=>Number(n)>=Number(yearRange[1])&&Number(n)<=Number(yearRange[2])?i:-1).filter(i=>i>=0);
  const focus=q.focus??(range?.length && /total|over the/i.test(q.question)?range:mentioned.length?mentioned:names.map((_,i)=>i));
  const readings=focus.map(i=>pie?names[i]+' '+fmt(c.data[i][c.valueKey]):names[i]+' ('+c.yKeys.map(k=>k+' '+fmt(c.data[i][k])).join(', ')+')');
  const steps=[];
  function add(title,explanation,indices=focus) {
    steps.push({step:steps.length+1,title,explanation,focus:indices,duration_seconds:Math.max(4,Math.ceil(explanation.split(/\s+/).length/3))});
  }
  add('Read the chart',c.title+'. '+(pie?'Each slice shows a share of the whole.':c.type==='line'?'Follow the months from left to right. Each point is an observed count.':'Compare the bars using the same vertical scale.'),[]);
  if(q.id==='DI_PIE_SET3_Q4'){
    add('Find Samsung’s share','Samsung accounts for 30% of the 2,00,000 units sold.');
    add('Convert share to units','2,00,000 × 30 ÷ 100 = 60,000 Samsung units.');
    add('Apply profit per unit','60,000 units × ₹8,000 per unit = ₹48,00,00,000.');
    add('Express the profit in crores','One crore is ₹1,00,00,000. Samsung’s total profit is ₹48 crore.');
  } else if(q.work){
    q.work.forEach((instruction,i)=>add(i===q.work.length-1?'Calculate the answer':i===0?'Locate the observations':'Trace the change',instruction,i===0&&focus.length===2?[focus[0]]:focus));
    if(steps.length===4) add('Check the result','The answer to “'+q.question+'” is '+q.answer+'.');
  } else {
    add('Locate the values',readings.join(' · '));
    const calculations=q.explanation.split(/(?<=[.])\s+(?=[A-Z0-9])/).filter(Boolean);
    if(calculations.length>2) {
      add('Set up the calculation',calculations.shift());
      add('Work through the values',calculations.join(' '));
      add('Read the result',q.answer);
    } else add('Work out the answer',q.explanation);
  }
  const letters='ABCD';
  return {question_text:q.question,topic:q.topic,subTopic:q.subtopic,difficulty:q.difficulty,
    options:Object.fromEntries(q.options.map((o,i)=>[letters[i],o])),correct_answer:letters[q.correctAnswer],answer:letters[q.correctAnswer],animation_script:steps};
}
