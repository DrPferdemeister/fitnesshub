import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const day = "2026-12-28";
await db.exec(`create role anon; create role authenticated;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;`);
for (const name of ["20261227000000_fitnesshub.sql","20261228104739_fitnesshub_community_profiles.sql"])
  await db.exec(await readFile(new URL("../supabase/migrations/"+name,import.meta.url),"utf8"));
await db.query("insert into auth.users(id) values ($1),($2)",[a,b]);
async function asUser(id) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  await db.exec("set role authenticated");
}
async function asAnon() {
  await db.exec("reset role; set role anon");
}
const snapshot = async id => (await db.query("select fh_profile_snapshot($1,'2026-12-01','2026-12-28') as snapshot",[id])).rows[0].snapshot;
test("profiles private by default, visibility opt-in with private field redaction", async () => {
  await asUser(a);
  await db.query("insert into fh_profiles(display_name) values ('Alex')");
  assert.equal((await db.query("select is_public from fh_profiles")).rows[0].is_public,false);
  const habit=(await db.query("insert into fh_personal_activities(name,color) values('Dehnen','#55dca0') returning id")).rows[0].id;
  await db.query("insert into fh_checkins(activity_id,day) values($1,$2)",[habit,day]);
  await db.query("insert into fh_workouts(title,kind,day,minutes,notes) values('PRIVATE_TITLE','cardio',$1,25,'PRIVATE_NOTES')",[day]);
  await db.query("insert into fh_workouts(title,kind,day,minutes,sets) values('PRIVATE_STRENGTH','strength',$1,30,$2)",[day,JSON.stringify([{exercise:"PRIVATE_EXERCISE",reps:8,weight:25}])]);
  assert.equal((await snapshot(a)).stats.training_minutes,55);
  await asUser(b);
  await db.query("insert into fh_profiles(display_name) values ('Bea')");
  assert.equal((await db.query("select * from fh_profiles where user_id=$1",[a])).rows.length,0);
  await assert.rejects(snapshot(a),e=>e.code==="42501");
  await assert.rejects(db.query("insert into fh_profiles(user_id,display_name,is_public) values($1,'Spoof',true)",[a]),e=>e.code==="42501");
  await asUser(a);
  await db.query("update fh_profiles set is_public=true where user_id=$1",[a]);
  await asUser(b);
  assert.equal((await db.query("select * from fh_profiles where user_id=$1",[a])).rows.length,1);
  const data=await snapshot(a);
  assert.deepEqual(data.stats,{active_days:1,checkins:1,workouts:2,training_minutes:55});
  assert.equal(data.activities[0].name,"Dehnen");
  assert.deepEqual(data.activities[0].checkins,[day]);
  assert.equal(data.workout_days.length,2);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE_|notes|sets|email/);
  for (const table of ["fh_workouts","fh_personal_activities","fh_checkins","fh_plans","fh_exercises"])
    assert.equal((await db.query("select * from "+table+" where user_id=$1",[a])).rows.length,0);
  assert.equal((await db.query("update fh_profiles set is_public=false where user_id=$1 returning user_id",[a])).rows.length,0);
  await assert.rejects(db.query("select fh_profile_snapshot($1,'2020-01-01','2026-12-28')",[a]),e=>e.code==="22023");
  await asUser(a);
  await db.query("update fh_profiles set is_public=false where user_id=$1",[a]);
  await asUser(b);
  await assert.rejects(snapshot(a),e=>e.code==="42501");
  assert.equal((await db.query("select * from fh_profiles where user_id=$1",[a])).rows.length,0);
});
test("anonymous users cannot read profiles or execute snapshot RPC", async () => {
  await asAnon();
  await assert.rejects(db.query("select * from fh_profiles"),e=>e.code==="42501");
  await assert.rejects(snapshot(a),e=>e.code==="42501");
});
test.after(async()=>db.close());
