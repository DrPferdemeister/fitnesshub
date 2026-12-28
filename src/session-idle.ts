// Device-local inactivity guard. Supabase still authorizes every API request.
export const IDLE_OPTIONS = [0, 15, 30, 60] as const;
export type IdleMinutes = (typeof IDLE_OPTIONS)[number];
export const DEFAULT_IDLE: IdleMinutes = 30;
const prefix = "fitnesshub:idle:v1:";
export const preferenceKey = (userId: string) => prefix + "preference:" + userId;
export const activityKey = (sessionId: string) => prefix + "activity:" + sessionId;
type StorageLike = Pick<Storage, "getItem" | "setItem">;
const memory = new Map<string, string>();

export function readValue(key: string, storage?: StorageLike): string | null {
  try {
    const value = storage?.getItem(key);
    if (value != null) return value;
  } catch { /* private browsing/storage unavailable */ }
  return memory.get(key) ?? null;
}
export function writeValue(key: string, value: string, storage?: StorageLike) {
  memory.set(key, value);
  try { storage?.setItem(key, value); } catch { /* use memory fallback */ }
}
export function readMinutes(userId: string, storage?: StorageLike): IdleMinutes {
  const raw = readValue(preferenceKey(userId), storage);
  const number = raw === null ? DEFAULT_IDLE : Number(raw);
  return IDLE_OPTIONS.includes(number as IdleMinutes) ? number as IdleMinutes : DEFAULT_IDLE;
}
export function readActivity(sessionId: string, now: number, storage?: StorageLike): number {
  const raw = readValue(activityKey(sessionId), storage);
  const value = raw === null ? NaN : Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > now) {
    writeValue(activityKey(sessionId), String(now), storage);
    return now;
  }
  return value;
}
export function idleExpired(minutes: IdleMinutes, lastActivity: number, now: number) {
  return minutes !== 0 && now - lastActivity >= minutes * 60_000;
}
export function sessionIdentity(accessToken: string, fallback: string) {
  // This identifier only scopes a local timer; it never grants permissions.
  try {
    const payload = JSON.parse(atob(accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.session_id === "string" && payload.session_id ? payload.session_id : fallback;
  } catch { return fallback; }
}
export function browserStorage(): StorageLike | undefined {
  try { return window.localStorage; } catch { return undefined; }
}
