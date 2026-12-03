import { useState } from 'react';
import AnalogClock from './AnalogClock';
import './MotionLessons.css';

export function Clock({data,phase,explore}) {
  const [minute,setMinute]=useState(data.minute);
  const h=data.hour%12*30+minute/2, m=minute*6;
  const angle=Math.abs((m-h+540)%360-180);
  return <>
    <AnalogClock hour={data.hour} minute={minute} showAngle={phase>=2}/>
    <output>{data.hour}:{String(minute).padStart(2,'0')} <b>{phase===0?'Short hand: hour · Long hand: minute':phase===1?`Minute hand ${m}°`:!explore&&data.minute!==0&&phase===2?`Hour hand ${h}°`:`Smaller angle ${angle}°`}</b></output>
    {explore&&<label>Minutes · {minute}<input type="range" aria-label="Minutes" min="0" max="59" value={minute} onChange={e=>setMinute(Number(e.target.value))}/></label>}
  </>;
}
const week=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export function Calendar({data,phase,explore}) {
  const [offset,setOffset]=useState(data.days??0);
  const day=new Date(Date.parse(data.date+'T00:00:00Z')+offset*86400000);
  if (phase<6 && !explore) return <div className="ml-method">
    <b>Weekday calculation · {data.date}</b>
    <p>Completed years + leap days + days in completed months + day of month</p>
    <div aria-label="Remainder to weekday">{week.map((name,i)=><span key={name}><strong>{i}</strong>{name}</span>)}</div>
  </div>;
  const y=day.getUTCFullYear(),m=day.getUTCMonth(),d=day.getUTCDate();
  const first=new Date(Date.UTC(y,m,1)).getUTCDay(),count=new Date(Date.UTC(y,m+1,0)).getUTCDate();
  return <>
    <div className="ml-calendar"><b>{day.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</b>
      <div>{week.map(n=><small key={n}>{n}</small>)}{Array.from({length:first+count},(_,i)=><span key={i} aria-current={i-first+1===d?'date':undefined}>{i>=first?i-first+1:''}</span>)}</div></div>
    <output>{day.toISOString().slice(0,10)} <b>{day.toLocaleDateString('en-US',{weekday:'long',timeZone:'UTC'})}</b></output>
    {explore&&<label>Days from start · {offset}<input type="range" aria-label="Days from start" value={offset} min={Math.min(-7,data.days??0)} max={Math.max(7,data.days??0)} onChange={e=>setOffset(Number(e.target.value))}/></label>}
  </>;
}
