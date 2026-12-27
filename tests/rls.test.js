import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const day = "2026-12-27";
const tables = [
  "fh_exercises",
  "fh_workouts",
  "fh_plans",
  "fh_personal_activities",
  "fh_checkins",
];
const db = new PGlite();
const sql = await readFile(
  new URL(
    "../supabase/migrations/20261227000000_fitnesshub.sql",
    import.meta.url,
  ),
  "utf8",
);
// Actual PostgreSQL engine; Supabase-specific auth role/function mocked only.
await db.exec(`create role anon; create role authenticated;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;`);
await db.exec(sql);
await db.query("insert into auth.users(id) values ($1),($2)", [a, b]);
async function asUser(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec("set role authenticated");
}
async function asAnon() {
  await db.exec("reset role; set role anon");
}
const one = async (q, values = []) => (await db.query(q, values)).rows[0];
const count = async (table) =>
  Number((await one("select count(*) as n from public." + table)).n);
const ids = {};
test("RLS Enabled, anonymous grants revoked for all five tables", async () => {
  const flags = await db.query(
    "select relname,relrowsecurity from pg_class where relname=any($1::text[])",
    [tables],
  );
  assert.equal(flags.rows.filter((r) => r.relrowsecurity).length, 5);
  await asAnon();
  for (const table of tables)
    await assert.rejects(
      db.query("select * from public." + table),
      (e) => e.code === "42501",
    );
});
test("Starter exercises, own profiles and all CRUD resources", async () => {
  await asUser(a);
  assert.equal(await count("fh_exercises"), 5);
  ids.exercise = (
    await one(
      "insert into fh_exercises(name,muscle) values ('Rudern','Rücken') returning id",
    )
  ).id;
  ids.workout = (
    await one(
      "insert into fh_workouts(title,kind,day,minutes,sets) values ('Push','strength',$1,60,$2) returning id",
      [day, JSON.stringify([{ exercise: "Bankdrücken", reps: 8, weight: 60 }])],
    )
  ).id;
  ids.plan = (
    await one(
      "insert into fh_plans(title,exercises) values ('Push',$1) returning id",
      [
        JSON.stringify([
          { exercise: "Bankdrücken", reps: 8, weight: 60, sets: 3 },
        ]),
      ],
    )
  ).id;
  ids.habit = (
    await one(
      "insert into fh_personal_activities(name,color) values ('Vitamine','#61a8fa') returning id",
    )
  ).id;
  await db.query(
    "insert into fh_checkins(activity_id,day) values ($1,$2) on conflict do nothing",
    [ids.habit, day],
  );
  await db.query(
    "insert into fh_checkins(activity_id,day) values ($1,$2) on conflict do nothing",
    [ids.habit, day],
  );
  assert.equal(await count("fh_checkins"), 1);
  assert.equal(
    (
      await one(
        "update fh_personal_activities set name='Vitamine einnehmen' where id=$1 returning name",
        [ids.habit],
      )
    ).name,
    "Vitamine einnehmen",
  );
});
test("User B cannot read, edit or delete User A's workouts, plans, activities or check-ins", async () => {
  await asUser(b);
  assert.equal(await count("fh_exercises"), 5);
  for (const [table, field] of [
    ["fh_exercises", "exercise"],
    ["fh_workouts", "workout"],
    ["fh_plans", "plan"],
    ["fh_personal_activities", "habit"],
  ]) {
    assert.equal(
      (await db.query("select * from " + table + " where id=$1", [ids[field]]))
        .rows.length,
      0,
    );
    assert.equal(
      (
        await db.query("delete from " + table + " where id=$1 returning id", [
          ids[field],
        ])
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await db.query(
          "update " + table + " set user_id=$1 where id=$2 returning id",
          [b, ids[field]],
        )
      ).rows.length,
      0,
    );
  }
  assert.equal(await count("fh_checkins"), 0);
  assert.equal(
    (
      await db.query(
        "delete from fh_checkins where activity_id=$1 returning activity_id",
        [ids.habit],
      )
    ).rows.length,
    0,
  );
});
test("No owner spoofing and no cross-user check-in, even through direct database requests", async () => {
  await asUser(b);
  await assert.rejects(
    db.query(
      "insert into fh_personal_activities(user_id,name,color) values ($1,'fake','#55dca0')",
      [a],
    ),
    (e) => e.code === "42501",
  );
  await assert.rejects(
    db.query(
      "insert into fh_checkins(activity_id,day) values ($1,'2026-12-26')",
      [ids.habit],
    ),
    (e) => e.code === "23503",
  );
  const own = (
    await one(
      "insert into fh_personal_activities(name,color) values('B activity','#55dca0') returning id",
    )
  ).id;
  await assert.rejects(
    db.query("update fh_personal_activities set user_id=$1 where id=$2", [
      a,
      own,
    ]),
    (e) => e.code === "42501",
  );
  await assert.rejects(
    db.query(
      "insert into fh_checkins(activity_id,user_id,day) values ($1,$2,'2026-12-25')",
      [ids.habit, a],
    ),
    (e) => e.code === "42501",
  );
});
test("Server-side data constraints reject invalid colors, workouts, plans and dates", async () => {
  await asUser(a);
  await assert.rejects(
    db.query(
      "insert into fh_personal_activities(name,color) values('X','red')",
    ),
    (e) => e.code === "23514",
  );
  await assert.rejects(
    db.query(
      "insert into fh_workouts(title,kind,day,minutes,sets) values('X','strength',$1,60,'[]')",
      [day],
    ),
    (e) => e.code === "23514",
  );
  await assert.rejects(
    db.query(
      "insert into fh_workouts(title,kind,day,minutes,sets) values('X','strength',$1,60,$2)",
      [day, JSON.stringify([{ exercise: "X", reps: 8, weight: -1 }])],
    ),
    (e) => e.code === "23514",
  );
  await assert.rejects(
    db.query("insert into fh_plans(title,exercises) values('X',$1)", [
      JSON.stringify(
        Array.from({ length: 4 }, () => ({
          exercise: "X",
          reps: 5,
          weight: 0,
          sets: 30,
        })),
      ),
    ]),
    (e) => e.code === "23514",
  );
  await assert.rejects(
    db.query(
      "insert into fh_checkins(activity_id,day) values ($1,'2026-02-31')",
      [ids.habit],
    ),
    (e) => e.code === "22008",
  );
});
test("Own check-in can be undone; delete activity cascades only its check-ins", async () => {
  await asUser(a);
  await db.query("delete from fh_checkins where activity_id=$1 and day=$2", [
    ids.habit,
    day,
  ]);
  assert.equal(await count("fh_checkins"), 0);
  await db.query("insert into fh_checkins(activity_id,day) values ($1,$2)", [
    ids.habit,
    day,
  ]);
  await db.query("delete from fh_personal_activities where id=$1", [ids.habit]);
  assert.equal(await count("fh_checkins"), 0);
  assert.equal(await count("fh_personal_activities"), 0);
  await asUser(b);
  assert.equal(await count("fh_personal_activities"), 1);
});
test.after(async () => db.close());
