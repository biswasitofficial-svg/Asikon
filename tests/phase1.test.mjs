import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "../docs/node_modules/@electric-sql/pglite/dist/index.js";
import {
  localDate,
  topicEvidence,
  routeName,
  checkinSummary,
  reminderDue,
  escapeText,
} from "../docs/student-app/src/core.js";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

test("local day, provisional estimates and reminder controls", () => {
  assert.equal(
    localDate("Asia/Dhaka", new Date("2026-12-07T20:00Z")),
    "2026-12-08",
  );
  assert.equal(routeName("#dashboard"), "dashboard");
  assert.equal(routeName("#insight"), "dashboard");
  assert.equal(routeName("#ai-chat"), "chat");
  const topic = { id: "a" };
  assert.equal(
    topicEvidence(topic, [
      { topic_id: "a", correct: true, created_at: "2026-12-07" },
    ]).label,
    "Learning",
  );
  assert.equal(
    topicEvidence(
      topic,
      [1, 2, 3].map((n) => ({
        topic_id: "a",
        correct: true,
        created_at: `2026-12-0${n}`,
      })),
    ).label,
    "Stable practice",
  );
  assert.equal(
    reminderDue(
      { timezone: "UTC", reminder_enabled: true, checkin_time: "19:00" },
      null,
      0,
      new Date("2026-12-07T19:05Z"),
    ),
    true,
  );
  assert.equal(
    reminderDue(
      { timezone: "UTC", reminder_enabled: true, checkin_time: "19:00" },
      "2026-12-07",
      0,
      new Date("2026-12-07T19:05Z"),
    ),
    false,
  );
  assert.equal(
    reminderDue(
      { timezone: "UTC", reminder_enabled: false, checkin_time: "19:00" },
      null,
      0,
      new Date("2026-12-07T19:05Z"),
    ),
    false,
  );
  assert.match(checkinSummary(["Fractions"]), /Fractions/);
  assert.equal(escapeText("<script>"), "&lt;script&gt;");
});

