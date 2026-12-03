import { useId } from 'react';

function dialPoint(degrees, radius) {
  const angle = degrees * Math.PI / 180;
  return [100 + radius * Math.sin(angle), 100 - radius * Math.cos(angle)];
}

export default function AnalogClock({hour, minute, showAngle=true}) {
  const id = useId();
  const hourAngle = (hour % 12) * 30 + minute / 2;
  const minuteAngle = minute * 6;
  const sweep = (minuteAngle - hourAngle + 540) % 360 - 180;
  const start = dialPoint(hourAngle, 45), end = dialPoint(minuteAngle, 45);
  return <svg viewBox="0 0 200 200" role="img" aria-label={`Analog clock at ${hour}:${String(minute).padStart(2,'0')}`}
    style={{display:'block',width:'min(100%, 260px)',margin:'auto'}}>
    <defs>
      <radialGradient id={id}><stop offset=".76" stopColor="#fff"/><stop offset="1" stopColor="#d9e2ec"/></radialGradient>
    </defs>
    <circle cx="100" cy="100" r="95" fill="#344458" stroke="#172434" strokeWidth="2"/>
    <circle cx="100" cy="100" r="89" fill={`url(#${id})`} stroke="#8a9aab" strokeWidth="2"/>
    {Array.from({length:60},(_,i)=><line key={i} x1="100" y1="12" x2="100" y2={i%5?17:22} stroke={i%5?'#94a3b8':'#1b2d42'} strokeWidth={i%5?1:2.5} transform={`rotate(${i*6} 100 100)`}/>)}
    {Array.from({length:12},(_,i)=>{const [x,y]=dialPoint(i*30,70);return <text key={i} x={x} y={y} dominantBaseline="central" textAnchor="middle" fontSize="12" fontWeight="700" fill="#142a42">{i||12}</text>;})}
    {showAngle && sweep!==0 && <path d={`M100 100L${start.join(' ')}A45 45 0 0 ${sweep>0?1:0} ${end.join(' ')}Z`} fill="#b9e6de" stroke="#07867b"/>}
    <path data-hand="hour" d="M96 103L97.5 49L100 43L102.5 49L104 103Z" fill="#202e3c" transform={`rotate(${hourAngle} 100 100)`}/>
    <path data-hand="minute" d="M98 108L98.6 23L100 18L101.4 23L102 108Z" fill="#1e4dc2" transform={`rotate(${minuteAngle} 100 100)`}/>
    <circle cx="100" cy="100" r="7" fill="#26374b"/><circle cx="100" cy="100" r="4.6" fill="#f5ac2b"/><circle cx="99" cy="99" r="1.5" fill="#fff4c3"/>
  </svg>;
}
