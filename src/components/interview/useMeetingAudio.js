import {useEffect,useRef,useState} from 'react';

export default function useMeetingAudio(){
  const [state,setState]=useState('Ready'),[message,setMessage]=useState(''),[level,setLevel]=useState(0);
  const resources=useRef({}), epoch=useRef(0);
  const [voices,setVoices]=useState([]),[voiceURI,setVoiceURI]=useState(()=>localStorage.getItem('meeting-voice')||'');
  useEffect(()=>{
    const synth=window.speechSynthesis;
    const rank=v=>(/natural|neural|enhanced|premium/i.test(v.name)?8:0)+(/Aria|Jenny|Samantha|Sonia|Zira|Google UK English Female/i.test(v.name)?4:0)+(v.lang===navigator.language?1:0);
    const refresh=()=>setVoices((synth?.getVoices?.()||[]).filter(v=>/^en/i.test(v.lang)).sort((a,b)=>rank(b)-rank(a)));
    refresh();synth?.addEventListener?.('voiceschanged',refresh);
    return ()=>synth?.removeEventListener?.('voiceschanged',refresh);
  },[]);
  function selectVoice(uri){setVoiceURI(uri);localStorage.setItem('meeting-voice',uri);}
  function stop(){
    epoch.current++;
    const r=resources.current;
    clearTimeout(r.startTimer);
    if(r.rec){r.rec.onresult=null;r.rec.onend=null;r.rec.onerror=null;r.rec.abort();}
    if(r.speech){r.speech.onend=null;r.speech.onerror=null;window.speechSynthesis?.cancel();}
    r.stream?.getTracks().forEach(t=>t.stop());
    if(r.ctx) void r.ctx.close().catch(()=>{});
    cancelAnimationFrame(r.frame);resources.current={};
    setState('Ready');setLevel(0);
  }
  useEffect(()=>()=>stop(),[]);
  function speak(text,onEnd,onUnavailable){
    stop();setMessage('');
    const ticket=epoch.current;
    const failed=()=>{
      if(ticket!==epoch.current)return;
      stop();setMessage('Audio playback is unavailable. Replay the question or continue after reading it.');
      onUnavailable?.();
    };
    if(!window.speechSynthesis || !window.SpeechSynthesisUtterance){failed();return;}
    const speech=new SpeechSynthesisUtterance(text);
    const voice=voices.find(v=>v.voiceURI===voiceURI)||voices[0];
    if(voice)speech.voice=voice;
    speech.lang=voice?.lang||'en-US';speech.pitch=1.08;speech.rate=0.97;
    resources.current.speech=speech;
    resources.current.startTimer=setTimeout(failed,5000);
    speech.onstart=()=>{if(ticket===epoch.current){clearTimeout(resources.current.startTimer);setState('Speaking');}};
    speech.onend=()=>{if(ticket===epoch.current){clearTimeout(resources.current.startTimer);setState('Ready');onEnd?.();}};
    speech.onerror=failed;
    try{window.speechSynthesis.speak(speech);}catch{failed();}
  }
  async function listen(onText,{onReady,onActivity,onFailure}={}){
    stop();setMessage('');
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Recognition){setMessage('Speech transcription is unavailable in this browser. Continue by typing.');onFailure?.();return;}
    const ticket=epoch.current;
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(ticket!==epoch.current){stream.getTracks().forEach(t=>t.stop());return;}
      const r=resources.current;r.stream=stream;
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(Audio){
        const ctx=new Audio();r.ctx=ctx;
        const analyser=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(analyser);
        const samples=new Uint8Array(analyser.fftSize);
        const draw=()=>{analyser.getByteTimeDomainData(samples);let sum=0;for(const v of samples)sum+=(v-128)**2;
          const level=Math.min(100,Math.sqrt(sum/samples.length)*5);
          if(r.speaking && level>5 && Date.now()-(r.lastVoice||0)>400){
            r.lastVoice=Date.now();onActivity?.();
          }
          setLevel(level);r.frame=requestAnimationFrame(draw);};draw();
      }
      const rec=new Recognition();r.rec=rec;rec.lang=/^en/i.test(navigator.language)?navigator.language:'en-US';rec.continuous=true;rec.interimResults=true;
      let previous='',segment='',started=false;
      rec.onstart=()=>{if(ticket===epoch.current){setState('Listening');if(!started)onReady?.();started=true;}};
      rec.onspeechstart=()=>{r.speaking=true;onActivity?.();};
      rec.onspeechend=()=>{r.speaking=false;onActivity?.();};
      rec.onresult=e=>{segment=Array.from(e.results,result=>result[0].transcript.trim()).filter(Boolean).join(' ');onText([previous,segment].filter(Boolean).join(' '));};
      rec.onerror=e=>{if(e.error==='no-speech')return;stop();onFailure?.();setMessage('Microphone or transcription unavailable. Check permission, retry, or type.');};
      rec.onend=()=>{if(ticket!==epoch.current)return;previous=[previous,segment].filter(Boolean).join(' ');segment='';r.speaking=false;try{rec.start();}catch{stop();onFailure?.();setMessage('Dictation paused. Retry the microphone or continue typing.');}};rec.start();
    }catch{if(ticket===epoch.current){stop();onFailure?.();setMessage('Could not open the microphone. Check browser permission or continue by typing.');}}
  }
  return {voices,voiceURI,selectVoice,state,message,level,stop,speak,listen};
}
