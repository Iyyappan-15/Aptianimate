import {useEffect,useRef} from 'react';
import lottie from 'lottie-web/build/player/lottie_light';

export default function MeetingRobot({state}){
  const host=useRef(null), update=useRef(null), status=useRef(state);
  useEffect(()=>{
    const animation=lottie.loadAnimation({container:host.current,renderer:'svg',loop:true,autoplay:false,path:'/animations/interview-robot.json'});
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    function sync(){
      if(!animation.isLoaded)return;
      if(motion.matches || status.current==='Ready') animation.goToAndStop(0,true);
      else {
        const speeds={Speaking:1.15,Listening:0.65,Thinking:0.85};
        animation.setSpeed(speeds[status.current]??1);animation.play();
      }
    }
    update.current=sync;
    animation.addEventListener('DOMLoaded',sync); motion.addEventListener('change',sync);
    return ()=>{
      update.current=null;
      motion.removeEventListener('change',sync);
      animation.removeEventListener('DOMLoaded',sync);
      animation.destroy();
    };
  },[]);
  useEffect(()=>{status.current=state;update.current?.();},[state]);
  return <figure className="meeting-robot"><div ref={host} aria-hidden="true"/><figcaption aria-live="polite">{state}</figcaption></figure>;
}
