import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "../docs/node_modules/@electric-sql/pglite/dist/index.js";

const migration = await readFile(
  new URL("../supabase/migrations/20261210045853_asikon_course_catalog_foundation.sql", import.meta.url),
  "utf8",
);
const categorySeed = await readFile(
  new URL("../supabase/migrations/20261210045856_asikon_course_catalog_seed_categories.sql", import.meta.url),
  "utf8",
);
const privateHelpers = await readFile(
  new URL("../supabase/migrations/20261210050304_asikon_course_helper_functions_private.sql", import.meta.url),
  "utf8",
);
const plannedStatus = await readFile(
  new URL("../supabase/migrations/20261210051135_asikon_course_catalog_planned_status.sql", import.meta.url),
  "utf8",
);
const plannedCourseSeed = await readFile(
  new URL("../supabase/migrations/20261210051236_asikon_course_catalog_seed_planned_courses.sql", import.meta.url),
  "utf8",
);
const enrollmentMigration = await readFile(
  new URL("../supabase/migrations/20261210100000_asikon_course_enrollment_marketplace.sql", import.meta.url),
  "utf8",
);

const ids = {
  student: "11111111-1111-4111-8111-111111111111",
  instructor: "22222222-2222-4222-8222-222222222222",
  otherInstructor: "33333333-3333-4333-8333-333333333333",
  admin: "44444444-4444-4444-8444-444444444444",
  category: "55555555-5555-4555-8555-555555555555",
  inactiveCategory: "66666666-6666-4666-8666-666666666666",
  subcategory: "77777777-7777-4777-8777-777777777777",
  course: "88888888-8888-4888-8888-888888888888",
  module: "99999999-9999-4999-8999-999999999999",
  topic: "aaaaaaaa-1111-4111-8111-111111111111",
  lesson: "bbbbbbbb-2222-4222-8222-222222222222",
  resource: "cccccccc-3333-4333-8333-333333333333",
};

async function fixture() {
  const db = new PGlite();
  await db.exec([
    "create role anon;",
    "create role authenticated;",
    "create role service_role bypassrls;",
    "create schema auth;",
    "create table auth.users(id uuid primary key);",
    "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;",
    "grant usage on schema auth to authenticated;",
    "grant execute on function auth.uid() to authenticated;",
    "create table public.asikon_teachers(user_id uuid primary key references auth.users(id),display_name text not null,verified boolean not null default false);",
    "create table public.asikon_courses(id uuid primary key,user_id uuid,title text);",
    "create table public.asikon_topics(id uuid primary key,user_id uuid,course_id uuid,title text);",
    "insert into auth.users values ('" + ids.student + "'),('" + ids.instructor + "'),('" + ids.otherInstructor + "'),('" + ids.admin + "');",
    "insert into public.asikon_teachers(user_id,display_name,verified) values ('" + ids.instructor + "','Verified Instructor',true);",
  ].join("\n"));
  await db.exec(migration);
  await db.exec(privateHelpers);
  await db.exec(plannedStatus);
  await db.exec(enrollmentMigration);
  return db;
}

async function asUser(db, id) {
  await db.exec("reset role; set role authenticated; select set_config('request.jwt.claim.sub','" + id + "',false);");
}

