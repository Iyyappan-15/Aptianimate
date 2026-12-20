// Run from the frontend with PGLITE_PATH pointing to the backend's existing PGlite install.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
test('staging migrations, isolated roles, private matches, quotas, rewards and standard grading',async()=>{
 const db=new PGlite();
 const a=crypto.randomUUID(),b=crypto.randomUUID(),c=crypto.randomUUID();
 const sql=async s=>(await db.query(s)).rows[0];
 const as=async id=>db.exec("reset role;set app.uid='"+id+"';set role authenticated;");
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create schema realtime;create table realtime.messages(topic text);alter table realtime.messages enable row level security;
 create function realtime.topic() returns text language sql as $$select current_setting('app.topic',true)$$;`);
 const migrate=async f=>{
   try{await db.exec(fs.readFileSync(__dirname+'/migrations/'+f,'utf8').replace('CREATE EXTENSION IF NOT EXISTS "uuid-ossp";',''));}
   catch(e){throw Error(f+' '+e.message+' '+e.position+' '+e.detail);}
 };
 const files=fs.readdirSync(__dirname+'/migrations').filter(f=>/^00[1-8].*sql$/.test(f)).sort();
 for(const f of files)await migrate(f);
 for(const f of files.slice(4))await migrate(f);
 await db.exec(`insert into auth.users(id) values('${a}'),('${b}'),('${c}');
 insert into public.profiles(id,username,role) values('${b}','second','user'),('${c}','staff','admin');
 insert into public.friendly_matches(host_id,join_code,question_ids) values('${b}','TEST','{}');
 insert into public.assessment_questions(category,topic,difficulty,question,options,correct_answer,status)
 select cat,'unit','easy','sample','["A","B"]','A','published' from unnest(array['technical','logical','verbal','quantitative']) cat,generate_series(1,15);
 grant select on public.mock_tests,public.daily_activity to authenticated;`);
 await as(a);
 await db.exec(`insert into public.profiles(id,username) values('${a}','first');update public.profiles set username='updated';`);
 assert.equal((await sql('select count(*) n from public.profiles')).n,1);
 for(const q of ["update public.profiles set role='super_admin'","update public.profiles set current_streak=90","select correct_answer from public.assessment_questions","select public.reserve_ai_usage('x','text',1,1)","delete from public.profiles"])await assert.rejects(sql(q));
 assert.equal((await sql('select count(*) n from public.friendly_matches')).n,0);
 const {room}=await sql(`select public.open_battle('{"selected_ids":["Q0001","Q0002"]}') room`);
 await as(b);
 await sql(`select public.join_battle('${room.join_code}')`);
 await as(c);
 await assert.rejects(sql(`select public.grade_battle('${room.id}','[]')`));
 await as(b);
 await sql(`select public.grade_battle('${room.id}','[]')`);
 await as(a);
 await sql(`select public.grade_battle('${room.id}','[{"question_id":"Q0001","selected_option":"UFI"}]')`);
 assert.ok((await sql("select is_winner from public.battle_scores where player_id=auth.uid()")).is_winner);
 const {paper}=await sql('select public.start_standard_mock() paper');
 assert.equal(paper.questions.length,60);assert.ok(!JSON.stringify(paper).includes('correct_answer'));
 const grade=answers=>sql(`select public.grade_standard_mock('${paper.test_id}','${JSON.stringify(answers)}') result`);
 const answer={question_id:paper.questions[0].id,selected_option:'A'};
 await assert.rejects(grade([answer,answer]));await assert.rejects(grade([{...answer,question_id:crypto.randomUUID()}]));
 await as(b);await assert.rejects(grade([answer]));await as(a);
 assert.equal((await grade([answer,{question_id:paper.questions[1].id,selected_option:'B'}])).result.score,0.75);
 await assert.rejects(grade([]));
 await sql("select public.record_practice_attempt('trial','Q',null,true,60)");
 await assert.rejects(sql("select public.record_practice_attempt('bad','Q',null,true,60,current_date+2)"));
 assert.equal((await sql('select public.practice_board(false) board')).board[0].streak,1);
 await assert.rejects(sql('select public.complete_daily_challenge()'));
 await sql(`select public.record_bulk_practice_attempts('day','Daily Challenge',180,'${JSON.stringify([1,2,3,4,5].map(questionId=>({questionId})))}')`);
 assert.equal((await sql('select public.complete_daily_challenge() result')).result.alreadyCompleted,false);
 assert.equal((await sql('select public.complete_daily_challenge() result')).result.alreadyCompleted,true);
 await as(c);await sql(`select public.set_account_suspended('${a}',true)`);
 await as(a);await assert.rejects(sql('select public.start_standard_mock()'));
 await db.exec('reset role;set role service_role');
 const reserve=key=>sql(`select public.reserve_ai_usage('${key}','text',1,2) ok`);
 assert.ok((await reserve('a')).ok);assert.ok(!(await reserve('a')).ok);assert.ok((await reserve('b')).ok);assert.ok(!(await reserve('c')).ok);
 }catch(e){throw Error([e.message,e.where,e.detail].filter(Boolean).join(' '));}finally{await db.close()}
});
