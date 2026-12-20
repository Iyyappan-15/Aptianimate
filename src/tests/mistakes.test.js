import {describe,it,expect,beforeEach} from 'vitest';
import {saveMiss,readNotebook,schedule,collectMock,collectStandard,checkRetry,updateCard} from '../services/mistakes';

const q={id:'a',question:'2+3?',topic:'Arithmetic', options:['4','5','6','7']};
const day=86400000;
describe('mistake notebook',()=>{
  beforeEach(()=>localStorage.clear());
  it('isolates visitors and accounts, excludes correct answers and retries locally',async()=>{
    saveMiss('alice',q,'Topic practice',1,1);
    expect(readNotebook('alice')).toHaveLength(0);
    saveMiss('alice',q,'Topic practice',0,1);
    const [item]=readNotebook('alice');
    expect(readNotebook('bob')).toEqual([]);
    expect(readNotebook()).toEqual([]);
    expect(await checkRetry(item,1)).toBe(true);
    expect(await checkRetry(item,2)).toBe(false);
    expect(updateCard('alice',item,null)).toBe(true);
    expect(readNotebook('alice')).toEqual([]);
  });
  it('schedules spaced reviews and resets a missed retry',()=>{
    saveMiss(null,q,'Daily challenge',0,1);
    let [card]=readNotebook();
    expect(card.due-card.updated).toBe(day);
    expect(schedule(card,true,1,card.updated).stage).toBe(0);
    for(const days of [3,7,14]){
      const now=card.due;
      card=schedule(card,true,1,now);
      expect(card.due-now).toBe(days*day);
    }
    card=schedule(card,true,1,card.due);
    expect(card.stage).toBe(4);
    expect(schedule(card,false,2,100)).toMatchObject({stage:0,due:100+day,choice:2,misses:2});
  });
  it('excludes correct and skipped questions, deduplicates one submission',()=>{
    const state={sessionId:'one',sections:[{id:'aptitude',questions:[q,{...q,id:'b'},{...q,id:'c'}],
      gradedIds:['b'],answers:{a:'A',b:'B'},reviews:{a:'receipt'}}]};
    collectMock(null,'TCS',state);
    collectMock(null,'TCS',state);
    expect(readNotebook()).toHaveLength(1);
    expect(readNotebook()[0]).toMatchObject({misses:1,choice:0,receipt:'receipt'});
    collectMock(null,'TCS',{...state,sessionId:'two'});
    expect(readNotebook()[0].misses).toBe(2);
  });
  it('reads completed standard mock answer text',()=>{
    collectStandard('alice',{id:'test',analytics:{detailed_results:[{question_id:'a',correct_answer:'5',status:'incorrect'}]},user_answers:{a:'6'}},[q]);
    expect(readNotebook('alice')[0]).toMatchObject({choice:2,solution:1});
  });
});
