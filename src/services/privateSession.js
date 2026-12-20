import {supabase} from '../lib/supabase';

export async function sessionHeaders(owner){
  const session=(await supabase?.auth.getSession())?.data?.session;
  if(owner && session?.user?.id!==owner)throw Error('Account changed. Sign in again.');
  return {'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})};
}

export function clearPrivateSession(){
  for(const name of ['sessionStorage','localStorage']){
    try{
      const store=window[name];
      for(const key of Object.keys(store)){
        if(/^(apti_profile$|aptianimate_groq_|resume_prep_data|resume_question_|apt-meeting-|mock_answers_|assessment-v2:.*:(results|pending-score):)/.test(key))store.removeItem(key);
      }
    }catch{ /* Storage may be disabled by the browser. */ }
  }
}