test("course catalog foundation is additive and preserves legacy personal courses/topics", async () => {
  const db = await fixture();
  await db.exec(
    "insert into public.asikon_courses(id,user_id,title) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','" + ids.student + "','Legacy Mathematics');" +
    "insert into public.asikon_topics(id,user_id,course_id,title) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','" + ids.student + "','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Legacy Fractions');"
  );
  const legacy = await db.query(
    "select c.title as course_title,t.title as topic_title from public.asikon_courses c join public.asikon_topics t on t.course_id=c.id"
  );
  assert.deepEqual(legacy.rows, [{
    course_title: "Legacy Mathematics",
    topic_title: "Legacy Fractions",
  }]);
  const importedRole = await db.query(
    "select role,grant_source from public.asikon_platform_roles where user_id=$1",
    [ids.instructor],
  );
  assert.deepEqual(importedRole.rows, [{
    role: "instructor",
    grant_source: "verified_teacher_import",
  }]);
  const publicHelpers = await db.query(
    "select p.proname,p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('asikon_has_platform_role','asikon_can_view_course','asikon_can_manage_course','asikon_can_edit_course') order by p.proname"
  );
  assert.equal(publicHelpers.rows.length, 4);
  assert.ok(publicHelpers.rows.every((row) => row.prosecdef === false), "public RPC wrappers must not run as SECURITY DEFINER");
  const privateHelpers = await db.query(
    "select p.proname,p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='asikon_private' and p.proname in ('has_platform_role','can_view_course','can_manage_course','can_edit_course') order by p.proname"
  );
  assert.equal(privateHelpers.rows.length, 4);
  assert.ok(privateHelpers.rows.every((row) => row.prosecdef === true), "authorization lookups run in the non-exposed helper schema");
  const newTables = await db.query(
    "select count(*)::integer as total from information_schema.tables where table_schema='public' and table_name like 'asikon_course_%'"
  );
  assert.ok(newTables.rows[0].total >= 14);
  await db.close();
});

