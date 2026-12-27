export type Kind = "strength" | "cardio" | "other";
export type User = { id: string; name: string; email: string };
export type Exercise = { id: string; name: string; muscle: string };
export type SetEntry = { exercise: string; reps: number; weight: number };
export type Activity = {
  id: string;
  title: string;
  kind: Kind;
  day: string;
  minutes: number;
  notes: string;
  sets: SetEntry[];
};
export type PlanExercise = SetEntry & { sets: number };
export type Plan = {
  id: string;
  title: string;
  description: string;
  exercises: PlanExercise[];
};
export const kinds: Record<Kind, string> = {
  strength: "Krafttraining",
  cardio: "Cardio",
  other: "Sonstiges",
};
export function dateKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function localDate(key: string) {
  return new Date(key + "T12:00:00");
}
export function niceDate(key: string) {
  return localDate(key).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
export const number = (v: number) =>
  v.toLocaleString("de-DE", { maximumFractionDigits: 1 });
export function volume(a: Activity) {
  return a.sets.reduce((n, s) => n + s.weight * s.reps, 0);
}
export function streak(activities: Activity[]) {
  const days = new Set(activities.map((a) => a.day));
  const d = new Date();
  if (!days.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dateKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export type PersonalActivity = {
  id: string;
  name: string;
  color: string;
  checkins: { day: string }[];
};
