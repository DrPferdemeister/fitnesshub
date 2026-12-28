import test from "node:test";
import assert from "node:assert/strict";
import { readMinutes, readActivity, writeValue, preferenceKey, activityKey, idleExpired, sessionIdentity } from "../src/session-idle.ts";

const store = () => {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) };
};
test("30 minute default, valid preferences only, off available", () => {
  const s = store();
  assert.equal(readMinutes("u", s), 30);
  for (const n of [0,15,30,60]) {
    writeValue(preferenceKey("u"), String(n), s);
    assert.equal(readMinutes("u", s), n);
  }
  writeValue(preferenceKey("u"), "NaN", s);
  assert.equal(readMinutes("u", s), 30);
  assert.equal(readMinutes("other", s), 30);
});
test("idle boundary, disabled timer, persisted activity and session isolation", () => {
  const s = store(), now = 100000;
  assert.equal(readActivity("s1", now, s), now);
  assert.equal(readActivity("s1", now+1800000, s), now);
  assert.equal(idleExpired(30, now, now+1799999), false);
  assert.equal(idleExpired(30, now, now+1800000), true);
  assert.equal(idleExpired(0, now, now+9000000), false);
  assert.equal(readActivity("s2", now+1800000,s), now+1800000);
  writeValue(activityKey("s1"), "999999999", s);
  assert.equal(readActivity("s1", now, s), now);
});
test("session identifier is stable across JWT refreshes and fails safely", () => {
  const jwt = claims => "x."+Buffer.from(JSON.stringify(claims)).toString("base64url")+".x";
  assert.equal(sessionIdentity(jwt({session_id:"s1", exp:1}), "u"), "s1");
  assert.equal(sessionIdentity(jwt({session_id:"s1", exp:2}), "u"), "s1");
  assert.equal(sessionIdentity("invalid", "u"), "u");
});