test("RLS scopes catalog, draft content, instructor capabilities and bilingual resources", async () => {
  const db = await fixture();
  const q = (sql, args = []) => db.query(sql, args);

  await db.exec(
    "insert into public.asikon_platform_roles(user_id,role,grant_source) values ('" + ids.admin + "','admin','system');" +
    "insert into public.asikon_course_categories(id,slug,is_active) values ('" + ids.category + "','programming',true),('" + ids.inactiveCategory + "','hidden-category',false);" +
    "insert into public.asikon_course_category_localizations(category_id,locale,title) values ('" + ids.category + "','en','Programming'),('" + ids.category + "','bn','প্রোগ্রামিং');" +
    "insert into public.asikon_course_subcategories(id,category_id,slug,is_active) values ('" + ids.subcategory + "','" + ids.category + "','python',true);" +
    "insert into public.asikon_course_subcategory_localizations(subcategory_id,locale,title) values ('" + ids.subcategory + "','en','Python'),('" + ids.subcategory + "','bn','পাইথন');"
  );

  await asUser(db, ids.student);
  assert.equal((await q("select * from public.asikon_course_categories")).rows.length, 1);
  assert.equal((await q("select * from public.asikon_course_category_localizations")).rows.length, 2);
  await assert.rejects(
    q("insert into public.asikon_platform_courses(id,slug,category_id,owner_id) values ($1,'student-course',$2,$3)", [ids.course, ids.category, ids.student]),
    /row-level security|permission denied/i,
  );
  await assert.rejects(
    q("insert into public.asikon_platform_roles(user_id,role) values ($1,'instructor')", [ids.student]),
    /row-level security|permission denied/i,
  );

  await asUser(db, ids.instructor);
  await q(
    "insert into public.asikon_platform_courses(id,slug,category_id,subcategory_id,owner_id) values ($1,'python-foundations',$2,$3,$4)",
    [ids.course, ids.category, ids.subcategory, ids.instructor],
  );
  assert.equal(
    (await q("select role from public.asikon_course_instructors where course_id=$1 and user_id=$2", [ids.course, ids.instructor])).rows[0].role,
    "owner",
  );
  await q(
    "insert into public.asikon_course_localizations(course_id,locale,title,summary) values ($1,'en','Python Foundations','Learn core Python concepts'),($1,'bn','পাইথন ফাউন্ডেশন','পাইথনের মৌলিক ধারণা শিখুন')",
    [ids.course],
  );
  await q("insert into public.asikon_course_modules(id,course_id,slug,sort_order) values ($1,$2,'getting-started',1)", [ids.module, ids.course]);
  await q("insert into public.asikon_course_module_localizations(module_id,locale,title) values ($1,'en','Getting Started'),($1,'bn','শুরু করা')", [ids.module]);
  await q("insert into public.asikon_course_topics(id,course_id,module_id,slug) values ($1,$2,$3,'python-overview')", [ids.topic, ids.course, ids.module]);
  await q("insert into public.asikon_course_topic_localizations(topic_id,locale,title) values ($1,'en','Python Overview'),($1,'bn','পাইথন পরিচিতি')", [ids.topic]);
  await q("insert into public.asikon_course_lessons(id,course_id,topic_id,slug,lesson_type) values ($1,$2,$3,'what-is-python','reading')", [ids.lesson, ids.course, ids.topic]);
  await q("insert into public.asikon_course_lesson_localizations(lesson_id,locale,title,instructions) values ($1,'en','What is Python?','Read the official overview.'),($1,'bn','পাইথন কী?','অফিশিয়াল পরিচিতি পড়ুন।')", [ids.lesson]);
  await q(
    "insert into public.asikon_learning_resources(id,course_id,topic_id,lesson_id,resource_type,source_url,added_by,status) values ($1,$2,$3,$4,'documentation','https://docs.python.org/3/',$5,'draft')",
    [ids.resource, ids.course, ids.topic, ids.lesson, ids.instructor],
  );
  await q("insert into public.asikon_learning_resource_localizations(resource_id,locale,title) values ($1,'en','Python Documentation'),($1,'bn','পাইথন ডকুমেন্টেশন')", [ids.resource]);
  await q("insert into public.asikon_course_resource_tags(resource_id,tag) values ($1,'official'),($1,'python')", [ids.resource]);
  await assert.rejects(
    q("insert into public.asikon_learning_resources(course_id,resource_type,source_url,added_by) values ($1,'video','javascript:alert(1)',$2)", [ids.course, ids.instructor]),
    /violates check constraint/i,
  );

  await assert.rejects(
    q("update public.asikon_platform_courses set status='published',visibility='public',published_at=now() where id=$1", [ids.course]),
    /row-level security/i,
  );
  await assert.rejects(
    q("update public.asikon_learning_resources set status='published' where id=$1", [ids.resource]),
    /row-level security/i,
  );

  await asUser(db, ids.otherInstructor);
  assert.equal((await q("select * from public.asikon_platform_courses")).rows.length, 0);
  assert.equal((await q("select * from public.asikon_course_modules")).rows.length, 0);

  await asUser(db, ids.student);
  assert.equal((await q("select * from public.asikon_platform_courses")).rows.length, 0);
  assert.equal((await q("select * from public.asikon_learning_resources")).rows.length, 0);
  assert.equal((await q("select * from public.asikon_platform_roles")).rows.length, 0);

  await asUser(db, ids.admin);
  await q("update public.asikon_platform_courses set status='published',visibility='public',published_at=now() where id=$1", [ids.course]);
  await q("update public.asikon_learning_resources set status='published',last_reviewed_at=now() where id=$1", [ids.resource]);
  assert.ok((await q("select * from public.asikon_course_audit_log")).rows.length >= 2);

  await asUser(db, ids.student);
  assert.equal((await q("select * from public.asikon_platform_courses")).rows.length, 1);
  assert.equal((await q("select * from public.asikon_course_localizations")).rows.length, 2);
  assert.equal((await q("select * from public.asikon_course_modules")).rows.length, 1);
  assert.equal((await q("select * from public.asikon_course_module_localizations")).rows.length, 2);
  assert.equal((await q("select * from public.asikon_course_topics")).rows.length, 1);
  assert.equal((await q("select * from public.asikon_course_lessons")).rows.length, 1);
  assert.equal((await q("select * from public.asikon_course_lesson_localizations")).rows.length, 2);
  assert.equal((await q("select * from public.asikon_learning_resources")).rows.length, 1);
  assert.equal((await q("select * from public.asikon_learning_resource_localizations")).rows.length, 2);
  assert.equal((await q("select * from public.asikon_course_resource_tags")).rows.length, 2);
  assert.equal((await q("select * from public.asikon_course_audit_log")).rows.length, 0);

  await asUser(db, ids.instructor);
  await assert.rejects(
    q("update public.asikon_platform_courses set status='archived',archived_at=now() where id=$1", [ids.course]),
    /row-level security/i,
  );

  await asUser(db, ids.admin);
  assert.ok((await q("select * from public.asikon_course_audit_log")).rows.length >= 2);
  await db.close();
});



