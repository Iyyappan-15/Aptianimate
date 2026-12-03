import { useState } from 'react';
import './WorkedScene.css';
import { Ratio, NumberLine, Growth, Balance, Work, Mixture, Average } from './ArithmeticScenes';
import TabletopScene, { tabletopNames } from './TabletopScenes';
import ReasoningScene, { reasoningNames } from './ReasoningScenes';
import { Clock, Calendar } from './MotionLessons';

const formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const format = value => formatter.format(value);
const names = { ...tabletopNames, ...reasoningNames, clock:"Clock angles", calendar:"Calendar", ratio:'Ratio blocks', line:'Number line', growth:'Growth timeline', balance:'Balance scale', work:'Work efficiency', mixture:'Mixture & alligation', average:'Average & distribution', percentage: 'Percentage change', share: 'Percentage of a whole', tank: 'Pipes & cisterns', family: 'Family tree' };

function HundredGrid({ rate }) {
  return <div className="ws-grid" role="img" aria-label={`${format(rate)} of 100 squares shaded`}>
    {Array.from({length:100}, (_,i) => <i key={i} style={{'--row':Math.floor(i/10)}}><b style={{
      transform:`scaleX(${Math.max(0,Math.min(1,rate-i))})`
    }} /></i>)}
  </div>;
}

function Share({ data, phase, explore }) {
  const original = data.target === 'part' ? data.percent : data.part / data.whole * 100;
  const [rate,setRate] = useState(original);
  const shown = explore ? rate : original;
  return <>
    <div className="ws-share"><HundredGrid rate={phase === 0 ? 0 : shown}/>
      <div><b>100 squares = {format(data.whole)}</b><p>1 square = {format(data.whole/100)}</p>
      {phase > 0 && <strong>{format(shown)}% shaded</strong>}</div></div>
    {phase >= 2 && <output>Shaded amount <strong>{format(data.whole * shown / 100)}</strong></output>}
    {explore && <label>Shaded percentage · {format(rate)}%<input type="range" min="0" max="100" step=".1" value={rate} onChange={e=>setRate(Number(e.target.value))}/></label>}
  </>;
}

function Percentage({ data, phase, explore, showBase }) {
  const [lastRate, setLastRate] = useState(data.rates.at(-1));
  const rates = [...data.rates.slice(0, -1), explore ? lastRate : data.rates.at(-1)];
  const values = [data.initial];
  for (const rate of rates) values.push(values.at(-1) * (1 + rate / 100));
  const max = Math.max(...values);
  const baseRate = Math.abs(rates[Math.min(phase,rates.length-1)]);
  const baseVisible = showBase && baseRate <= 100;
  return <>
    <div className="ws-bars">{values.map((value, i) =>
      <div className="ws-bar-row" key={i} aria-hidden={i > phase} data-revealed={i <= phase}>
        <div><span>{i ? `Change ${i} · ${rates[i-1] > 0 ? '+' : ''}${rates[i-1]}%` : 'Original'}</span><b>{data.currency}{format(value)}</b></div>
        <div className="ws-track">
          <i style={{ width: (100 * value / max) + '%' }} />
          {i > 0 && <span className={value < values[i-1] ? 'ws-loss' : 'ws-gain'} style={{
            left: (100 * Math.min(value, values[i-1]) / max) + '%',
            width: (100 * Math.abs(value - values[i-1]) / max) + '%',
          }} />}
          <em style={{ left: (100 * data.initial / max) + '%' }} />
        </div>
      </div>)}</div>
    {rates.length > 1 && <div className="ws-base-reveal" data-open={Boolean(baseVisible)} aria-hidden={!baseVisible}><div>
      <div className="ws-base"><HundredGrid rate={baseVisible ? baseRate : 0}/>
        <span>100 squares = {data.currency}{format(values[Math.min(phase,values.length-1)])}<br/>
          <b>{format(baseRate)} squares = {data.currency}{format(baseRate * values[Math.min(phase,values.length-1)] / 100)}</b></span></div>
    </div></div>}
    {phase >= values.length && <output>Overall change <strong>{format((values.at(-1) / data.initial - 1) * 100)}%</strong></output>}
    {explore && <label>Final rate · {lastRate}%<input type="range" min="-100" max={Math.max(100, data.rates.at(-1))} step="any" value={lastRate} onChange={e => setLastRate(Math.round(Number(e.target.value) * 100) / 100)} /></label>}
  </>;
}

