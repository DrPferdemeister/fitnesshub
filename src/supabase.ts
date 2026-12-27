import {
  createClient,
  type Session,
  type User as SupabaseUser,
} from "@supabase/supabase-js";
import type { User, PersonalActivity } from "./types";

const url = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
const key = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "").trim();
function validKey(value: string) {
  if (value.startsWith("sb_publishable_") && value.length > 20) return true;
  try {
    const payload = value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).role === "anon";
  } catch {
    return false;
  }
}
function validUrl(value: string) {
  try {
    const u = new URL(value);
    return (
      (u.protocol === "https:" ||
        (["localhost", "127.0.0.1"].includes(u.hostname) &&
          u.protocol === "http:")) &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      (u.pathname === "/" || u.pathname === "")
    );
  } catch {
    return false;
  }
}
export const configured = validUrl(url) && validKey(key);
export const supabase = configured
  ? createClient(url, key, {
      // PKCE keeps the authorization code tied to the initiating browser.
      // Supabase exchanges and clears the callback before emitting INITIAL_SESSION.
      auth: {
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
export const allowRegistration =
  String(import.meta.env.VITE_ALLOW_REGISTRATION ?? "true").toLowerCase() !==
  "false";
export const appUrl = () =>
  new URL(import.meta.env.BASE_URL, window.location.origin).href;
function client() {
  if (!supabase)
    throw new Error("Supabase ist noch nicht eingerichtet. Siehe README.md.");
  return supabase;
}
export function mapUser(u: SupabaseUser): User {
  const name =
    typeof u.user_metadata?.name === "string"
      ? u.user_metadata.name.trim().slice(0, 100)
      : "";
  return {
    id: u.id,
    name: name || u.email?.split("@")[0] || "FitnessHub",
    email: u.email || "",
  };
}
export function sessionUser(s: Session | null) {
  return s?.user ? mapUser(s.user) : null;
}
function message(e: {
  message: string;
  code?: string;
  status?: number;
}): never {
  if (
    e.code === "invalid_credentials" ||
    e.message === "Invalid login credentials"
  )
    throw new Error("E-Mail oder Passwort ist falsch.");
  if (e.code === "email_not_confirmed")
    throw new Error("Bitte bestätige zuerst deine E-Mail-Adresse.");
  if (e.code === "signup_disabled")
    throw new Error("Registrierung ist deaktiviert.");
  if (e.status === 429 || e.code === "over_email_send_rate_limit")
    throw new Error("Zu viele Anfragen. Bitte versuche es später erneut.");
  if (e.code === "42501")
    throw new Error("Zugriff nicht erlaubt. Bitte melde dich erneut an.");
  if (
    e.code === "23514" ||
    e.code === "22P02" ||
    e.code === "22007" ||
    e.code === "22008"
  )
    throw new Error("Ungültige Eingabe. Überprüfe deine Daten.");
  if (e.code === "23503")
    throw new Error("Der zugehörige Eintrag ist nicht mehr verfügbar.");
  if (e.code === "PGRST116") throw new Error("Eintrag nicht gefunden.");
  if (e.code === "PGRST301" || e.status === 401)
    window.dispatchEvent(new Event("session-expired"));
  throw new Error(e.message || "Anfrage fehlgeschlagen.");
}
export async function registerUser(
  name: string,
  email: string,
  password: string,
): Promise<User | null> {
  if (!allowRegistration) throw new Error("Registrierung ist deaktiviert.");
  if (!name.trim() || name.trim().length > 100 || password.length < 12)
    throw new Error("Name und mindestens 12 Zeichen Passwort erforderlich.");
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: { data: { name: name.trim() }, emailRedirectTo: appUrl() },
  });
  if (error) message(error);
  return sessionUser(data.session);
}
export async function loginUser(
  email: string,
  password: string,
): Promise<User> {
  const { data, error } = await client().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) message(error);
  if (!data.user) throw new Error("Anmeldung fehlgeschlagen.");
  return mapUser(data.user);
}
const tables: Record<
  string,
  { table: string; columns: string; sort: string; asc: boolean }
