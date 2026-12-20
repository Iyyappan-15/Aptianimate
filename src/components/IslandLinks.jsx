import { useCallback, useEffect, useRef, useState } from 'react';
import { readNotebook, notebookKey } from '../services/mistakes';
import { countQuestionBookmarks } from '../repositories/questionBookmarkRepository';
import './IslandLinks.css';

const paths = {
  topics:'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3ZM12 6v15',
  tests:'M8 4H5v17h14V4h-3M8 3h8v4H8ZM8 13l3 3 5-6',
  code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  voice:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4',
  battle:'M13 2 4 14h7l-1 8 10-13h-8Z',
  rank:'M3 21v-9h6v9M9 21V4h6v17M15 21V9h6v12H3',
  day:'M3 5h18v16H3ZM8 3v4M16 3v4M3 10h18M9 15l2 2 4-4',
  chart:'M3 3v18h18M7 15l5-6 3 3 6-7',
  notes:'M5 3h15v18H5ZM3 8h4M3 15h4M11 8h5M11 12h4',
  saved:'M6 3h12v18l-6-4-6 4Z',
  flame:'M12 2c1 6-6 7-4 12-2-1-2-3-2-3-6 13 16 15 13 1-1-4-4-7-7-10Z',
  down:'M6 9l6 6 6-6',
};
function Icon({name}) {
  return <svg aria-hidden="true" width={name==='down'?14:19} height={name==='down'?14:19}
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function useRevision(owner) {
  const current = useCallback(() => {
    const cards = readNotebook(owner);
    return { total:cards.length, due:cards.filter(c=>c.stage<4 && c.due<=Date.now()).length };
  },[owner]);
  const [stats,setStats] = useState(current);
  useEffect(()=>{
    const refresh = e => {
      if (!e?.key || e.key===notebookKey(owner)) setStats(current());
    };
    const timer = setInterval(refresh,60000);
    window.addEventListener('storage',refresh);
    window.addEventListener('notebook-change',refresh);
    return ()=>{
      clearInterval(timer);
      window.removeEventListener('storage',refresh);
      window.removeEventListener('notebook-change',refresh);
    };
  },[owner,current]);
  return stats;
}

export default function IslandLinks({route,navigate,user,streak,codingEnabled,mobile,setMobile}) {
  const root = useRef(null);
  const [open,setOpen] = useState('');
  const [coding,setCoding] = useState(false);
  const [saved,setSaved] = useState(null);
  const {total,due} = useRevision(user?.id);
  const signedId = !user?.is_anonymous && user?.id;
  useEffect(()=>{
    if(open!=='Progress' || !signedId) return;
    let cancelled=false;
    countQuestionBookmarks(signedId).then(n=>{if(!cancelled)setSaved(n);});
    return ()=>{cancelled=true;};
  },[open,signedId]);

  useEffect(()=>{
    const nav=root.current.closest('nav');
    const toggle=nav.querySelector('.mobile-menu-toggle');
    const compact=window.matchMedia('(max-width:1100px)');
    const reset=()=>{setOpen('');setMobile(false);};
    const outside=e=>{
      if(!nav.contains(e.target)) reset();
      else if(!root.current.contains(e.target) ||
        (e.type==='focusin' && e.target.closest('.is-group')?.querySelector('[data-group]')?.dataset.group!==open)) setOpen('');
    };
    const escape=e=>{
      if(e.key!=='Escape')return;
      if(open){
        nav.querySelector('[data-group="'+open+'"]').focus();
        setOpen('');
      }else if(mobile){setMobile(false);toggle.focus();}
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('focusin',outside);
    document.addEventListener('keydown',escape);
    compact.addEventListener('change',reset);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('focusin',outside);
      document.removeEventListener('keydown',escape);
      compact.removeEventListener('change',reset);
    };
  },[mobile,open,setMobile]);

  function go(path){setOpen('');setMobile(false);navigate(path);}
  function direct(name,path,active){
    return <button className={'nav-link'+(active?' active':'')} aria-current={active?'page':undefined} onClick={()=>go(path)}>{name}</button>;
  }
  function group(name,active,entries){
    const expanded=open===name;
    return <div className="is-group">
      <button className={'nav-link'+(active?' active':'')} data-group={name} aria-expanded={expanded}
        aria-controls={'links-'+name} onClick={()=>{setCoding(false);setOpen(expanded?'':name);}}>
        {name}{name==='Progress' && due>0 && <span className="is-due" aria-label={due+' reviews due'} role="img"/>}<Icon name="down"/>
      </button>
      <div id={'links-'+name} hidden={!expanded} className="is-dropdown">
        {entries.filter(Boolean).map(([icon,title,hint,path,count])=>
          <div key={title}>
            <button className="is-entry" aria-current={path===route?'page':undefined}
              aria-expanded={path?undefined:coding} onClick={()=>path?go(path):setCoding(!coding)}>
              <span className={'is-symbol is-'+icon}><Icon name={icon}/></span>
              <span>{title}<small>{hint}</small></span>
              {count!=null && <b>{count}</b>}{!path && <Icon name="down"/>}
            </button>
            {!path && coding && <div className="is-companies">
              {Object.entries({TCS:'tcs-ninja-mock',Hexaware:'hexaware-mock',Infosys:'infosys-mock'}).map(([company,url])=>
                <button key={url} onClick={()=>go(url)}>{company}</button>)}
            </div>}
          </div>)}
      </div>
    </div>;
  }
  return <div className="is-links" ref={root}>
    {direct('Home','',route==='')}
    {group('Practice',/^(topics|topic\/|category\/|mock-|tcs-|infosys-|hexaware-|resume-interview|interview-topic|govt-)/.test(route),[
      ['topics','Aptitude Topics','Explore the placement syllabus','topics'],
      ['tests','Mock Tests','Timed assessments by company','mock-tests'],
      codingEnabled && ['code','Coding Practice','Choose a company'],
      ['voice','Resume Interview','Practise with your resume','resume-interview']
    ])}
    {direct('Ask AI','ask',route.startsWith('ask'))}
    {group('Compete',/^(battle|leaderboard|daily-challenge)/.test(route),[
      ['battle','AI Battle','Start a head-to-head match','battle'],
      ['rank','Leaderboard','See the latest rankings','leaderboard'],
      ['day','Daily Challenge','Try today’s questions','daily-challenge']
    ])}
    {group('Progress',['progress','mistakes','saved'].includes(route),[
      ['chart','Progress Dashboard','Track your performance','progress'],
      ['notes','Mistake Notebook',due?due+' due for review':'Revisit missed questions','mistakes',total],
      ['saved','Saved Questions',signedId?'Open your bookmarks':'Sign in to see bookmarks','saved',saved],
      ['flame','Learning Streak',streak+' day'+(streak===1?'':'s')+' · View rankings','leaderboard']
    ])}
  </div>;
}
