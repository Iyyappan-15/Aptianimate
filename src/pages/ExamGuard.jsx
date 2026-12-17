import {useEffect, useRef, useState} from 'react';

import {enterExam} from '../services/hexawareCoding';

const reasons={
  away:'You left fullscreen or switched away from the exam.',
  copy:'Copying is disabled during exams.',
  cut:'Cutting to the clipboard is disabled during exams.',
  paste:'Pasting is disabled during exams.',
  drop:'Dropping content into the editor is disabled.',
  shortcut:'Developer tool shortcuts are restricted during exams.'
};

export default function ExamGuard({token, warnings, expired, report, onCancel, onBlock}){
  const dialog=useRef(null);
  const callbacks=useRef({});
  const [notice,setNotice]=useState(null);
  const [error,setError]=useState('');
  const [recorded,setCount]=useState(warnings);
  const count=Math.max(warnings,recorded);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{callbacks.current={report,onCancel};});
  useEffect(()=>{
    document.body.classList.add('coding-exam');
    const controller=new AbortController();
    const {signal}=controller;
    const key='exam-event:'+token;
    let retry;
    function pause(reason){
      onBlock(true);
      setNotice(reason);
      if(!dialog.current.open)dialog.current.showModal();
    }
    async function sync(event){
      setSaving(true);
      try{
        const status=await callbacks.current.report(event,signal);
        if(signal.aborted)return;
        try{localStorage.removeItem(key);}catch{ /* storage unavailable */ }
        setCount(status.warnings);
        setSaving(false);
        setError('');
        if(status.cancelled)callbacks.current.onCancel();
      }catch{
        if(signal.aborted)return;
        setError('Saving your warning. Check your connection. We’ll retry automatically.');
        retry=setTimeout(()=>sync(event),5000);
      }
    }
    function incident(kind){
      if(dialog.current.open)return;
      pause(reasons[kind]);
      const event={kind,eventId:crypto.randomUUID()};
      try{localStorage.setItem(key,JSON.stringify(event));}catch{ /* retry in memory */ }
      void sync(event);
    }
    function handle(e){
      if(e.type==='fullscreenchange'||e.type==='visibilitychange'){
        if(document.hidden || document.fullscreenElement!==document.documentElement)incident('away');
        return;
      }
      let kind=e.type;
      if(kind==='keydown'){
        const k=e.key.toLowerCase();
        const dev=k==='f12'||((e.ctrlKey||e.metaKey)&&(e.shiftKey||e.altKey)&&['i','j','c'].includes(k));
        if((e.ctrlKey||e.metaKey)&&k==='k'){e.preventDefault();return;}
        if(!dev)return;
        kind='shortcut';
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if(!e.repeat && kind!=='contextmenu')incident(kind);
    }
    let pending;
    try{pending=JSON.parse(localStorage.getItem(key));}catch{ /* no stored event */ }
    if(pending){pause(reasons[pending.kind]);void sync(pending);}
    else if(!document.fullscreenElement)pause('Return to fullscreen to resume. The timer continues.');
    for(const name of ['fullscreenchange','visibilitychange','copy','cut','paste','drop','contextmenu','keydown']){
      document.addEventListener(name,handle,{capture:true,signal});
    }
    return ()=>{
      controller.abort();
      clearTimeout(retry);
      document.body.classList.remove('coding-exam');
      onBlock(false);
    };
  },[token,onBlock]);
  useEffect(()=>{
    if(expired&&!saving)onBlock(false);
  },[expired,saving,onBlock]);
  async function resume(){
    try{
      await enterExam();
      setError('');
      dialog.current.close();
      onBlock(false);
      setNotice(null);
    }catch{setError('Allow fullscreen in your browser to continue.');}
  }
  return <dialog ref={dialog} className="exam-alert" aria-labelledby="warning-title"
    onCancel={e=>e.preventDefault()}>
    <small>Exam mode · Timer running</small>
    <h2 id="warning-title">{saving?'Saving warning…':count?'Warning '+count+' of 3':'Resume exam'}</h2>
    <p>{notice}</p>
    <p>{count>=3?'The next violation ends your exam.':'A fourth violation cancels this attempt.'}</p>
    {error&&<p role="alert">{error}</p>}
    <button disabled={saving} className="hx-primary" onClick={resume}>Continue in fullscreen</button>
  </dialog>;
}