function Tank({ data, phase, explore }) {
  const [outlet, setOutlet] = useState(true);
  const [position, setPosition] = useState(100);
  const inlet = phase >= 0;
  const open = data.drainHours != null && phase > 0 && (!explore || outlet);
  const net = 1 / data.fillHours - (open ? 1 / data.drainHours : 0);
  const horizon = net > 0 ? 1 / net : data.fillHours;
  const endTime = data.target === 'level' ? data.hours : horizon;
  const hours = explore ? position / 100 * endTime : phase === 3 ? endTime : phase === 2 ? Math.min(1,horizon) : 0;
  const fill = Math.min(100, Math.max(0, net * hours * 100));
  return <>
    <svg className="ws-tank" viewBox="0 0 320 150" role="img" aria-label={`Tank ${format(fill)} percent full`}>
      <path d="M20 18 H87 V39" fill="none" stroke="var(--ws-teal)" strokeWidth="8" />
      <path className="ws-stream" opacity={inlet ? 1 : 0} d="M87 39 V126" stroke="var(--ws-teal)" strokeDasharray="4 5"/>
      <rect x="66" y={128-fill*.9} width="175" height={fill*.9} fill="#40b8c7" opacity=".7" />
      <path d="M65 33 V129 H242 V33" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M243 116 H280 V138" fill="none" stroke={open ? 'var(--ws-orange)' : 'var(--border)'} strokeWidth="8" />
      <text x="152" y="84" textAnchor="middle" fill="currentColor" fontSize="22">{format(fill)}%</text>
    </svg>
    <div className="ws-readings"><span>Inlet <b>{inlet ? `+1/${data.fillHours} per hour` : 'Closed'}</b></span><span>Outlet <b>{open ? `−1/${data.drainHours} per hour` : 'Closed'}</b></span></div>
    {phase >= 2 && <output>After {format(hours)} h <strong>{phase === 2 ? `${format(fill)}% full` : net > 0 ? `Full in ${format(horizon)} h` : 'Never fills'}</strong></output>}
    {explore && <>{data.drainHours != null && <label><input type="checkbox" checked={outlet} onChange={e => setOutlet(e.target.checked)} /> Outlet open</label>}
      <label>Elapsed time · {format(hours)} hours<input type="range" value={position} onChange={e => setPosition(Number(e.target.value))} /></label></>}
  </>;
}

function Family({ data, phase, explore }) {
  const [selected, setSelected] = useState(0);
  return <>
    <div className="ws-family">{data.people.map((person, i) =>
      <div key={person}>
        {i > 0 && <div className={'ws-link ' + (phase >= i ? 'known' : '')}><span>{phase >= i ? data.roles[i-1] + ' of' : 'Relationship unknown'}</span></div>}
        {explore ? <button aria-pressed={selected === i} onClick={() => setSelected(i)}>{person}</button> : <b>{person}</b>}
      </div>)}</div>
    {explore && <output>{selected < data.roles.length ? `${data.people[selected]} is the ${data.roles[selected]} of ${data.people[selected+1]}.` : `${data.people[selected]} is the child of ${data.people[selected-1]}.`}</output>}
  </>;
}

export default function WorkedScene({ data, phase, caption, showBase, final }) {
  const [explore, setExplore] = useState(false);
  if (explore && !final) setExplore(false);
  const scenes = { clock:Clock, calendar:Calendar, ratio:Ratio, line:NumberLine, growth:Growth, balance:Balance, work:Work, mixture:Mixture, average:Average, percentage: Percentage, share: Share, tank: Tank, family: Family };
  const Scene = Object.hasOwn(tabletopNames,data.kind) ? TabletopScene : Object.hasOwn(reasoningNames,data.kind) ? ReasoningScene : scenes[data.kind];
  if (!Scene) return caption ? <p>{caption}</p> : null;
  const title = names[data.kind];
  return <section className="worked-scene" aria-label={title}>
    <header><h3>{title}</h3><span>{explore ? 'Explore' : 'Worked example'}</span></header>
    <Scene key={String(explore)} data={data} phase={phase} explore={explore} showBase={showBase} />
    {caption && !explore && <div className="ws-calculation" key={caption}>{caption}</div>}
    {final && <button className="ws-toggle" onClick={() => setExplore(!explore)}>{explore ? 'Reset to worked example' : 'Explore this example'}</button>}
  </section>;
}