test("planned public courses are visible to students but only admins can publish them", async () => {
  const db = await fixture();
  const q = (sql, args = []) => db.query(sql, args);
  await db.exec(
    "insert into public.asikon_platform_roles(user_id,role,grant_source) values ('" + ids.admin + "','admin','system');" +
    "insert into public.asikon_course_categories(id,slug,is_active) values ('" + ids.category + "','programming',true);" +
    "insert into public.asikon_platform_courses(id,slug,category_id,owner_id,level,language_mode,status,visibility,sort_order) values ('" + ids.course + "','planned-python-course','" + ids.category + "','" + ids.admin + "','all','both','planned','public',10);" +
    "insert into public.asikon_course_localizations(course_id,locale,title,summary) values ('" + ids.course + "','en','Python Programming','Planned course.'),('" + ids.course + "','bn','Python প্রোগ্রামিং','পরিকল্পিত কোর্স।');"
  );
  await asUser(db, ids.student);
  assert.equal((await q("select * from public.asikon_platform_courses where id=$1", [ids.course])).rows.length, 1);
  assert.equal((await q("select * from public.asikon_course_localizations where course_id=$1", [ids.course])).rows.length, 2);
  await q("update public.asikon_platform_courses set status='published',visibility='public',published_at=now() where id=$1", [ids.course]);
  assert.equal(
    (await q("select status from public.asikon_platform_courses where id=$1", [ids.course])).rows[0].status,
    "planned",
    "RLS should silently leave a student's unauthorized update unchanged.",
  );
  await asUser(db, ids.admin);
  await q("update public.asikon_platform_courses set status='published',published_at=now() where id=$1", [ids.course]);
  await asUser(db, ids.student);
  assert.equal((await q("select status from public.asikon_platform_courses where id=$1", [ids.course])).rows[0].status, "published");
  await db.close();
});

test("initial CS and Technology categories are seeded bilingually and idempotently", async () => {
  const db = await fixture();
  await db.exec(categorySeed);
  await db.exec(categorySeed);
  const categories = await db.query(
    "select count(*)::integer as total from public.asikon_course_categories where is_active"
  );
  const localizations = await db.query(
    "select locale,count(*)::integer as total from public.asikon_course_category_localizations group by locale order by locale"
  );
  assert.equal(categories.rows[0].total, 12);
  assert.deepEqual(localizations.rows, [
    { locale: "bn", total: 12 },
    { locale: "en", total: 12 },
  ]);
  const programming = await db.query(
    "select l.title from public.asikon_course_category_localizations l join public.asikon_course_categories c on c.id=l.category_id where c.slug='programming' and l.locale='bn'"
  );
  assert.equal(programming.rows[0].title, "প্রোগ্রামিং");
  await db.exec("insert into public.asikon_platform_roles(user_id,role,grant_source) values ('" + ids.admin + "','admin','system')");
  await db.exec(plannedCourseSeed);
  await db.exec(plannedCourseSeed);
  const courses = await db.query("select status,count(*)::integer as total from public.asikon_platform_courses group by status order by status");
  assert.deepEqual(courses.rows, [{ status: "planned", total: 123 }]);
  const courseLocalizations = await db.query("select count(*)::integer as total from public.asikon_course_localizations");
  assert.equal(courseLocalizations.rows[0].total, 246);
  const published = await db.query("select count(*)::integer as total from public.asikon_platform_courses where status='published'");
  assert.equal(published.rows[0].total, 0, "Planned courses must not be published before curriculum review.");
  const sample = await db.query("select l.title from public.asikon_course_localizations l join public.asikon_platform_courses c on c.id=l.course_id where c.slug='python-programming' and l.locale='bn'");
  assert.equal(sample.rows[0].title, "Python প্রোগ্রামিং");
  await db.close();
});


