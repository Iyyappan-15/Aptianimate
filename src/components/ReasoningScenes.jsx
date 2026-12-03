import { useState } from 'react';
import './ReasoningScenes.css';

const compass = ['up','right','down','left'];
function Tile({children, active=false, hidden=false}) {
  return <span className={'reason-tile' + (active?' active':'') + (hidden?' concealed':'')}>{children}</span>;
}
function Arrow({direction}) {
  return <svg className="reason-arrow" viewBox="0 0 40 40" aria-label={direction} role="img"><path style={{transform:'rotate('+compass.indexOf(direction)*90+'deg)'}} d="M17 34V15h-7L20 4l10 11h-7v19z" fill="currentColor"/></svg>;
}
function Series({terms,p}) {
  const gaps=terms.slice(1).map((n,i)=>n-terms[i]);
  const next=gaps.at(-1)+gaps[1]-gaps[0];
  return <div className="reason-strip">{[...terms,terms.at(-1)+next].map((n,i)=><div key={i}>
    <Tile active={i===terms.length&&p>=4}>{i===terms.length&&p<4?'?':n}</Tile>
    <small className={!i||p<(i===1?1:i===terms.length?3:2)?'concealed':''}>{i?'Δ '+(gaps[i-1]??next):'Start'}</small></div>)}</div>;
}
function Code({word,offset,p}) {
  return <div className="reason-strip">{[...word].map((c,i)=><div key={i}><Tile>{c}</Tile>
    <small className={p<1?'concealed':''}>↓ {offset>0?'+':''}{offset}</small>
    <Tile hidden={p<(i?3:2)} active>{String.fromCharCode(65+(c.charCodeAt(0)-65+offset+26)%26)}</Tile></div>)}</div>;
}
function Rank({left,total,p}) {
  const positions=Array.from(new Set([1,2,left-1,left,left+1,total-1,total].filter(n=>n>=1&&n<=total))).sort((a,b)=>a-b);
  return <><div className="reason-strip">{positions.map((n,i)=><div key={n}>{i>0&&n-positions[i-1]>1?'… ':''}<Tile active={p>=1&&n===left}>{n}</Tile></div>)}</div>
    <output>{p===0?'Count from the left →':p===1?'Marked position '+left:p===2?(total-left)+' people to the right':'← Rank from right: '+(total-left+1)}</output></>;
}
function Grid({people,items,p}) {
  const stages=[[1,2,2],[2,3,4],[2,6,5]];
  return <table className="reason-grid"><thead><tr><td/>{items.map(x=><th key={x}>{x}</th>)}</tr></thead>
    <tbody>{people.map((x,i)=><tr key={x}><th>{x}</th>{items.map((item,j)=>{
      const yes=[0,2,1][i]===j,known=p>=stages[i][j];
      return <td key={item} className={known?(yes?'match':'excluded'):''} aria-label={known?(yes?'Match':'Eliminated'):'Possible'}>{known?(yes?'✓':'×'):'·'}</td>;
    })}</tr>)}</tbody></table>;
}
function Mirror({axis,direction,p}) {
  const vertical=axis==='vertical';
  const target=compass[((vertical?0:2)-compass.indexOf(direction)+4)%4];
  return <div className={'reason-reflect '+(vertical?'vertical':'horizontal')}><Tile><Arrow direction={direction}/></Tile>
    <i className={p<1?'concealed':''}/><Tile active hidden={p<2}><Arrow direction={target}/></Tile></div>;
}
function Figure({sequence,p}) {
  const indexes=sequence.map(x=>compass.indexOf(x));
  const turn=(indexes[1]-indexes[0]+4)%4, last=indexes.at(-1);
  return <div className="reason-strip">{[...sequence,compass[(last+turn)%4]].map((dir,i)=><div key={i}>
    <Tile active={i===sequence.length&&p>=3}>{i===sequence.length&&p<3?'?':<Arrow direction={i===sequence.length&&p===3?sequence.at(-1):dir}/>}</Tile>
    <small className={!i||p<(i===1?1:i===sequence.length?3:2)?'concealed':''}>{turn===3?'↶ 90°':turn===1?'↷ 90°':'↻ 180°'}</small></div>)}</div>;
}
// Orient the requested face toward the viewer before turning the whole die.
const dieFaces = [
  {x:0,y:0,pips:[4]}, {x:0,y:90,pips:[0,8]}, {x:90,y:0,pips:[0,4,8]},
  {x:-90,y:0,pips:[0,2,6,8]}, {x:0,y:-90,pips:[0,2,4,6,8]}, {x:0,y:180,pips:[0,2,3,5,6,8]}
];
function Cube({face,p}) {
  const start=dieFaces[face-1];
  const description=[`Start with face ${face}`, 'Quarter turn · adjacent face', `Half turn · opposite face ${7-face}`][p];
  return <div className="die-view">
    <div className="die-table" role="img" aria-label={description}>
      <div className="die-camera"><div className="die-turn" style={{transform:`rotateY(${p*90}deg)`}}>
        <div className="die-body" style={{transform:`rotateY(${-start.y}deg) rotateX(${-start.x}deg)`}}>
          {dieFaces.map(({x,y,pips},i)=><div key={i} data-die-face={i+1} className="die-face" style={{transform:`rotateX(${x}deg) rotateY(${y}deg) translateZ(var(--die-half))`}}>
            {pips.map(cell=><span key={cell} className="die-pip" style={{gridArea:`${1+Math.floor(cell/3)} / ${1+cell%3}`}}/>)}
          </div>)}
        </div>
      </div></div>
    </div>
    <output>{description}</output>
  </div>;
}
const diagrams={series:Series,code:Code,rank:Rank,grid:Grid,mirror:Mirror,figure:Figure,cube:Cube};
export const reasoningNames={series:'Number series',code:'Coding & decoding',rank:'Ranking & ordering',grid:'Logical puzzle grid',mirror:'Mirror & water images',figure:'Figure patterns',cube:'Cube & dice'};
export default function ReasoningScene({data,phase,explore}) {
  const [selected,setSelected]=useState(phase);
  const Diagram=diagrams[data.kind];
  return <div className="reason-stage"><Diagram {...data} p={explore?selected:phase}/>
    {explore&&<label>Inspect the deductions <input aria-label="Deduction step" type="range" min="0" max={phase} value={selected} onChange={e=>setSelected(Number(e.target.value))}/><output>Step {selected+1}</output></label>}</div>;
}