test("PostgreSQL ownership, transactions, retries and cloud learning cycle", async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $auth_uid$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $auth_uid$;
    create function auth.role() returns text language sql stable as $auth_role$ select current_setting('role',true) $auth_role$;
    grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
    insert into auth.users values('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');`);
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/202612070001_phase1.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(await readFile(new URL('../supabase/migrations/202612070002_asikon_access_refinements.sql',import.meta.url),'utf8'));
  for (const migration of ["20261213090000_asikon_free_tutor","20261213100000_asikon_guided_chat","20261213110000_asikon_guided_call_turns","20261213120000_asikon_save_guided_review","20261214010000_asikon_ai_request_recovery"]) {
    await db.exec(await readFile(new URL("../supabase/migrations/"+migration+".sql",import.meta.url),"utf8"));
  }
  const guard = await readFile(new URL("../supabase/migrations/20261215103641_asikon_tutor_save_guard.sql",import.meta.url),"utf8");
  await db.exec(guard);
  await db.exec(guard);
  await db.exec(await readFile(new URL("../supabase/migrations/20261216110000_asikon_authenticated_tutor_finalize.sql",import.meta.url),"utf8"));
  await db.exec(await readFile(new URL("../supabase/migrations/20261216163450_asikon_chat_access_hardening.sql",import.meta.url),"utf8"));
  const first = "11111111-1111-4111-8111-111111111111",
    second = "22222222-2222-4222-8222-222222222222";
  async function asUser(id) {
    await db.exec(
      `reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`,
    );
  }
  const query = (sql, args = []) => db.query(sql, args);
  await asUser(first);
  await query(
    `select public.asikon_onboard_student('Student One','Math','Fractions','fractions','Asia/Dhaka',30,'19:00',false)`,
  );
  await query(
    `select public.asikon_onboard_student('Student One','Math','Fractions','fractions','Asia/Dhaka',30,'19:00',false)`,
  );
  // Seed a pre-migration call for the second student using the old public RPC.
  // The new migration must backfill its Dhaka local day without deleting the call.
  const oldCall = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  await asUser(second);
  await query(
    `select public.asikon_onboard_student('Student Two','Physics','Motion',null,'Asia/Dhaka',20,'18:00',false)`,
  );
  const oldCallStart = (await query("select public.asikon_start_guided_call($1) as started",[oldCall])).rows[0].started;
  await db.exec("reset role");
  await db.exec(await readFile(new URL("../supabase/migrations/20261215170000_asikon_guided_call_local_day.sql",import.meta.url),"utf8"));
  await asUser(second);
  const legacyRetry = (await query("select public.asikon_start_guided_call($1) as started",[oldCall])).rows[0].started;
  assert.equal(String(legacyRetry),String(oldCallStart));
  await assert.rejects(
    query("select public.asikon_start_guided_call(gen_random_uuid())"),
    /Daily call already used/,
  );
  await asUser(first);
  assert.equal((await query("select * from public.asikon_courses")).rows.length, 1);
  const topic = (await query("select * from public.asikon_topics")).rows[0].id;
  const attempt = "33333333-3333-4333-8333-333333333333";
  await query(`select public.asikon_submit_practice($1,$2,'fractions-1','4/6')`, [
    attempt,
    topic,
  ]);
  await query(`select public.asikon_submit_practice($1,$2,'fractions-1','4/6')`, [
    attempt,
    topic,
  ]);
  assert.equal((await query("select * from public.asikon_attempts")).rows.length, 1);
  assert.equal(
    (await query("select * from public.asikon_attempts")).rows[0].correct,
    false,
  );
  await assert.rejects(
    query(`select public.asikon_submit_practice($1,$2,'fractions-1','5/6')`, [
      attempt,
      topic,
    ]),
    /Request conflict/,
  );
  await assert.rejects(
    query(
      `insert into public.asikon_attempts(id,user_id,topic_id,question_id,answer,correct) values(gen_random_uuid(),$1,$2,'fractions-1','5/6',true)`,
      [first, topic],
    ),
    /permission denied/,
  );
  await query("select public.asikon_generate_daily_plan()");
  await query("select public.asikon_generate_daily_plan()");
  const tasks = (await query("select * from public.asikon_tasks")).rows;
  assert.equal(tasks.length, 1);
  assert.match(tasks[0].reason, /latest practice/);
  await query(`select public.asikon_change_task($1,'completed',null)`, [tasks[0].id]);
  await query(`select public.asikon_change_task($1,'completed',null)`, [tasks[0].id]);
  assert.equal(
    (
      await query(
        `select * from public.asikon_activity_events where kind='task_completed'`,
      )
    ).rows.length,
    1,
  );
  const checkin = "44444444-4444-4444-8444-444444444444";
  await query(
    `select public.asikon_save_checkin($1,$2,'["Math"]'::jsonb,'','',false)`,
    [checkin, topic],
  );
  await assert.rejects(
    query(
      `select public.asikon_save_checkin($1,$2,'["Math"]'::jsonb,'summary','Review',true)`,
      [checkin, topic],
    ),
    /Complete all seven/,
  );
  const responses = JSON.stringify([
    "Math",
    "Half",
    "Fractions",
    "Add denominators?",
    "4/6",
    "2",
    "Review fractions",
  ]);
  await query(
    `select public.asikon_save_checkin($1,$2,$3::jsonb,'My summary','Review fractions',true)`,
    [checkin, topic, responses],
  );
  await query(
    `select public.asikon_save_checkin($1,$2,$3::jsonb,'My summary','Review fractions',true)`,
    [checkin, topic, responses],
  );
  assert.equal(
    (
      await query(`select * from public.asikon_tasks where source_key=$1`, [
        "checkin:" + checkin,
      ])
    ).rows.length,
    1,
  );
  await query(`select public.asikon_import_legacy('["Old demo note"]'::jsonb)`);
  await query(`select public.asikon_import_legacy('["Old demo note"]'::jsonb)`);
  assert.equal((await query("select * from public.asikon_notes")).rows.length, 1);
  await asUser(second);
  assert.equal((await query("select * from public.asikon_attempts")).rows.length, 0);
  assert.equal((await query("select * from public.asikon_notes")).rows.length, 0);
  await assert.rejects(
    query(`select public.asikon_change_task($1,'completed',null)`, [tasks[0].id]),
    /Task unavailable/,
  );
  await assert.rejects(
    query(
      `insert into public.asikon_topics(user_id,course_id,title) values($1,$2,'Forged link')`,
      [
        second,
        await (async () => {
          await asUser(first);
          const c = (await query("select id from public.asikon_courses")).rows[0].id;
          await asUser(second);
          return c;
        })(),
      ],
    ),
    /foreign key/,
  );
  await assert.rejects(
    query(
      `select public.asikon_submit_practice(gen_random_uuid(),$1,'fractions-1','5/6')`,
      [topic],
    ),
    /unavailable/,
  );
  await assert.rejects(
    query(`select public.asikon_finish_ai_request($1,gen_random_uuid(),'fake',true)`, [
      first,
    ]),
    /Not authorized/,
  );
  await asUser(first);
  const session = (
    await query(
      `insert into public.asikon_conversation_sessions(user_id,mode) values($1,'tutor') returning id`,
      [first],
    )
  ).rows[0].id;
  const request = "55555555-5555-4555-8555-555555555555";
  // Chat sessions are owner-manageable; messages are client read-only.
  await assert.rejects(
    query("insert into public.asikon_messages(user_id,session_id,role,content) values($1,$2,'user','client-forged')",[first,session]),
    /permission denied/,
  );
  await asUser(second);
  assert.equal((await query("select * from public.asikon_conversation_sessions where id=$1",[session])).rows.length,0);
  assert.equal((await query("select * from public.asikon_messages where session_id=$1",[session])).rows.length,0);
  assert.equal((await query("update public.asikon_conversation_sessions set title='stolen' where id=$1",[session])).affectedRows,0,
    "RLS must prevent a different student from renaming this conversation");
  assert.equal((await query("delete from public.asikon_conversation_sessions where id=$1",[session])).affectedRows,0,
    "RLS must prevent a different student from deleting this conversation");
  await asUser(first);
  assert.equal(
    (
      await query(
        `select public.asikon_begin_ai_request($1,$2,'Explain fractions') as r`,
        [request, session],
      )
    ).rows[0].r.status,
    "new",
  );
  assert.equal(
    (
      await query(
        `select public.asikon_begin_ai_request($1,$2,'Explain fractions') as r`,
        [request, session],
      )
    ).rows[0].r.status,
    "pending",
  );
  assert.equal((await query("select * from public.asikon_messages")).rows.length, 1);
  assert.equal((await query("select public.asikon_chat_allowance() as q")).rows[0].q.remaining,19);
  await asUser(second);
  assert.equal((await query("select public.asikon_fail_ai_request($1) as failed",[request])).rows[0].failed,false,
    "a student cannot fail another student's tutor request");
  await asUser(first);
  await query("select public.asikon_fail_ai_request($1)",[request]);
  await db.exec("reset role");
  assert.equal((await query("select status from asikon_private.ai_requests where user_id=$1 and request_id=$2",[first,request])).rows[0].status,"failed");
  const finish = reply => query("select public.asikon_finish_ai_request($1,$2,$3,true)", [first,request,reply]);
  await db.exec("set role service_role");
  await assert.rejects(finish("Late reply"), /no longer pending/);
  await asUser(first);
  assert.equal((await query("select public.asikon_chat_allowance() as q")).rows[0].q.remaining,20,
    "failed requests do not consume the daily chat allowance");
  assert.equal((await query("select public.asikon_begin_ai_request($1,$2,'Explain fractions') as r",[request,session])).rows[0].r.status,"new",
    "retry reuses the failed request instead of duplicating the student message");
  assert.equal((await query("select * from public.asikon_messages")).rows.length,1);
  await db.exec("reset role");
  await query("update asikon_private.ai_requests set created_at=now()-interval '11 minutes' where user_id=$1 and request_id=$2",[first,request]);
  await asUser(first);
  assert.equal((await query("select public.asikon_chat_allowance() as q")).rows[0].q.remaining,20,
    "pending requests older than ten minutes are lazily failed and excluded from quota");
  await db.exec("reset role");
  assert.equal((await query("select status from asikon_private.ai_requests where user_id=$1 and request_id=$2",[first,request])).rows[0].status,"failed");
  await asUser(first);
  assert.equal((await query("select public.asikon_begin_ai_request($1,$2,'Explain fractions') as r",[request,session])).rows[0].r.status,"new");
  assert.equal((await query("select * from public.asikon_messages")).rows.length,1);
  await db.exec("reset role; set role service_role");
  await finish("Saved reply");
  await finish("Saved reply");
  await assert.rejects(finish("Conflicting reply"), /no longer pending/);
  await db.exec("reset role");
  const saved = await query(`select r.status, m.content from asikon_private.ai_requests r
    join public.asikon_messages m using (user_id,session_id)
    where r.request_id=$1 and m.role='assistant' and m.content=r.reply`,[request]);
  assert.deepEqual(saved.rows,[{status:"completed",content:"Saved reply"}]);
  await asUser(first);
  const reserveCall=()=>query("select public.asikon_start_guided_call($1) as started",[request]);
  assert.deepEqual((await reserveCall()).rows,(await reserveCall()).rows);
  // Inspect private reservation rows as the test database owner; authenticated
  // students intentionally have no schema or table-wide access to this private table.
  await db.exec("reset role");
  const newCall = await query("select local_date,(started_at at time zone 'Asia/Dhaka')::date as expected from asikon_private.guided_calls where request_id=$1",[request]);
  assert.equal(newCall.rows.length,1);
  assert.equal(newCall.rows[0].local_date.toISOString(),newCall.rows[0].expected.toISOString());
  assert.equal((await query("select count(*)::int as n from asikon_private.guided_calls")).rows[0].n,2);
  await asUser(first);
  await assert.rejects(query("select public.asikon_start_guided_call(gen_random_uuid())"),/Daily call already used/);
  const callTurn=()=>query("select public.asikon_reserve_call_turn($1,$1) as ok",[request]);
  assert.equal((await callTurn()).rows[0].ok,true);
  assert.equal((await callTurn()).rows[0].ok,false);
  const saveReview=()=>query("select public.asikon_save_guided_review($1,$2,'Review adding fractions','Practise sixths')",[request,topic]);
  await saveReview(); await saveReview();
  assert.equal((await query("select count(*)::int as n from public.asikon_tasks where title='Practise sixths'")).rows[0].n,1);
  await asUser(second);await assert.rejects(saveReview(),/Call unavailable/);await asUser(first);
  const guided = await query("select public.asikon_guided_chat(gen_random_uuid(),$1,'hi') as r",[session]);
  assert.equal(guided.rows[0].r.status,"completed");
  await db.exec("reset role");
  await query("insert into asikon_private.ai_requests(user_id,request_id,session_id,created_at,status) select $1,gen_random_uuid(),$2,date_trunc('day',now(),'UTC'),'completed' from generate_series(1,18)",[first,session]);
  await asUser(first);
  assert.equal((await query("select public.asikon_chat_allowance() as q")).rows[0].q.remaining,0);
  assert.equal((await query("select public.asikon_guided_chat(gen_random_uuid(),$1,'hello') as r",[session])).rows[0].r.status,"limited");
  await db.exec("reset role; create table public.other_app_fixture(user_id uuid, value text);");
  await query("insert into public.other_app_fixture values($1,'preserve')",[first]);
  await asUser(first);
  await query("select public.asikon_delete_learning_data()");
  await db.exec("reset role");
  assert.equal((await query("select * from public.other_app_fixture")).rows.length,1);
  assert.equal((await query("select * from auth.users where id=$1",[first])).rows.length,1);
  assert.equal((await query("select * from public.asikon_messages")).rows.length, 0);
  assert.equal((await query("select * from public.asikon_attempts")).rows.length, 0);
  assert.equal((await query("select * from public.asikon_checkins")).rows.length, 0);
  await db.close();
});

test("private server endpoints reject requests without a session", async () => {
  for (const path of ["student", "ai-chat"]) {
    const handler = require(`../docs/student-app/api/${path}.js`);
    let status, body;
    const res = {
      setHeader() {},
      status(value) {
        status = value;
        return this;
      },
      json(value) {
        body = value;
        return this;
      },
    };
    await handler({ method: "POST", headers: {}, body: {} }, res);
    assert.equal(status, 401);
    assert.match(body.error, /sign in/i);
  }
});