test("marketplace metadata and enrollment RLS allow only free published public courses", async () => {
  const db = await fixture();
  const q = (sql, args = []) => db.query(sql, args);
  await db.exec(
    "insert into public.asikon_platform_roles(user_id,role,grant_source) values ('" + ids.admin + "','admin','system');" +
    "insert into public.asikon_course_categories(id,slug,is_active) values ('" + ids.category + "','programming',true);" +
    "insert into public.asikon_platform_courses(id,slug,category_id,owner_id,status,visibility,published_at,regular_price_paisa) values " +
    "('88888888-8888-4888-8888-888888888881','free-python','" + ids.category + "','" + ids.admin + "','published','public',now(),0)," +
    "('88888888-8888-4888-8888-888888888882','paid-python','" + ids.category + "','" + ids.admin + "','published','public',now(),149900)," +
    "('88888888-8888-4888-8888-888888888883','planned-python','" + ids.category + "','" + ids.admin + "','planned','public',null,0);"
  );

  const metadata = await q(
    "select column_name from information_schema.columns where table_schema='public' and table_name='asikon_platform_courses' and column_name in ('cover_image_url','rating_average','rating_count') order by column_name"
  );
  assert.deepEqual(metadata.rows.map((row) => row.column_name), ["cover_image_url", "rating_average", "rating_count"]);

  await asUser(db, ids.student);
  await q(
    "insert into public.asikon_course_enrollments(course_id) values ('88888888-8888-4888-8888-888888888881')"
  );
  const own = await q("select course_id,status,progress_percent from public.asikon_course_enrollments");
  assert.deepEqual(own.rows, [{
    course_id: "88888888-8888-4888-8888-888888888881",
    status: "active",
    progress_percent: 0,
  }]);
  await assert.rejects(
    q("insert into public.asikon_course_enrollments(course_id) values ('88888888-8888-4888-8888-888888888882')"),
    /row-level security|violates row-level security/i,
  );
  await assert.rejects(
    q("insert into public.asikon_course_enrollments(course_id) values ('88888888-8888-4888-8888-888888888883')"),
    /row-level security|violates row-level security/i,
  );
  await q("update public.asikon_course_enrollments set progress_percent=45 where course_id='88888888-8888-4888-8888-888888888881'");
  assert.equal((await q("select progress_percent from public.asikon_course_enrollments")).rows[0].progress_percent, 45);

  await asUser(db, ids.otherInstructor);
  assert.equal((await q("select * from public.asikon_course_enrollments")).rows.length, 0);
  await db.close();
});

