import {useState} from 'react';
import './TabletopScenes.css';

function Coins({heads,p}) {
  return <svg viewBox="0 0 320 174" role="img" aria-label="Two-toss probability tree">
    {['HH','HT','TH','TT'].map((path,i)=>{
      const y=24+i*42,firstY=i<2?45:129,match=[...path].filter(c=>c==='H').length===heads;
      return <g key={path} className={'tt-reveal '+(p<2?'tt-hidden':'')} opacity={p>=3 && !match ? 0.34 : 1}>
        <path d={`M131 ${firstY} L219 ${y}`} className="tt-edge"/>
        <Coin x={221} y={y} letter={path[1]}/><text x="254" y={y+5}>{path}{p>=3&&match?' ✓':''}</text></g>;
    })}
    {['H','T'].map((c,i)=><g key={c} className={'tt-reveal '+(p<1?'tt-hidden':'')}>
      <path d={`M38 86 L120 ${i?129:45}`} className="tt-edge"/><Coin x={125} y={i?129:45} letter={c}/></g>)}
    <Coin x={35} y={86} letter="?"/>
  </svg>;
}
function Coin({x,y,letter}) {
  return <g transform={`translate(${x} ${y})`}><ellipse cy="2" rx="16" ry="15" fill="#986321"/><circle r="15" fill="#eac774" stroke="#ffe39c"/><circle r="11.8" fill="none" stroke="#ae8332"/><text className="tt-coin-letter" y="5" textAnchor="middle">{letter}</text></g>;
}
function Pairs({names,ordered,roles=['First role','Second role'],p}) {
  const cards=names.slice(0,2);
  return <><div className="tt-card-hand">{names.map((n,i)=><span className={'tt-card '+(i<2&&p>i?'tt-picked':'')} key={n}>{n}</span>)}</div>
    <div className="tt-tray">{cards.map((_,i)=><div key={i} className="tt-slot"><small>{ordered?roles[i]:'Group member'}</small></div>)}
    {cards.map((n,i)=><b key={n} className={'tt-dealt '+(p<=i?'tt-hidden':'')} style={{left:(p>=3?1-i:i)*50+'%'}}>{n}</b>)}</div></>;
}
function Seating({names,from,move,layout,p}) {
  const circle=layout==='circle',n=names.length,start=names.indexOf(from),simple=Math.abs(move)===1;
  const distance=p<(simple?2:3)?0:Math.abs(move);
  const point=i=>circle?[150+102*Math.sin(i*2*Math.PI/n),120-85*Math.cos(i*2*Math.PI/n)]:[26+i*248/(n-1),82];
  const path=Array.from({length:Math.abs(move)+1},(_,k)=>point((start+n+Math.sign(move)*k)%n));
  const route=path.map(([x,y],i)=>{
    if(i===0) return `M${x} ${y-2}`;
    return circle ? `A102 85 0 0 ${move>0?1:0} ${x} ${y-2}` : `L${x} ${y-2}`;
  }).join(' ');
  return <svg viewBox={circle?'0 0 300 240':'0 0 300 141'} role="img" aria-label={circle?'Named seats around a round table':'Named seats in a row'}>
    {circle&&<><ellipse cx="150" cy="127" rx="77" ry="60" fill="#624632"/><ellipse cx="150" cy="121" rx="77" ry="60" fill="#ac7952" stroke="#d9b18b"/><path d="M91 101q60 -24 118 0m-126 35q66 -19 134 -3" fill="none" stroke="#986744"/></>}
    {names.map((name,i)=>{
      const [x,y]=point(i),k=((i-start)*Math.sign(move)+n)%n;
      return <g key={name} transform={`translate(${x} ${y})`}>
        <rect x="-11" y="-5" width="22" height="18" rx="5" fill="#5a4334"/>
        <rect x="-12" y="-10" width="24" height="16" rx="5" className={p>=1&&k<=distance?'tt-seat chosen':'tt-seat'}/>
        <text y={circle||i%2===0?28:-18} textAnchor="middle" className="tt-name">{name}</text></g>;})}
    <path d={route} pathLength="1" strokeDasharray="1" strokeDashoffset={distance?0:1} fill="none" stroke="#f5be66" strokeWidth="2.5" className="tt-route"/>
  </svg>;
}
function Venn({names,first,second,both,p}) {
  return <svg viewBox="0 0 320 165" role="img" aria-label="Two overlapping groups">
    <circle cx="119" cy="94" r="60" fill="#428dba" fillOpacity=".5" stroke="#67b7e7"/><circle cx="201" cy="94" r="60" fill="#159888" fillOpacity=".5" stroke="#5ecebe"/>
    {[names[0]+' · '+first,names[1]+' · '+second].map((label,i)=><text key={i} x={i?240:80} y="22" textAnchor="middle">{label}</text>)}
    {[first-both,both,second-both].map((v,i)=><text key={i} x={[104,160,216][i]} y="99" textAnchor="middle" className={'tt-reveal '+(p<[2,1,3][i]?'tt-hidden':'')}>{v}</text>)}</svg>;
}
const diagrams={coins:Coins,pairs:Pairs,seating:Seating,venn:Venn};
export const tabletopNames={coins:'Probability tree',pairs:'Permutations & combinations',seating:'Seating arrangements',venn:'Venn diagram'};
export default function TabletopScene({data,phase,explore}) {
  const [selected,setSelected]=useState(phase);
  const Diagram=diagrams[data.kind];
  return <div className="tt-stage"><div className="tt-surface"><Diagram {...data} p={explore?selected:phase}/></div>
    {explore&&<label>Inspect the deductions <input type="range" aria-label="Deduction step" min="0" max={phase} value={selected} onChange={e=>setSelected(+e.target.value)}/><output>Step {selected+1}</output></label>}</div>;
}
