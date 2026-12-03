import { useState } from 'react';
import './ArithmeticScenes.css';

const formatter = new Intl.NumberFormat('en-IN', {maximumFractionDigits:4});
const f = n => formatter.format(n);
const violet = 'var(--violet)', teal = 'var(--ws-teal)', ink = 'var(--text-main)';

function Diagram({label,children}) {
  return <svg className="ar-diagram" viewBox="0 0 320 142" role="img" aria-label={label}>{children}</svg>;
}
function Label({x,y,children,color=ink}) {
  return <text x={x} y={y} fill={color} textAnchor="middle">{children}</text>;
}
function Slider({label,value,min,max,step=1,change}) {
  return <label>{label} · {f(value)}<input type="range" aria-label={label} {...{min,max,step,value}} onChange={e=>change(Number(e.target.value))}/></label>;
}
function Readout({children}) {
  return <output aria-live="polite">{children}</output>;
}

export function Ratio({data,phase,explore}) {
  const [a,setA]=useState(data.a);
  const unit=data.total/(a+data.b);
  return <>
    <div className="ar-ratio">{[a,data.b].map((n,i)=><div key={i}>
      <span>{i?'Second':'First'} share</span><div>{Array.from({length:n},(_,j)=><i key={j} style={{background:i?teal:violet}}/>)}</div>
      <b>{phase>=3?f(n*unit):n+' parts'}</b>
    </div>)}</div>
    <Readout>{phase===0?'Equal blocks':a+data.b+' parts altogether'}<b>{phase>=2?'1 part = '+f(unit):'Total '+f(data.total)}</b></Readout>
    {explore && <Slider label="First share units" min={1} max={20} value={a} change={setA}/>}
  </>;
}
export function NumberLine({data,phase,explore}) {
  const [delta,setDelta]=useState(data.delta);
  const span=Math.max(5,Math.ceil(Math.abs(data.delta)));
  // Keep the worked ruler fixed across steps. Explore reserves space on both sides.
  const lo=data.start+(explore?-span:Math.min(0,data.delta));
  const hi=data.start+(explore?span:Math.max(0,data.delta));
  const range=Math.max(1,hi-lo);
  const power=10**Math.floor(Math.log10(range/8));
  const unit=[1,2,5,10].map(n=>n*power).find(n=>n>=range/10) ?? 10*power;
  const tick=Number.isInteger(data.start)&&Number.isInteger(data.delta)?Math.max(1,unit):unit;
  const left=Math.floor(lo/tick)*tick-tick, right=Math.ceil(hi/tick)*tick+tick;
  const x=n=>18+(n-left)/(right-left)*284;
  const end=data.start+(phase?delta:0), direction=Math.sign(delta);
  const ticks=Array.from({length:Math.round((right-left)/tick)+1},(_,i)=>left+i*tick);
  const hop=Math.abs(delta)<=8 && Number.isInteger(delta)?1:tick;
  const count=Math.ceil(Number((Math.abs(delta)/hop).toPrecision(12)));
  const color=delta<0?'#2984c5':'#d95743';
  return <>
    <Diagram label={`Start ${f(data.start)}, endpoint ${f(end)}`}>
      <path d="M9 83H311" stroke={ink} strokeWidth="1.5"/>
      {ticks.map((v,i)=><g key={i}><path d={`M${x(v)} 78v10`} stroke={ink}/><text className="ar-ruler-label" x={x(v)} y={103+i%2*(Math.abs(v)>=1000?12:0)} textAnchor="middle" fill={ink}>{f(v)}</text></g>)}
      <circle cx={x(data.start)} cy="83" r="4" fill={violet}/>
      {phase>0&&Array.from({length:count},(_,i)=>{
        const distance=Math.min(hop,Math.abs(delta)-i*hop);
        const a=x(data.start+direction*i*hop), b=x(data.start+direction*(i*hop+distance));
        const width=Math.abs(b-a), height=Math.min(30,width*.85);
        return <g key={i} className="ar-hop" style={{'--hop-delay':(explore?0:i*.07)+'s'}}>
          <path d={`M${a} 74 Q${(a+b)/2} ${74-height*2} ${b} 74`} stroke={color} strokeWidth="2.7" fill="none" pathLength="1" className="ar-hop-curve"/>
          {i===count-1&&<path d={`M${b-direction*Math.min(5,width/2)} 71 L${b} 74 l${direction*Math.min(1,width/4)} -6`} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round"/>}
          {width>=17&&<text x={(a+b)/2} y={68-height} className="ar-ruler-label" textAnchor="middle" fill={ink}>{direction>0?'+':'−'}{f(distance)}</text>}
        </g>;
      })}
      {phase>0&&<circle cx={x(end)} cy="83" r="3.5" fill={color}/>}
      <Label x={160} y={20}>{phase?(delta===0?'No movement':`${f(Math.abs(delta))} units ${delta<0?'left':'right'}`):'Starting position'}</Label>
    </Diagram>
    <Readout>Start {f(data.start)} <b>Position {f(end)}</b></Readout>
    {explore && <Slider label="Displacement" min={-span} max={span} step="any" value={delta} change={setDelta}/>}
  </>;
}
export function Growth({data,phase,explore}) {
  const [mode,setMode]=useState(data.mode);
  const compound=mode==='compound';
  const values=Array.from({length:data.years+1},(_,y)=>data.principal*(compound?(1+data.rate/100)**y:1+data.rate*y/100));
  const max=Math.max(...values), width=280/values.length;
  const stop=phase===0?0:phase===1?1:phase===2?2:data.years;
  return <>
    <Diagram label={`${mode} growth over ${data.years} years`}>
      <path d="M18 112H302" stroke={ink}/>
      {values.map((v,y)=>{const h=y<=stop?74*v/max:0;return <g key={y}>
        <rect x={20+y*width+2} y={112-h} width={width-4} height={h} rx="3" fill={y?teal:violet}/>
        <Label x={20+(y+.5)*width} y={130}>{y}</Label>
      </g>})}
      <Label x={160} y={20}>Year {Math.min(stop,data.years)} · {f(values[Math.min(stop,data.years)])}</Label>
    </Diagram>
    <Readout>{compound?'Annual compounding':'Simple interest'}<b>{f(data.rate)}% per year</b></Readout>
    {explore && <label>Interest method <select value={mode} onChange={e=>setMode(e.target.value)}><option value="simple" disabled={1+data.rate*data.years/100<0}>Simple</option><option value="compound">Compound</option></select> Closing amount {f(values.at(-1))}</label>}
  </>;
}
function ScalePan({x, label, color, angle, extra}) {
  return <g transform={`translate(${x} 43)`}>
    <g className="ar-pan" style={{transform:`rotate(${-angle}deg)`}}>
      <path d="M0 0L-45 48 M0 0L45 48" stroke={ink} opacity=".6" fill="none"/>
      <path d="M-48 48h96q-6 16-48 16T-48 48" fill={color}/>
      <rect x="-40" y="24" width="80" height="22" rx="4" fill="var(--surface2)" stroke={color}/>
      <Label x={0} y={39}>{label}</Label>
      {extra>0 && <g><rect x="9" y="4" width="30" height="18" rx="4" fill={color}/><text x="24" y="17" textAnchor="middle" fill="white">+{extra}</text></g>}
    </g>
  </g>;
}

export function Balance({data,phase,explore}) {
  const [operation,setOperation]=useState(2);
  const [weights,setWeights]=useState([0,0]);
  const {factor,offset,right}=data;
  const remaining=right-offset, solved=remaining/factor;
  const stage=explore?operation:phase;
  const term=(factor===1?'':factor)+'x';
  const constant=offset ? (offset<0?' − ':' + ')+f(Math.abs(offset)) : '';
  const states={
    0:[term+constant,f(right),right,right],
    10:[term,f(right),remaining,right],
    1:[term,f(remaining),remaining,remaining],
    11:['x',f(remaining),solved,remaining],
    2:['x',f(solved),solved,solved],
    12:[f(factor)+'×('+f(solved)+')'+constant,f(right),right,right],
    13:[f(right),f(right),right,right]
  };
  const [lhs,rhs,leftBase,rightBase]=states[stage];
  const [leftExtra,rightExtra]=explore?weights:[0,0];
  const diff=(rightBase-leftBase)+(rightExtra-leftExtra);
  const angle=diff===0?0:Math.sign(diff)*Math.min(14,3+3*Math.log1p(Math.abs(diff)));
  const relation=diff===0?'=':diff>0?'<':'>';
  const status=diff===0?'Level':diff>0?'Right pan lower':'Left pan lower';
  function addWeight(i) {setWeights(old=>old.map((v,j)=>i===j?v+1:v));}
  return <>
    <Diagram label={status}>
      <path d="M160 40l-9 82h18z M133 123h54" fill="var(--surface2)" stroke={ink} strokeWidth="2"/>
      <g className="ar-beam" style={{transform:`rotate(${angle}deg)`}}>
        <path d="M63 43h194" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
        <ScalePan x={70} label={lhs} color={violet} angle={angle} extra={leftExtra}/>
        <ScalePan x={250} label={rhs} color={teal} angle={angle} extra={rightExtra}/>
      </g>
      <circle cx="160" cy="43" r="5" fill={teal} stroke={ink}/>
    </Diagram>
    <Readout>{status}<b>{lhs}{leftExtra?' + '+leftExtra:''} {relation} {rhs}{rightExtra?' + '+rightExtra:''}</b></Readout>
    {explore && <><Slider label="Operation" min={0} max={2} value={operation} change={setOperation}/>
      <div className="ar-weight-controls"><button onClick={()=>addWeight(0)}>+1 left pan</button><button onClick={()=>addWeight(1)}>+1 right pan</button>
      <button disabled={!leftExtra&&!rightExtra} onClick={()=>setWeights([0,0])}>Clear weights</button></div></>}
  </>;
}

function Builder({x,name,color,working,flipped,pace}) {
  return <g className="ar-builder" transform={`translate(${x} 64)`} opacity={working?1:.4}>
    <g transform={flipped?'scale(-1 1)':undefined}>
      <path d="M-3 16l-5 22m12-22 5 22" stroke={ink} strokeWidth="5" strokeLinecap="round"/>
      <rect x="-8" y="-1" width="16" height="22" rx="5" fill={color}/>
      <circle cx="0" cy="-9" r="7" fill="#d99c75"/>
      <path d="M-8-11q1-13 15-4l2 4h3v3H-9z" fill={color}/>
      <g className={working?'ar-building-arm':''} style={{animationDuration:pace+'s'}}>
        <path d="M4 4l9 8 9-5" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"/>
        <path d="M20 8l9-6 6 4-10 6z" fill={ink}/>
      </g>
    </g>
    <Label x={0} y={56}>Worker {name}</Label>
  </g>;
}

export function Work({data,phase,explore}) {
  const [both,setBoth]=useState(true);
  const [efficiency,setEfficiency]=useState(100);
  const [time,setTime]=useState(null);
  const showA=explore || (phase!==0 && phase!==2);
  const showB=explore?both:phase>=2;
  const rateA=showA?1/data.daysA:0, rateB=showB?efficiency/(100*data.daysB):0;
  const rate=rateA+rateB;
  const finish=rate?1/rate:0;
  const completed=phase===4 || phase===6;
  const elapsed=explore?Math.min(time??finish,finish):completed?finish:Math.min(1,finish);
  const first=elapsed*rateA, second=elapsed*rateB;
  const tiles=18;
  return <>
    <Diagram label={`Wall ${f(100*(first+second))}% complete; A ${f(first*100)}%, B ${f(second*100)}%`}>
      <Builder x={37} name="A" color={violet} working={showA} pace={1.2}/>
      <Builder x={283} name="B" color={teal} working={showB} flipped pace={Math.min(2,Math.max(.45,1.2*data.daysB/data.daysA*100/efficiency))}/>
      <Label x={160} y={19}>{f(elapsed)} days elapsed</Label>
      {Array.from({length:tiles},(_,i)=>{
        const x=80+(i%6)*27,y=91-Math.floor(i/6)*20;
        const row=Math.floor(i/6), col=i%6;
        const rowFill=Math.min(6,Math.max(0,(first+second)*tiles-row*6));
        const leftFill=first+second>0?rowFill*first/(first+second):0;
        const a=Math.max(0,Math.min(1,leftFill-col));
        const b=Math.max(0,Math.min(1,rowFill-leftFill-(5-col)));
        return <g key={i}><rect x={x} y={y} width="25" height="17" rx="2" fill="var(--surface2)" stroke="var(--border)"/>
          <rect x={x} y={y} width={25*a} height="17" fill={violet}/>
          <rect x={x+25*(1-b)} y={y} width={25*b} height="17" fill={teal}/></g>;
      })}
      <path d="M75 110h170" stroke={ink} opacity=".45"/>
    </Diagram>
    <div className="ws-readings"><span>A built <b>{f(first*100)}%</b></span><span>B built <b>{f(second*100)}%</b></span></div>
    <Readout>Job completed <b>{f((first+second)*100)}%{completed || explore?' · Full wall in '+f(finish)+' days':''}</b></Readout>
    {explore && <><label><input type="checkbox" checked={both} onChange={e=>setBoth(e.target.checked)}/> B works alongside A</label>
      {both && <Slider label="B's efficiency (%)" min={1} max={200} value={efficiency} change={setEfficiency}/>}
      <Slider label="Elapsed time (days)" min={0} max={finish} step="any" value={elapsed} change={setTime}/></>}
  </>;
}
export function Mixture({data,phase,explore}) {
  const alligation=data.mode==='alligation';
  const [second,setSecond]=useState(alligation?data.target-data.rate:data.otherVolume);
  const first=alligation?data.otherRate-data.target:data.mode==='replace' && phase>=1?data.volume-second:data.volume;
  const added=phase>=2?second:0, total=first+added;
  const solute=(first*data.rate+added*data.otherRate)/100;
  const strength=total?solute/total*100:0;
  const quantities=[first,added,phase>=3?total:0];
  const percentages=[data.rate,data.otherRate,strength];
  const max=Math.max(first+second,1);
  return <>
    {alligation && phase<4 ? <Diagram label="Cross the concentration differences to obtain the mixing ratio">
      <path d="M64 38L250 103 M250 38L64 103" stroke={teal} strokeWidth="2"/>
      <Label x={61} y={29}>{data.rate}% weaker</Label><Label x={254} y={29}>{data.otherRate}% stronger</Label>
      <rect x="118" y="55" width="84" height="32" rx="6" fill="var(--surface2)"/>
      <Label x={160} y={76}>{data.target}% target</Label>
      {phase>=1 && <Label x={64} y={122}>{data.otherRate} − {data.target} = {first}</Label>}
      {phase>=2 && <Label x={250} y={122}>{data.target} − {data.rate} = {second}</Label>}
    </Diagram> : <Diagram label="Liquid volumes with solute shown in teal">
      {quantities.map((v,i)=>{const x=28+i*101, h=74*v/max, dissolved=h*percentages[i]/100;return <g key={i}>
        <path d={`M${x} 22v78h60V22`} stroke={ink} fill="none" strokeWidth="2"/>
        <rect x={x+2} y={98-h} width="56" height={h} fill="#94b2d2"/>
        <rect x={x+2} y={98-dissolved} width="56" height={dissolved} fill={teal}/>
        <Label x={x+30} y={120}>{['First','Added','Blend'][i]}</Label>
        <Label x={x+30} y={137}>{f(v)} {alligation?'parts':'L'}</Label></g>})}
    </Diagram>}
    <Readout>Teal = solute <b>{alligation && phase<3?'Target '+data.target+'%':f(strength)+'% concentration'}</b></Readout>
    {explore && <Slider label={alligation?'Stronger parts':'Added volume (L)'} min={alligation?1:0} max={alligation?100:data.mode==='replace'?data.volume:Math.max(data.volume,data.otherVolume*2,1)} step={alligation?1:'any'} value={second} change={setSecond}/>}
  </>;
}
export function Average({data,phase,explore}) {
  const [transfer,setTransfer]=useState(100);
  const weights=data.weights || data.values.map(()=>1);
  const sum=data.values.reduce((a,b,i)=>a+b*weights[i],0), mean=sum/weights.reduce((a,b)=>a+b,0);
  const progress=explore?transfer/100:phase>=4?1:phase===3?.5:0;
  const max=Math.max(1,...data.values), width=280/data.values.length;
  return <>
    <Diagram label={`Redistributing ${f(sum)} total units among ${data.values.length} groups`}>
      {data.values.map((v,i)=>{const current=v+(mean-v)*progress,h=80*current/max;return <g key={i}>
        <rect x={20+i*width+3} y={117-h} width={width-6} height={h} rx="3" fill={v>mean?violet:teal}/>
        <Label x={20+(i+.5)*width} y={110-h}>{f(current)}</Label></g>})}
      {data.weights && weights.map((w,i)=><Label key={i} x={20+(i+.5)*width} y={137}>×{w}</Label>)}
      {phase>=2 && <path d={`M16 ${117-80*mean/max}h288`} stroke={ink} strokeDasharray="3 3"/>}
    </Diagram>
    <Readout>Total {f(sum)} <b>{phase>=2?'Mean '+f(mean):data.values.length+' groups'}</b></Readout>
    {explore && <Slider label="Redistribution (%)" min={0} max={100} value={transfer} change={setTransfer}/>}
  </>;
}