test("pilot outline, time budget, PDF pages, sequential Done and completed-call topics", async (t) => {
  const db = await fixture();
  t.after(()=>db.close());
  await db.exec(`
    create table public.asikon_profiles(id uuid primary key references auth.users(id),timezone text not null,
      daily_minutes integer not null default 30);
    create table public.asikon_tasks (
      id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,
      title text not null,reason text not null,expected_outcome text not null,minutes integer not null,
      due_date date not null,status text not null default 'planned',source_key text,completed_at timestamptz,
      created_at timestamptz not null default now(),unique(user_id,source_key)
    );
    create function public.asikon_change_task(p_id uuid,p_status text,p_date date default null) returns public.asikon_tasks
      language sql security definer set search_path='' as $$
        update public.asikon_tasks set status=p_status,completed_at=now() where id=p_id and user_id=auth.uid() returning *
      $$;
    insert into public.asikon_profiles(id,timezone) values ('${ids.student}','Asia/Dhaka'),('${ids.otherInstructor}','UTC');
    insert into public.asikon_course_categories(id,slug,is_active) values ('${ids.category}','academic-computer-science',true);
    insert into public.asikon_platform_courses(id,slug,category_id,owner_id,status,visibility,regular_price_paisa)
      values ('${ids.course}','fundamentals-of-computer-engineering','${ids.category}','${ids.admin}','planned','public',0);
  `);
  const readingMigration=await readFile(new URL("../supabase/migrations/20261219090200_asikon_pilot_daily_reading.sql",import.meta.url),"utf8");
  await db.exec(readingMigration);await db.exec(readingMigration);
  const q=(sql,args=[])=>db.query(sql,args);
  const get=async(name="daily_reading")=>(await q("select public.asikon_pilot_"+name+"() as r")).rows[0].r;
  await asUser(db,ids.student);
  assert.equal((await q("select count(*)::int as n from public.asikon_course_modules")).rows[0].n,10);
  assert.equal((await q("select count(*)::int as n from public.asikon_course_module_localizations")).rows[0].n,20);
  assert.deepEqual(await get(),[]);
  await assert.rejects(q("insert into public.asikon_course_enrollments(course_id) values ($1)",[ids.course]),/row-level security/);
  await db.exec("reset role");
  await q("update public.asikon_platform_courses set status='published',published_at=now() where id=$1",[ids.course]);
  const pdf="cccccccc-3333-4333-8333-333333333334", next="cccccccc-3333-4333-8333-333333333335";
  await q(`insert into public.asikon_learning_resources(id,course_id,resource_type,source_url,status,added_by,estimated_minutes,created_at) values
    ($1,$2,'article','https://example.test/first','published',$3,10,now()),
    ($4,$2,'pdf','https://example.test/book.pdf','published',$3,90,now()+interval '1 second'),
    ($5,$2,'article','https://example.test/next','published',$3,15,now()+interval '2 seconds'),
    ('cccccccc-3333-4333-8333-333333333336',$2,'pdf','https://example.test/unsplit.pdf','published',$3,12,now()-interval '1 second'),
    ('cccccccc-3333-4333-8333-333333333337',$2,'article','https://example.test/draft','draft',$3,5,now()-interval '1 second')`,
    [ids.resource,ids.course,ids.admin,pdf,next]);
  await q("insert into public.asikon_pilot_reading_parts(resource_id,sort_order,title,minutes,page_from,page_to) values ($1,1,'Book introduction',8,1,2),($1,2,'The next pages',9,3,4)",[pdf]);
  await asUser(db,ids.student);
  assert.deepEqual(await get(),[],"published is not enough without enrollment");
  await q("insert into public.asikon_course_enrollments(course_id) values ($1)",[ids.course]);
  const today=await get();
  assert.deepEqual(today.map(r=>r.url),["https://example.test/first","https://example.test/book.pdf","https://example.test/book.pdf"]);
  assert.deepEqual(today.map(r=>[r.page_from,r.page_to]),[[null,null],[1,2],[3,4]]);
  assert.deepEqual(await get(),today,"do not create a second batch on reload");
  await assert.rejects(q("select public.asikon_complete_pilot_reading($1)",[today[1].task_id]),/Finish the current reading first/);
  assert.deepEqual(await get("completed_readings"),[]);
  await q("select public.asikon_complete_pilot_reading($1)",[today[0].task_id]);
  await q("select public.asikon_complete_pilot_reading($1)",[today[1].task_id]);
  const review=await get("completed_readings");
  assert.equal(review.length,2);
  assert.deepEqual(review[1],{title:"Book introduction",page_from:1,page_to:2});
  await asUser(db,ids.otherInstructor);
  assert.deepEqual(await get(),[]);
  assert.deepEqual(await get("completed_readings"),[]);
  await assert.rejects(q("select public.asikon_complete_pilot_reading($1)",[today[2].task_id]),/Reading task unavailable/);
  await db.exec("reset role");
  await q("update public.asikon_tasks set due_date=due_date-1,source_key=replace(source_key,due_date::text,(due_date-1)::text) where user_id=$1",[ids.student]);
  await asUser(db,ids.student);
  const tomorrow=await get();
  assert.deepEqual(tomorrow.map(r=>r.url),["https://example.test/book.pdf","https://example.test/next"]);
  assert.equal(tomorrow[0].task_id,today[2].task_id,"unfinished chunk carries forward without duplication");
});