> = {
  activities: {
    table: "fh_workouts",
    columns: "id,title,kind,day,minutes,notes,sets",
    sort: "day",
    asc: false,
  },
  exercises: {
    table: "fh_exercises",
    columns: "id,name,muscle",
    sort: "name",
    asc: true,
  },
  plans: {
    table: "fh_plans",
    columns: "id,title,description,exercises",
    sort: "title",
    asc: true,
  },
  "personal-activities": {
    table: "fh_personal_activities",
    columns: "id,name,color",
    sort: "created_at",
    asc: true,
  },
};
function values(route: string, body: unknown) {
  if (!body || typeof body !== "object") throw new Error("Ungültige Daten.");
  const b = body as Record<string, unknown>;
  const fields: Record<string, string[]> = {
    activities: ["title", "kind", "day", "minutes", "notes", "sets"],
    exercises: ["name", "muscle"],
    plans: ["title", "description", "exercises"],
    "personal-activities": ["name", "color"],
  };
  return Object.fromEntries(fields[route].map((f) => [f, b[f]]));
}
// Page all rows rather than silently truncating after PostgREST's default row limit.
async function list(
  table: string,
  columns: string,
  order: string,
  asc: boolean,
  idSort = "id",
  secondary?: string,
) {
  const c = client(),
    rows: Record<string, unknown>[] = [];
  const size = 500;
  for (let offset = 0; ; ) {
    let q = c.from(table).select(columns, { count: "exact" }).order(order, { ascending: asc });
    if (secondary) q = q.order(secondary, { ascending: false });
    if (idSort !== order) q = q.order(idSort, { ascending: true });
    const { data, error, count } = await q.range(offset, offset + size - 1);
    if (error?.code === "PGRST103" && offset > 0) break;
    if (error) message(error);
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    rows.push(...page);
    if (page.length === 0) break;
    offset += page.length;
    if (count !== null && offset >= count) break;
    if (count === null && page.length < size) break;
  }
  return rows;
}
export async function api<T>(
  url: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const c = client(),
    [route, id, resource, day] = url.split("/").filter(Boolean);
  if (route === "logout" && method === "POST") {
    const { error } = await c.auth.signOut({ scope: "local" });
    if (error) message(error);
    return { ok: true } as T;
  }
  const definition = tables[route];
  if (!definition) throw new Error("Unbekannte Ressource.");
  if (
    route === "personal-activities" &&
    id &&
    resource === "checkins" &&
    day &&
    method === "PUT"
  ) {
    const done = (body as { done?: boolean })?.done;
    if (typeof done !== "boolean" || !/^\d{4}-\d{2}-\d{2}$/.test(day))
      throw new Error("Ungültige Aktivität.");
    if (done) {
      const { error } = await c
        .from("fh_checkins")
        .upsert(
          { activity_id: id, day },
          { onConflict: "activity_id,day", ignoreDuplicates: true },
        );
      if (error) message(error);
    } else {
      const { error } = await c
        .from("fh_checkins")
        .delete()
        .eq("activity_id", id)
        .eq("day", day);
      if (error) message(error);
    }
    return { day, done } as T;
  }
  const { table, columns, sort, asc } = definition;
  if (method === "GET" && !id) {
    if (route === "personal-activities") {
      const [personal, checks] = await Promise.all([
        list(table, columns, sort, asc),
        list("fh_checkins", "activity_id,day", "day", true, "activity_id"),
      ]);
      const byId = new Map<string, { day: string }[]>();
      for (const check of checks) {
        const key = String(check.activity_id);
        const entries = byId.get(key) ?? [];
        entries.push({ day: String(check.day) });
        byId.set(key, entries);
      }
      return personal.map(
        (a) =>
          ({
            id: String(a.id),
            name: String(a.name),
            color: String(a.color),
            checkins: byId.get(String(a.id)) ?? [],
          }) satisfies PersonalActivity,
      ) as T;
    }
    return (await list(
      table,
      columns,
      sort,
      asc,
      "id",
      route === "activities" ? "created_at" : undefined,
    )) as T;
  }
  if (method === "POST" && !id) {
    const { data, error } = await c
      .from(table)
      .insert(values(route, body))
      .select(columns)
      .single();
    if (error) message(error);
    return data as T;
  }
  if (method === "PUT" && id) {
    const { data, error } = await c
      .from(table)
      .update(values(route, body))
      .eq("id", id)
      .select(columns)
      .single();
    if (error) message(error);
    return data as T;
  }
  if (method === "DELETE" && id) {
    const { data, error } = await c
      .from(table)
      .delete()
      .eq("id", id)
      .select("id")
      .single();
    if (error) message(error);
    return data as T;
  }
  throw new Error("Ungültige Anfrage.");
}
