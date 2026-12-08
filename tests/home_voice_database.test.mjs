import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '../docs/node_modules/@electric-sql/pglite/dist/index.js';
test('Home summary, report sharing, teacher permissions and voice limits',{timeout:60000},async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;`);
 for(const f of (await readdir(new URL('../supabase/migrations/',import.meta.url))).sort()) await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 const student='11111111-1111-4111-8111-111111111111',teacher='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
 await db.query('insert into auth.users values($1),($2),($3)',[student,teacher,other]);
 const as=async(id)=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`);
 for(const id of [student,teacher,other]) {await as(id);await db.query(`select asikon_onboard_student('Student','Math','Fractions','fractions','UTC',30,'19:00',false)`);}
 await as(student);
 const summary=(await db.query('select asikon_home_summary() value')).rows[0].value;
 assert.equal(summary.profile.id,student);assert.equal(summary.home_summary.today_completed,0);assert.equal(summary.teacher_reviews.length,0);assert.equal(summary.announcements.length,1);
 await assert.rejects(db.query(`insert into asikon_teachers(user_id,display_name,verified) values($1,'Fake',true)`,[student]));
 await db.exec('reset role');await db.query(`insert into asikon_teachers(user_id,display_name,verified) values($1,'Verified Teacher',true)`,[teacher]);
 await as(student);const link=(await db.query('insert into asikon_teacher_links(user_id,teacher_id) values($1,$2) returning id',[student,teacher])).rows[0].id;
 const report=(await db.query('insert into asikon_shared_reports(user_id,link_id,content) values($1,$2,$3) returning id',[student,link,'Please review my fraction practice plan.'])).rows[0].id;
 await as(other);assert.equal((await db.query('select * from asikon_shared_reports')).rows.length,0);
 await assert.rejects(db.query(`insert into asikon_teacher_reviews(user_id,report_id,teacher_id,identification,relevance,accuracy,personalization,safety,feedback) values($1,$2,$3,2,2,2,2,2,'Fake review')`,[student,report,other]));
 await as(teacher);assert.equal((await db.query('select * from asikon_shared_reports')).rows.length,1);
 await db.query(`insert into asikon_teacher_reviews(user_id,report_id,teacher_id,identification,relevance,accuracy,personalization,safety,feedback) values($1,$2,$3,2,1,2,1,2,'Practise equivalent fractions.')`,[student,report,teacher]);
 await as(student);assert.equal((await db.query('select asikon_home_summary() value')).rows[0].value.teacher_reviews[0].total_score,8);
 await db.query('delete from asikon_teacher_links where id=$1',[link]);
 await as(teacher);assert.equal((await db.query('select * from asikon_shared_reports')).rows.length,0);assert.equal((await db.query('select * from asikon_teacher_reviews')).rows.length,0);
 await as(student);await assert.rejects(db.query('select asikon_reserve_voice($1)',[student]));
 await db.exec('reset role;set role service_role');
 const session=(await db.query('select to_jsonb(asikon_reserve_voice($1)) value',[student])).rows[0].value;assert.equal(session.status,'connecting');
 await assert.rejects(db.query('select asikon_reserve_voice($1)',[student]));
 await as(other);assert.equal((await db.query('select * from asikon_voice_sessions')).rows.length,0);
 await as(student);assert.equal((await db.query('select * from asikon_voice_sessions')).rows.length,1);
 await db.query('select asikon_delete_learning_data()');assert.equal((await db.query('select * from asikon_voice_sessions')).rows.length,0);
 await db.exec('reset role');assert.equal((await db.query('select * from auth.users')).rows.length,3);
 } finally {await db.close();}
});
