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
const engagementMigration = await readFile(
  new URL("../supabase/migrations/20261210132530_asikon_course_catalog_engagement_stats.sql", import.meta.url),
  "utf8",
);
const engagementInsertPolicy = await readFile(
  new URL("../supabase/migrations/20261210132630_asikon_course_engagement_insert_policy.sql", import.meta.url),
  "utf8",
);
const courseCatalogV2Migration = await readFile(
  new URL("../supabase/migrations/20261213174500_asikon_course_catalog_v2.sql", import.meta.url),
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
  await db.exec(engagementMigration);
  await db.exec(engagementInsertPolicy);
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



test("Course Catalog v2 merges 123 legacy slugs into 89 canonical courses without losing learner data", async () => {
  const db = await fixture();
  await db.exec(categorySeed);
  await db.exec(
    "insert into public.asikon_platform_roles(user_id,role,grant_source) values ('" + ids.admin + "','admin','system')"
  );
  await db.exec(plannedCourseSeed);

  const oldCourse = (await db.query(
    "select id from public.asikon_platform_courses where slug='problem-solving-with-python'"
  )).rows[0];
  const canonicalCourse = (await db.query(
    "select id from public.asikon_platform_courses where slug='python-programming'"
  )).rows[0];
  const htmlAliasA = (await db.query(
    "select id from public.asikon_platform_courses where slug='html-and-css'"
  )).rows[0];
  const htmlAliasB = (await db.query(
    "select id from public.asikon_platform_courses where slug='responsive-web-design'"
  )).rows[0];
  assert.ok(oldCourse && canonicalCourse && htmlAliasA && htmlAliasB);

  await db.exec(
    "insert into public.asikon_course_enrollments(user_id,course_id,status,progress_percent) values " +
    "('" + ids.student + "','" + oldCourse.id + "','active',35)," +
    "('" + ids.student + "','" + canonicalCourse.id + "','active',20)," +
    "('" + ids.otherInstructor + "','" + oldCourse.id + "','active',60)," +
    "('" + ids.otherInstructor + "','" + htmlAliasA.id + "','active',40)," +
    "('" + ids.otherInstructor + "','" + htmlAliasB.id + "','active',70);" +
    "insert into public.asikon_course_engagement(user_id,course_id,event_type) values " +
    "('" + ids.student + "','" + oldCourse.id + "','course_open')," +
    "('" + ids.student + "','" + canonicalCourse.id + "','course_open')," +
    "('" + ids.otherInstructor + "','" + oldCourse.id + "','course_open')," +
    "('" + ids.otherInstructor + "','" + htmlAliasA.id + "','course_open')," +
    "('" + ids.otherInstructor + "','" + htmlAliasB.id + "','course_open');"
  );

  await db.exec(courseCatalogV2Migration);
  await db.exec(courseCatalogV2Migration);

  const htmlCanonical = (await db.query(
    "select id from public.asikon_platform_courses where slug='html-css-responsive-design'"
  )).rows[0];
  assert.ok(htmlCanonical, "The new canonical HTML/CSS course is inserted.");

  const activeCategories = await db.query(
    "select count(*)::integer as total from public.asikon_course_categories where is_active"
  );
  assert.equal(activeCategories.rows[0].total, 13);

  const categoryLocalizations = await db.query(
    "select l.locale,count(*)::integer as total " +
    "from public.asikon_course_category_localizations l " +
    "join public.asikon_course_categories c on c.id=l.category_id " +
    "where c.is_active group by l.locale order by l.locale"
  );
  assert.deepEqual(categoryLocalizations.rows, [
    { locale: "bn", total: 13 },
    { locale: "en", total: 13 },
  ]);

  const oldCategory = await db.query(
    "select is_active from public.asikon_course_categories where slug='ui-ux-game-development'"
  );
  assert.equal(oldCategory.rows[0].is_active, false);

  const subcategories = await db.query(
    "select count(*)::integer as total from public.asikon_course_subcategories where is_active"
  );
  assert.equal(subcategories.rows[0].total, 43);

  const canonicalCourses = await db.query(
    "select count(*)::integer as total from public.asikon_platform_courses where status='planned' and visibility='public'"
  );
  assert.equal(canonicalCourses.rows[0].total, 89);

  const categorized = await db.query(
    "select count(*)::integer as total from public.asikon_platform_courses where status='planned' and visibility='public' and subcategory_id is not null"
  );
  assert.equal(categorized.rows[0].total, 89);

  const archivedCourses = await db.query(
    "select count(*)::integer as total from public.asikon_platform_courses where status='archived' and archived_at is not null"
  );
  assert.equal(archivedCourses.rows[0].total, 60);

  const redirects = await db.query(
    "select count(*)::integer as total from public.asikon_course_slug_redirects"
  );
  assert.equal(redirects.rows[0].total, 60);

  const unresolved = await db.query(
    "select count(*)::integer as total from public.asikon_course_slug_redirects r " +
    "left join public.asikon_platform_courses c on c.slug=r.new_slug " +
    "where c.id is null or c.status='archived' or c.visibility<>'public'"
  );
  assert.equal(unresolved.rows[0].total, 0);

  const legacySlugs = [...new Set(
    [...plannedCourseSeed.matchAll(/^\('([^']+)',\s*\d+,\s*'([^']+)'/gm)].map((match) => match[2])
  )];
  assert.equal(legacySlugs.length, 123);
  const redirectRows = await db.query(
    "select old_slug,new_slug from public.asikon_course_slug_redirects"
  );
  const redirectMap = new Map(redirectRows.rows.map((row) => [row.old_slug, row.new_slug]));
  for (const oldSlug of legacySlugs) {
    const resolvedSlug = redirectMap.get(oldSlug) || oldSlug;
    const resolved = await db.query(
      "select id,status,visibility from public.asikon_platform_courses where slug=$1",
      [resolvedSlug]
    );
    assert.equal(resolved.rows.length, 1, `Legacy slug ${oldSlug} must resolve to an existing course.`);
    assert.notEqual(resolved.rows[0].status, "archived", `Legacy slug ${oldSlug} must resolve to an active course.`);
    assert.equal(resolved.rows[0].visibility, "public");
  }

  const titles = await db.query(
    "select locale,title from public.asikon_course_localizations l " +
    "join public.asikon_platform_courses c on c.id=l.course_id " +
    "where c.slug='python-programming' order by locale"
  );
  assert.deepEqual(titles.rows, [
    { locale: "bn", title: "Python প্রোগ্রামিং ও সমস্যা সমাধান" },
    { locale: "en", title: "Python Programming & Problem Solving" },
  ]);

  const enrollmentRows = await db.query(
    "select user_id,course_id,progress_percent from public.asikon_course_enrollments order by user_id,progress_percent"
  );
  assert.equal(enrollmentRows.rows.length, 5, "No learner enrollment may be deleted.");
  assert.ok(enrollmentRows.rows.some((row) =>
    row.user_id === ids.otherInstructor && row.course_id === canonicalCourse.id && row.progress_percent === 60
  ));
  assert.ok(enrollmentRows.rows.some((row) =>
    row.user_id === ids.student && row.course_id === oldCourse.id && row.progress_percent === 35
  ), "An enrollment is retained when the target already has a row for that learner.");
  assert.ok(enrollmentRows.rows.some((row) =>
    row.user_id === ids.otherInstructor && row.course_id === htmlCanonical.id && row.progress_percent === 70
  ), "The strongest duplicate legacy enrollment is moved to the canonical course.");
  assert.equal(enrollmentRows.rows.filter((row) =>
    row.user_id === ids.otherInstructor && [htmlAliasA.id, htmlAliasB.id].includes(row.course_id)
  ).length, 1, "Additional duplicate legacy enrollments remain preserved on the archived course.");

  const engagementRows = await db.query(
    "select user_id,course_id from public.asikon_course_engagement order by user_id,course_id"
  );
  assert.equal(engagementRows.rows.length, 5, "No engagement row may be deleted.");
  assert.ok(engagementRows.rows.some((row) =>
    row.user_id === ids.otherInstructor && row.course_id === canonicalCourse.id
  ));
  assert.ok(engagementRows.rows.some((row) =>
    row.user_id === ids.student && row.course_id === oldCourse.id
  ), "An engagement row is retained when the target already has a unique row.");
  const mergedEngagement = engagementRows.rows.filter((row) =>
    row.user_id === ids.otherInstructor && [htmlAliasA.id, htmlAliasB.id, htmlCanonical.id].includes(row.course_id)
  );
  assert.equal(mergedEngagement.length, 2);
  assert.equal(mergedEngagement.filter((row) => row.course_id === htmlCanonical.id).length, 1);

  const stats = await db.query(
    "select unique_clickers,learner_count from public.asikon_course_catalog_stats where course_id=$1",
    [canonicalCourse.id]
  );
  assert.deepEqual(stats.rows, [{ unique_clickers: 2, learner_count: 2 }]);

  const resourceColumns = await db.query(
    "select column_name from information_schema.columns where table_schema='public' " +
    "and table_name='asikon_learning_resources' and column_name in " +
    "('price_amount','price_currency','price_note','role','roadmap_order','quality_score','external_key') order by column_name"
  );
  assert.deepEqual(resourceColumns.rows.map((row) => row.column_name), [
    "external_key", "price_amount", "price_currency", "price_note", "quality_score", "roadmap_order", "role",
  ]);

  await db.exec(
    "insert into public.asikon_learning_resources(course_id,resource_type,source_url,access_model,added_by,external_key) " +
    "values ('" + canonicalCourse.id + "','documentation','https://example.test/free','free','" + ids.admin + "','catalog-v2-free')"
  );
  await db.exec(
    "insert into public.asikon_learning_resources(course_id,resource_type,source_url,access_model,added_by,price_amount,price_currency,external_key) " +
    "values ('" + canonicalCourse.id + "','book','https://example.test/paid','paid','" + ids.admin + "',12.50,'USD','catalog-v2-paid')"
  );
  const resourceMetadata = await db.query(
    "select access_model,price_amount,price_currency,role from public.asikon_learning_resources " +
    "where external_key like 'catalog-v2-%' order by external_key"
  );
  assert.deepEqual(resourceMetadata.rows, [
    { access_model: "free", price_amount: null, price_currency: null, role: "core" },
    { access_model: "paid", price_amount: "12.50", price_currency: "USD", role: "core" },
  ]);
  await assert.rejects(
    db.query(
      "insert into public.asikon_learning_resources(course_id,resource_type,source_url,access_model,added_by,price_amount,price_currency) " +
      "values ('" + canonicalCourse.id + "','documentation','https://example.test/invalid','free','" + ids.admin + "',5,'USD')"
    ),
    /violates check constraint/i,
  );
  await assert.rejects(
    db.query(
      "insert into public.asikon_learning_resources(course_id,resource_type,source_url,access_model,added_by,roadmap_order) " +
      "values ('" + canonicalCourse.id + "','documentation','https://example.test/invalid-order','free','" + ids.admin + "',-1)"
    ),
    /violates check constraint/i,
  );

  await db.close();
});
