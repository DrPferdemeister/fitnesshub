import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Activity as Pulse,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  Plus,
  Search,
  Target,
  Trash2,
  Trophy,
  X,
  HeartPulse,
  Footprints,
  Settings2,
  Users,
  Pencil,
} from "lucide-react";
import {
  kinds,
  dateKey,
  localDate,
  niceDate,
  number,
  streak,
  volume,
  type User,
  type Activity,
  type Exercise,
  type Plan,
  type Kind,
  type SetEntry,
  type PlanExercise,
  type PersonalActivity,
} from "./types";
import "./styles.css";
import { Community } from "./community";
import { Admin, defaults, type AppSettings } from "./admin";
import { ShieldCheck } from "lucide-react";
import {
  IDLE_OPTIONS, type IdleMinutes, preferenceKey, activityKey, readMinutes,
  readActivity, idleExpired, sessionIdentity, browserStorage, writeValue,
} from "./session-idle";
import {
  api,
  supabase,
  configured,
  allowRegistration,
  registerUser,
  loginUser,
  sessionUser,
} from "./supabase";
type Page =
  | "overview"
  | "workouts"
  | "exercises"
  | "plans"
  | "stats"
  | "personal"
  | "community"
  | "admin";
const nav = [
  { id: "overview", label: "Übersicht", icon: LayoutGrid },
  { id: "personal", label: "Aktivitäten", icon: ListChecks },
  { id: "workouts", label: "Trainingslog", icon: Pulse },
  { id: "exercises", label: "Übungen", icon: Dumbbell },
  { id: "plans", label: "Trainingspläne", icon: ListChecks },
  { id: "stats", label: "Statistiken", icon: ChartNoAxesCombined },
  { id: "community", label: "Community", icon: Users },
  { id: "admin", label: "Administration", icon: ShieldCheck },
] as const;
const icons = {
  strength: Dumbbell,
  cardio: HeartPulse,
  other: Footprints,
};
const getPage = (): Page =>
  nav.some((n) => n.id === location.hash.slice(1))
    ? (location.hash.slice(1) as Page)
    : "overview";
function Logo() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <Pulse size={22} />
      </div>
      <span>
        fitness<span className="accent">hub</span>
        <small>PERSONAL ACTIVITY LOG</small>
      </span>
    </div>
  );
}
function Empty({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Target size={23} />
      </div>
      <p>{children}</p>
      {action}
    </div>
  );
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onClose]);
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="iconbtn" aria-label="Schließen" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Auth({ onLogin, idleNotice = false, settings }: { settings: AppSettings; onLogin: (u: User) => void; idleNotice?: boolean }) {
  const [register, setRegister] = useState(false),
    [notice, setNotice] = useState(() => {
      const p = new URLSearchParams(location.search);
      return p.has("code") || p.has("error")
        ? "Wenn die E-Mail bereits bestätigt wurde, melde dich mit deinem Passwort an. Bestätigungslinks möglichst im selben Browser öffnen."
        : idleNotice ? "Du wurdest wegen Inaktivität abgemeldet. Melde dich erneut an." : "";
    }),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  const allowed = allowRegistration && settings.registration_enabled;
  useEffect(()=>{if(!allowed)setRegister(false)},[allowed]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      setNotice("");
      if (register) {
        const user = await registerUser(name, email, password);
        if (user) onLogin(user);
        else {
          setRegister(false);
          setPassword("");
          setNotice(
            "Bitte bestätige deine E-Mail-Adresse und melde dich anschließend an.",
          );
        }
      } else onLogin(await loginUser(email, password));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <div className="auth-intro">
        <Logo />
        <div>
          <div className="eyebrow">
            <span className="status-dot" /> DEIN TRAINING. DEIN FORTSCHRITT.
          </div>
          <h1>
            Jeder Tag zählt<span className="accent">.</span>
          </h1>
          <p>
            Erfasse deine Aktivitäten, entwickle Routinen und verfolge deine
            Fortschritte an einem Ort.
          </p>
          <div className="auth-graphic">
            {Array.from({ length: 105 }, (_, i) => (
              <i
                key={i}
                style={{
                  opacity: [0.12, 0.25, 0.5, 0.75, 1][(i * 7 + (i % 9)) % 5],
                }}
              />
            ))}
          </div>
        </div>
        <span className="muted">FitnessHub · Personal Activity Log</span>
      </div>
      <section className="auth-form">
        <Logo />
        <h2>{register ? "Konto erstellen" : "Willkommen zurück"}</h2>
        <p className="muted">
          {register
            ? "Starte dein persönliches Aktivitätslog."
            : "Melde dich bei FitnessHub an."}
        </p>
        <form onSubmit={submit}>
          {register && (
            <label>
              Name
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </label>
          )}
          <label>
            E-Mail
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </label>
          <label>
            Passwort
            <input
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              required
              minLength={register ? 12 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {register && <small className="muted">Mindestens 12 Zeichen</small>}
          {notice && (
            <p className="auth-notice" role="status">
              {notice}
            </p>
          )}
          {err && (
            <p role="alert" className="error">
              {err}
            </p>
          )}
          <button className="primary full" disabled={busy}>
            {busy
              ? "Bitte warten …"
              : register
                ? "Konto erstellen"
                : "Anmelden"}
            <ArrowRight size={17} />
          </button>
        </form>
        {allowed && (
          <button
            className="link"
            onClick={() => {
              setRegister(!register);
              setErr("");
              setNotice("");
            }}
          >
            {register
              ? "Bereits ein Konto? Anmelden"
              : "Neu hier? Konto erstellen"}
          </button>
        )}
      </section>
    </div>
  );
}
function PersonalCalendar({
  personal,
  workouts,
  selected,
  onDay,
  onToggle,
  onAdd,
  pending,
}: {
  personal: PersonalActivity[];
  workouts: Activity[];
  selected: string | null;
  onDay: (day: string) => void;
  onToggle: (activity: PersonalActivity, day: string) => void;
  onAdd: () => void;
  pending: Set<string>;
}) {
  const today = dateKey();
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12),
  );
  const monthStart = dateKey(month);
  const scrollRef = useRef<HTMLDivElement>(null);
  const days = Array.from(
    {
      length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(),
    },
    (_, i) =>
      dateKey(new Date(month.getFullYear(), month.getMonth(), i + 1, 12)),
  );
  const currentMonth = today.startsWith(monthStart.slice(0, 7));
  const changeMonth = (offset: number) =>
    setMonth(
      (old) => new Date(old.getFullYear(), old.getMonth() + offset, 1, 12),
    );
  const checkins = useMemo(
    () =>
      new Map(
        personal.map((a) => [a.id, new Set(a.checkins.map((c) => c.day))]),
      ),
    [personal],
  );
  const workoutDays = useMemo(
    () => new Set(workouts.map((w) => w.day)),
    [workouts],
  );
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const target = el.querySelector<HTMLElement>('[data-today="true"]');
    if (currentMonth && target)
      el.scrollLeft = Math.max(0, target.offsetLeft - el.clientWidth + 85);
    else el.scrollLeft = 0;
  }, [monthStart, currentMonth]);
  const rows = [
    {
      id: "workouts",
      name: "Workout",
      color: "#55dca0",
      done: workoutDays,
      automatic: true,
    },
    ...personal.map((a) => ({
      id: a.id,
      name: a.name,
      color: a.color,
      done: checkins.get(a.id) ?? new Set<string>(),
      automatic: false,
    })),
  ];
  const count = rows.reduce(
    (n, r) => n + days.filter((d) => r.done.has(d)).length,
    0,
  );
  return (
    <section className="panel personal-calendar">
      <div className="section-head calendar-head">
        <div>
          <h2>Aktivitätskalender</h2>
          <p className="muted">
            Jede Spalte ein Tag. Jede Zeile eine Aktivität.
          </p>
        </div>
        <button className="primary small" onClick={onAdd}>
          <Plus size={16} /> Aktivität anlegen
        </button>
      </div>
      <div className="calendar-toolbar">
        <div className="year-controls">
          <button
            className="iconbtn"
            aria-label="Vorheriger Monat"
            onClick={() => changeMonth(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <strong>
            {month.toLocaleDateString("de-DE", {
              month: "long",
              year: "numeric",
            })}
          </strong>
          <button
            className="iconbtn"
            aria-label="Nächster Monat"
            onClick={() => changeMonth(1)}
            disabled={currentMonth}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <div className="calendar-today">
          <span className="muted">{count} erledigt in diesem Monat</span>
          <button
            className="secondary small"
            onClick={() => {
              setMonth(
                new Date(
                  new Date().getFullYear(),
                  new Date().getMonth(),
                  1,
                  12,
                ),
              );
              onDay(today);
              const el = scrollRef.current;
              const target = el?.querySelector<HTMLElement>(
                '[data-today="true"]',
              );
              if (el && target)
                el.scrollLeft = Math.max(
                  0,
                  target.offsetLeft - el.clientWidth + 85,
                );
            }}
          >
            Heute
          </button>
        </div>
      </div>
      <div className="matrix-scroll" ref={scrollRef}>
        <table className="matrix">
          <thead>
            <tr>
              <th scope="col" className="matrix-label">
                Aktivität
              </th>
              {days.map((d) => (
                <th
                  key={d}
                  scope="col"
                  data-today={d === today}
                  className={d === today ? "today-column" : ""}
                >
                  <button
                    className={
                      selected === d ? "day-label selected-day" : "day-label"
                    }
                    onClick={() => onDay(d)}
                    aria-label={niceDate(d)}
                    title={niceDate(d)}
                  >
                    <span>
                      {localDate(d)
                        .toLocaleDateString("de-DE", { weekday: "short" })
                        .replace(".", "")}
                    </span>
                    <strong>{Number(d.slice(-2))}</strong>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="matrix-label">
                  <span
                    className="activity-color"
                    style={{ background: row.color }}
                  />
                  <span className="matrix-name" title={row.name}>
                    {row.name}
                  </span>
                  {row.automatic && (
                    <span
                      className="auto-label"
                      title="Automatisch aus dem Trainingslog"
                    >
                      Auto
                    </span>
                  )}
                </th>
                {days.map((d) => {
                  const done = row.done.has(d),
                    key = row.id + ":" + d,
                    future = d > today;
                  return (
                    <td
                      key={d}
                      className={
                        (d === today ? "today-column " : "") +
                        (selected === d ? "selected-column" : "")
                      }
                    >
                      <button
                        className={
                          "matrix-cell " +
                          (done ? "completed" : "") +
                          (future ? " future" : "")
                        }
                        style={
                          done
                            ? {
                                backgroundColor: row.color,
                                borderColor: row.color,
                              }
                            : undefined
                        }
                        disabled={
                          pending.has(key) || (!row.automatic && future)
                        }
                        aria-pressed={done}
                        aria-label={
                          row.name +
                          " am " +
                          niceDate(d) +
                          (done ? ": erledigt" : ": offen")
                        }
                        title={
                          row.name +
                          " · " +
                          niceDate(d) +
                          (done ? " · erledigt" : " · offen")
                        }
                        onClick={() => {
                          onDay(d);
                          if (!row.automatic)
                            onToggle(personal.find((a) => a.id === row.id)!, d);
                        }}
                      >
                        {done && <Check size={12} strokeWidth={3} />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {personal.length === 0 && (
        <div className="matrix-empty">
          <span>
            Lege deine erste eigene Aktivität an – z. B. Vitamine, Dehnen oder
            Lesen.
          </span>
          <button className="link" onClick={onAdd}>
            <Plus size={15} /> Aktivität anlegen
          </button>
        </div>
      )}
      <div className="heat-footer">
        <span>
          Tippe auf einen Block zum Abhaken. Workout-Tage kommen automatisch aus
          dem Trainingslog.
        </span>
        <div className="legend">
          <i className="level-0" /> Offen{" "}
          <i style={{ background: "#55dca0" }} /> Erledigt
        </div>
      </div>
    </section>
  );
}
const activityColors = [
  "#55dca0",
  "#61a8fa",
  "#f3bb68",
  "#b499f5",
  "#f18b9d",
  "#42d4d7",
  "#cacf72",
  "#b8c5d4",
];
function PersonalActivityForm({
  initial,
  onSave,
  onClose,
}: {
  initial?: PersonalActivity;
  onSave: (v: { name: string; color: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? ""),
    [color, setColor] = useState(initial?.color ?? activityColors[0]),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  return (
    <Modal
      title={initial ? "Aktivität bearbeiten" : "Eigene Aktivität anlegen"}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            await onSave({ name, color });
            onClose();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Name
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="z. B. Vitamine einnehmen"
          />
        </label>
        <fieldset>
          <legend className="muted">Farbe im Kalender</legend>
          <div className="color-options">
            {activityColors.map((c) => (
              <button
                type="button"
                key={c}
                className={"color-choice " + (color === c ? "chosen" : "")}
                style={{ background: c }}
                aria-label={"Farbe " + c}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
              >
                {color === c && <Check size={18} />}
              </button>
            ))}
          </div>
        </fieldset>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={busy}>
            <Check size={17} /> {busy ? "Speichern …" : "Speichern"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Pulse;
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="panel metric">
      <div className="metric-top">
        <span>{label}</span>
        <Icon size={18} />
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}
function ActivityList({
  items,
  onEdit,
  onDelete,
  empty = "Noch keine Aktivitäten erfasst.",
}: {
  items: Activity[];
  onEdit: (a: Activity) => void;
  onDelete: (a: Activity) => void;
  empty?: string;
}) {
  return items.length ? (
    <div className="activity-list">
      {items.map((a) => {
        const Icon = icons[a.kind];
        return (
          <article className="activity-row" key={a.id}>
            <div className={"activity-icon " + a.kind}>
              <Icon size={20} />
            </div>
            <div className="activity-main">
              <strong>{a.title}</strong>
              <div className="muted">
                {kinds[a.kind]} · {niceDate(a.day)}
                {a.kind === "strength"
                  ? " · " +
                    a.sets.length +
                    (a.sets.length === 1 ? " Satz" : " Sätze")
                  : ""}
              </div>
              {a.notes && <p className="activity-notes">{a.notes}</p>}
            </div>
            <div className="activity-time">
              <Clock size={15} />
              {a.minutes} Min.
            </div>
            <button
              className="iconbtn"
              title="Bearbeiten"
              aria-label={a.title + " bearbeiten"}
              onClick={() => onEdit(a)}
            >
              <Pencil size={15} />
            </button>
            <button
              className="iconbtn danger"
              title="Löschen"
              aria-label={a.title + " löschen"}
              onClick={() => onDelete(a)}
            >
              <Trash2 size={15} />
            </button>
          </article>
        );
      })}
    </div>
  ) : (
    <Empty>{empty}</Empty>
  );
}
function WorkoutForm({
  initial,
  exercises,
  kind,
  day,
  plan,
  onSave,
  onClose,
}: {
  initial?: Activity;
  exercises: Exercise[];
  kind: Kind;
  day?: string;
  plan?: Plan;
  onSave: (v: Omit<Activity, "id">) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? plan?.title ?? ""),
    [type, setType] = useState<Kind>(initial?.kind ?? kind),
    [date, setDate] = useState(initial?.day ?? day ?? dateKey()),
    [minutes, setMinutes] = useState(initial?.minutes ?? 60),
    [notes, setNotes] = useState(initial?.notes ?? ""),
    [sets, setSets] = useState<SetEntry[]>(
      initial?.sets ??
        plan?.exercises.flatMap((x) =>
          Array.from({ length: x.sets }, () => ({
            exercise: x.exercise,
            reps: x.reps,
            weight: x.weight,
          })),
        ) ?? [{ exercise: exercises[0]?.name ?? "", reps: 10, weight: 0 }],
    ),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await onSave({
        title,
        kind: type,
        day: date,
        minutes,
        notes,
        sets: type === "strength" ? sets : [],
      });
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function update(i: number, s: Partial<SetEntry>) {
    setSets((old) => old.map((v, j) => (j === i ? { ...v, ...s } : v)));
  }
  return (
    <Modal
      title={initial ? "Training bearbeiten" : "Training erfassen"}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <label>
          Titel
          <input
            autoFocus
            required
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="z. B. Oberkörper"
          />
        </label>
        <div className="form-grid">
          <label>
            Sportart
            <select
              value={type}
              onChange={(e) => setType(e.target.value as Kind)}
            >
              {Object.entries(kinds).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Datum
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Dauer (Min.)
            <input
              type="number"
              min={1}
              max={1440}
              required
              value={minutes}
              onChange={(e) => setMinutes(+e.target.value)}
            />
          </label>
        </div>
        {type === "strength" && (
          <>
            <div className="section-head">
              <h3>Sätze</h3>
              <button
                type="button"
                className="secondary small"
                onClick={() =>
                  setSets([
                    ...sets,
                    {
                      exercise: sets.at(-1)?.exercise ?? "",
                      reps: 10,
                      weight: 0,
                    },
                  ])
                }
                disabled={sets.length >= 100}
              >
                <Plus size={15} /> Satz
              </button>
            </div>
            <datalist id="exercise-options">
              {exercises.map((x) => (
                <option key={x.id} value={x.name} />
              ))}
            </datalist>
            {sets.map((s, i) => (
              <div className="set-row" key={i}>
                <label>
                  Übung
                  <input
                    required
                    list="exercise-options"
                    value={s.exercise}
                    onChange={(e) => update(i, { exercise: e.target.value })}
                  />
                </label>
                <label>
                  Wdh.
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={s.reps}
                    onChange={(e) => update(i, { reps: +e.target.value })}
                  />
                </label>
                <label>
                  kg
                  <input
                    type="number"
                    min={0}
                    max={1500}
                    step="0.1"
                    required
                    value={s.weight}
                    onChange={(e) => update(i, { weight: +e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="iconbtn danger"
                  disabled={sets.length === 1}
                  onClick={() => setSets(sets.filter((_, j) => i !== j))}
                  aria-label="Satz entfernen"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </>
        )}
        <label>
          Notizen
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={4000}
          />
        </label>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={busy}>
            <Check size={17} />
            {busy ? "Speichern …" : "Speichern"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function ExerciseForm({
  initial,
  onSave,
  onClose,
}: {
  initial?: Exercise;
  onSave: (v: Omit<Exercise, "id">) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? ""),
    [muscle, setMuscle] = useState(initial?.muscle ?? "Brust"),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal
      title={initial ? "Übung bearbeiten" : "Neue Übung"}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onSave({ name, muscle });
            onClose();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Name
          <input
            autoFocus
            required
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Muskelgruppe
          <input
            list="muscles"
            required
            value={muscle}
            maxLength={100}
            onChange={(e) => setMuscle(e.target.value)}
          />
          <datalist id="muscles">
            {[
              "Brust",
              "Rücken",
              "Beine",
              "Schulter",
              "Arme",
              "Core",
              "Ganzkörper",
            ].map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </label>
        {err && <p className="error">{err}</p>}
        <button className="primary full" disabled={busy}>
          Speichern
        </button>
      </form>
    </Modal>
  );
}
function PlanForm({
  initial,
  exercises,
  onSave,
  onClose,
}: {
  initial?: Plan;
  exercises: Exercise[];
  onSave: (v: Omit<Plan, "id">) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? ""),
    [description, setDescription] = useState(initial?.description ?? ""),
    [rows, setRows] = useState<PlanExercise[]>(
      initial?.exercises ?? [
        { exercise: exercises[0]?.name ?? "", sets: 3, reps: 10, weight: 0 },
      ],
    ),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  function update(i: number, s: Partial<PlanExercise>) {
    setRows(rows.map((v, j) => (i === j ? { ...v, ...s } : v)));
  }
  return (
    <Modal
      title={initial ? "Plan bearbeiten" : "Trainingsplan erstellen"}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            if (rows.reduce((n, r) => n + r.sets, 0) > 100)
              throw new Error("Maximal 100 Sätze pro Plan.");
            await onSave({ title, description, exercises: rows });
            onClose();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Name
          <input
            autoFocus
            required
            value={title}
            maxLength={100}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Beschreibung
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={4000}
          />
        </label>
        <datalist id="plan-options">
          {exercises.map((x) => (
            <option key={x.id} value={x.name} />
          ))}
        </datalist>
        {rows.map((r, i) => (
          <div className="set-row plan-row" key={i}>
            <label>
              Übung
              <input
                required
                list="plan-options"
                value={r.exercise}
                onChange={(e) => update(i, { exercise: e.target.value })}
              />
            </label>
            <label>
              Sätze
              <input
                required
                type="number"
                min={1}
                max={30}
                value={r.sets}
                onChange={(e) => update(i, { sets: +e.target.value })}
              />
            </label>
            <label>
              Wdh.
              <input
                required
                type="number"
                min={1}
                max={1000}
                value={r.reps}
                onChange={(e) => update(i, { reps: +e.target.value })}
              />
            </label>
            <label>
              kg
              <input
                required
                type="number"
                min={0}
                max={1500}
                step="0.1"
                value={r.weight}
                onChange={(e) => update(i, { weight: +e.target.value })}
              />
            </label>
            <button
              type="button"
              className="iconbtn danger"
              disabled={rows.length === 1}
              onClick={() => setRows(rows.filter((_, j) => i !== j))}
              aria-label="Übung entfernen"
            >
              <X size={15} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="secondary"
          disabled={rows.length >= 40}
          onClick={() =>
            setRows([
              ...rows,
              {
                exercise: exercises[0]?.name ?? "",
                sets: 3,
                reps: 10,
                weight: 0,
              },
            ])
          }
        >
          <Plus size={16} /> Übung
        </button>
        {err && <p className="error">{err}</p>}
        <button className="primary full" disabled={busy}>
          Plan speichern
        </button>
      </form>
    </Modal>
  );
}
function WeeklyChart({ activities }: { activities: Activity[] }) {
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = new Date();
    end.setHours(12, 0, 0, 0);
    end.setDate(end.getDate() - ((end.getDay() + 6) % 7) - 7 * (7 - i));
    const start = dateKey(end);
    end.setDate(end.getDate() + 6);
    return {
      start,
      end: dateKey(end),
      label: localDate(start).toLocaleDateString("de-DE", {
        day: "numeric",
        month: "numeric",
      }),
    };
  }).map((w) => ({
    ...w,
    minutes: activities
      .filter((a) => a.day >= w.start && a.day <= w.end)
      .reduce((n, a) => n + a.minutes, 0),
  }));
  const max = Math.max(60, ...weeks.map((w) => w.minutes));
  return (
    <section className="panel chart-panel">
      <div className="section-head">
        <div>
          <h2>Trainingszeit</h2>
          <p className="muted">Letzte 8 Kalenderwochen · Minuten</p>
        </div>
        <ChartNoAxesCombined size={19} className="muted" />
      </div>
      <div className="bar-chart">
        {weeks.map((w, i) => (
          <div className="bar-col" key={w.start}>
            <span>{w.minutes}</span>
            <div className="bar-track">
              <div
                className={i === 7 ? "bar current" : "bar"}
                style={{
                  height:
                    Math.max(w.minutes ? 3 : 0, (w.minutes / max) * 100) + "%",
                }}
              />
            </div>
            <small>{w.label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
function Breakdown({ activities }: { activities: Activity[] }) {
  const total = activities.reduce((n, a) => n + a.minutes, 0);
  return (
    <section className="panel breakdown">
      <h2>Sportarten</h2>
      <p className="muted">Verteilung nach Trainingszeit</p>
      {(Object.keys(kinds) as Kind[]).map((k) => {
        const mins = activities
          .filter((a) => a.kind === k)
          .reduce((n, a) => n + a.minutes, 0);
        const Icon = icons[k];
        return (
          <div className="break-item" key={k}>
            <div>
              <Icon size={16} />
              <span>{kinds[k]}</span>
              <strong>{mins} Min.</strong>
            </div>
            <div className="progress">
              <i
                className={k}
                style={{ width: (total ? (mins / total) * 100 : 0) + "%" }}
              />
            </div>
          </div>
        );
      })}
    </section>
  );
}
function Stats({ activities }: { activities: Activity[] }) {
  const [period, setPeriod] = useState("all");
  const now = new Date();
  const cutoff = new Date();
  cutoff.setDate(now.getDate() - 29);
  const selected = activities.filter(
    (a) =>
      period === "all" ||
      (period === "month"
        ? a.day >= dateKey(cutoff) && a.day <= dateKey(now)
        : a.day.startsWith(String(now.getFullYear())) && a.day <= dateKey(now)),
  );
  const records = new Map<
    string,
    { name: string; weight: number; reps: number; day: string }
  >();
  selected.forEach((a) =>
    a.sets.forEach((s) => {
      const key = s.exercise.toLowerCase();
      const old = records.get(key);
      if (
        !old ||
        s.weight > old.weight ||
        (s.weight === old.weight && s.reps > old.reps)
      )
        records.set(key, {
          name: s.exercise,
          weight: s.weight,
          reps: s.reps,
          day: a.day,
        });
    }),
  );
  return (
    <>
      <div className="section-head">
        <h2>Leistungsübersicht</h2>
        <select
          className="filter"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="all">Gesamter Zeitraum</option>
          <option value="year">Dieses Jahr</option>
          <option value="month">Letzte 30 Tage</option>
        </select>
      </div>
      <div className="metrics">
        <Metric
          icon={Pulse}
          label="Einheiten"
          value={selected.length}
          detail="Erfasste Aktivitäten"
        />
        <Metric
          icon={Clock}
          label="Trainingszeit"
          value={
            number(selected.reduce((n, a) => n + a.minutes, 0) / 60) + " h"
          }
          detail="Gesamtdauer"
        />
        <Metric
          icon={Dumbbell}
          label="Trainingsvolumen"
          value={number(selected.reduce((n, a) => n + volume(a), 0)) + " kg"}
          detail="Gewicht × Wiederholungen"
        />
        <Metric
          icon={Trophy}
          label="Übungsbestwerte"
          value={records.size}
          detail="Unterschiedliche Übungen"
        />
      </div>
      <div className="dashboard-grid">
        <WeeklyChart activities={selected} />
        <Breakdown activities={selected} />
      </div>
      <section className="panel">
        <div className="section-head">
          <h2>Persönliche Bestleistungen</h2>
          <Trophy size={20} className="accent" />
        </div>
        {records.size ? (
          <div className="record-list">
            {[...records.values()]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((r) => (
                <div key={r.name}>
                  <span>
                    <strong>{r.name}</strong>
                    <small>{niceDate(r.day)}</small>
                  </span>
                  <strong>
                    {number(r.weight)} kg × {r.reps}
                  </strong>
                </div>
              ))}
          </div>
        ) : (
          <Empty>
            Erfasse Krafttraining, um deine Bestleistungen zu sehen.
          </Empty>
        )}
      </section>
    </>
  );
}
type Dialog =
  | {
      type: "workout";
      initial?: Activity;
      kind: Kind;
      day?: string;
      plan?: Plan;
    }
  | { type: "exercise"; initial?: Exercise }
  | { type: "plan"; initial?: Plan }
  | { type: "personal"; initial?: PersonalActivity };
const titles: Record<Page, [string, string]> = {
  overview: [
    "Übersicht",
    "Deine Aktivitäten und dein Training auf einen Blick.",
  ],
  workouts: ["Trainingslog", "Alle deine Trainingseinheiten an einem Ort."],
  exercises: ["Übungen", "Verwalte deine persönliche Übungsbibliothek."],
  plans: ["Trainingspläne", "Plane dein nächstes Workout."],
  stats: ["Statistiken", "Verfolge deine Trainingsleistung über die Zeit."],
  admin: ["Administration", "Verwalte FitnessHub und seine globalen Einstellungen."],
  community: ["Community", "Entdecke Profile und vergleiche eure Fortschritte."],
  personal: [
    "Aktivitäten",
    "Erstelle eigene Gewohnheiten und hake sie täglich ab.",
  ],
};
function Dashboard({ user, onLogout, idleMinutes, onIdleChange, settings, refreshSettings }: {
  settings: AppSettings; refreshSettings: () => void;
  user: User; onLogout: () => void; idleMinutes: IdleMinutes;
  onIdleChange: (minutes: IdleMinutes) => void;
}) {
  const [page, setPage] = useState<Page>(getPage),
    [activities, setActivities] = useState<Activity[]>([]),
    [personal, setPersonal] = useState<PersonalActivity[]>([]),
    [pending, setPending] = useState<Set<string>>(new Set()),
    [exercises, setExercises] = useState<Exercise[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [dialog, setDialog] = useState<Dialog | null>(null),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [day, setDay] = useState<string | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [online, setOnline] = useState(navigator.onLine),
    [confirm, setConfirm] = useState<{
      route: string;
      id: string;
      title: string;
    } | null>(null),
    [deleting, setDeleting] = useState(false);
  const [isAdmin,setIsAdmin]=useState(false);
  useEffect(()=>{let live=true;const check=()=>{void supabase?.rpc("fh_is_admin").then(({data,error})=>{if(live)setIsAdmin(!error&&data===true)})};check();window.addEventListener("focus",check);const timer=window.setInterval(check,30000);return()=>{live=false;window.removeEventListener("focus",check);clearInterval(timer)}},[user.id]);
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [a, e, p, h] = await Promise.all([
        api<Activity[]>("/activities"),
        api<Exercise[]>("/exercises"),
        api<Plan[]>("/plans"),
        api<PersonalActivity[]>("/personal-activities"),
      ]);
      setActivities(a);
      setExercises(e);
      setPlans(p);
      setPersonal(h);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    const h = () => {
      setPage(getPage());
      setSearch("");
      setFilter("all");
      setMobile(false);
    };
    const network = () => setOnline(navigator.onLine);
    window.addEventListener("hashchange", h);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      window.removeEventListener("hashchange", h);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);
  function go(p: Page) {
    location.hash = p;
    setPage(p);
    setSearch("");
    setFilter("all");
    setMobile(false);
  }
  function workout(kind: Kind = "strength") {
    setDialog({
      type: "workout",
      kind,
      day: page === "overview" ? (day ?? undefined) : undefined,
    });
  }
  function edit(a: Activity) {
    setDialog({ type: "workout", kind: a.kind, initial: a });
  }
  function remove(route: string, id: string, title: string) {
    setConfirm({ route, id, title });
  }
  async function save(route: string, id: string | undefined, v: unknown) {
    await api("/" + route + (id ? "/" + id : ""), id ? "PUT" : "POST", v);
    await load();
  }
  async function toggle(activity: PersonalActivity, day: string) {
    const key = activity.id + ":" + day;
    if (pending.has(key)) return;
    const done = !activity.checkins.some((c) => c.day === day);
    setPending((old) => new Set(old).add(key));
    setError("");
    try {
      await api(
        "/personal-activities/" + activity.id + "/checkins/" + day,
        "PUT",
        { done },
      );
      setPersonal((old) =>
        old.map((a) =>
          a.id === activity.id
            ? {
                ...a,
                checkins: done
                  ? [...a.checkins.filter((c) => c.day !== day), { day }]
                  : a.checkins.filter((c) => c.day !== day),
              }
            : a,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending((old) => {
        const next = new Set(old);
        next.delete(key);
        return next;
      });
    }
  }
  async function deleteConfirmed() {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api("/" + confirm.route + "/" + confirm.id, "DELETE");
      setConfirm(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  }
  const year = String(new Date().getFullYear());
  const annual = activities.filter(
    (a) => a.day.startsWith(year) && a.day <= dateKey(),
  );
  const visible = activities.filter(
    (a) =>
      (filter === "all" || a.kind === filter) &&
      (a.title + " " + a.notes + " " + a.sets.map((s) => s.exercise).join(" "))
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const filteredExercises = exercises.filter((e) =>
    (e.name + " " + e.muscle).toLowerCase().includes(search.toLowerCase()),
  );
  const shown = day
    ? activities.filter((a) => a.day === day)
    : activities.slice(0, 5);
  const deleteWorkout = (a: Activity) => remove("activities", a.id, a.title);
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobile ? "mobile-open" : "")}>
        <Logo />
        <div className="nav-section">WORKSPACE</div>
        <nav>
          {nav.filter(n=>n.id!=="admin"||isAdmin).map((n) => (
            <button
              key={n.id}
              className={"nav-link " + (page === n.id ? "active" : "")}
              onClick={() => go(n.id)}
            >
              <n.icon size={19} />
              <span>{n.label}</span>
              {page === n.id && <i />}
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <div className="side-summary">
            <span className="status-dot" /> Persönlicher Workspace
          </div>
          <label className="idle-setting">
            <span><Clock size={15} /> Automatisch abmelden</span>
            <select aria-label="Automatische Abmeldung" value={idleMinutes}
              onChange={(e) => onIdleChange(Number(e.target.value) as IdleMinutes)}>
              {IDLE_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>{minutes ? minutes + " Minuten Inaktivität" : "Aus"}</option>
              ))}
            </select>
          </label>
          <button
            className="profile"
            onClick={async () => {
              try {
                await api("/logout", "POST");
                onLogout();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
            title="Abmelden"
          >
            <div className="avatar">{user.name.slice(0, 2).toUpperCase()}</div>
            <div>
              <strong>{user.name}</strong>
              <small>Abmelden</small>
            </div>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {mobile && (
        <div className="mobile-backdrop" onClick={() => setMobile(false)} />
      )}
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="iconbtn mobile-menu"
              onClick={() => setMobile(!mobile)}
              aria-label="Menü öffnen"
            >
              <Menu size={23} />
            </button>
            <span>FitnessHub</span>
            <ChevronRight size={14} />
            <strong>{titles[page][0]}</strong>
          </div>
          <span className="today">
            <CalendarDays size={16} />
            {new Date().toLocaleDateString("de-DE", {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
          </span>
          {page !== "community" && page !== "admin" && <button
            className="primary top-add"
            onClick={() =>
              page === "personal" ? setDialog({ type: "personal" }) : workout()
            }
          >
            <Plus size={18} />
            <span>
              {page === "personal" ? "Neue Aktivität" : "Training erfassen"}
            </span>
          </button>}
        </header>
        <main>
          <div className="page-head">
            <div>
              <div className="eyebrow">
                <span className="status-dot" />{" "}
                {page === "overview"
                  ? "ACTIVITY JOURNAL"
                  : "FITNESSHUB / " + titles[page][0].toUpperCase()}
              </div>
              <h1>
                {page === "overview"
                  ? "Hallo, " + user.name.split(" ")[0] + "."
                  : titles[page][0]}
              </h1>
              <p>{titles[page][1]}</p>
            </div>
            {page === "exercises" ? (
              <button
                className="primary"
                onClick={() => setDialog({ type: "exercise" })}
              >
                <Plus size={17} /> Neue Übung
              </button>
            ) : page === "plans" ? (
              <button
                className="primary"
                onClick={() => setDialog({ type: "plan" })}
              >
                <Plus size={17} /> Neuer Plan
              </button>
            ) : page === "overview" ? (
              <div className="date-chip">
                <CalendarDays size={17} />
                {year}
              </div>
            ) : null}
          </div>
          {!online && (
            <div className="error">
              Offline – zum Speichern ist eine Internetverbindung erforderlich.
            </div>
          )}
          {error && (
            <div className="error" role="alert">
              {error}{" "}
              <button className="link" onClick={load}>
                Erneut laden
              </button>
            </div>
          )}
          {settings.announcement && <div className="panel admin-announcement" role="status">{settings.announcement}</div>}
          {page === "admin" ? (isAdmin ? <Admin userId={user.id} settings={settings} onChanged={refreshSettings}/> : <div className="panel empty">Kein Administratorzugriff.</div>) : page === "community" ? <Community user={user} settings={settings} /> : loading ? (
            <div className="panel empty">Aktivitäten werden geladen …</div>
          ) : (
            <>
              {page === "overview" && (
                <>
                  <PersonalCalendar
                    personal={personal}
                    workouts={activities}
                    selected={day}
                    onDay={setDay}
                    onToggle={toggle}
                    onAdd={() => setDialog({ type: "personal" })}
                    pending={pending}
                  />
                  <div className="today-summary panel">
                    <div className="section-head">
                      <div>
                        <h2>{day ? niceDate(day) : "Heute"}</h2>
                        <p className="muted">
                          {
                            personal.filter((a) =>
                              a.checkins.some(
                                (c) => c.day === (day ?? dateKey()),
                              ),
                            ).length
                          }{" "}
                          von {personal.length} eigenen Aktivitäten erledigt
                        </p>
                      </div>
                      {day && (
                        <button
                          className="secondary small"
                          onClick={() => setDay(null)}
                        >
                          Heute anzeigen
                        </button>
                      )}
                    </div>
                    <div className="today-checklist">
                      {personal.map((a) => {
                        const d = day ?? dateKey(),
                          done = a.checkins.some((c) => c.day === d);
                        return (
                          <button
                            key={a.id}
                            className={"habit-pill " + (done ? "done" : "")}
                            aria-pressed={done}
                            disabled={
                              d > dateKey() || pending.has(a.id + ":" + d)
                            }
                            onClick={() => toggle(a, d)}
                          >
                            <span
                              className="habit-pill-check"
                              style={
                                done
                                  ? {
                                      background: a.color,
                                      borderColor: a.color,
                                    }
                                  : undefined
                              }
                            >
                              {done && <Check size={14} strokeWidth={3} />}
                            </span>
                            {a.name}
                          </button>
                        );
                      })}
                      {personal.length === 0 && (
                        <p className="muted">
                          Keine eigenen Aktivitäten angelegt.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="metrics">
                    <Metric
                      icon={Pulse}
                      label="Trainings dieses Jahr"
                      value={annual.length}
                      detail={year}
                    />
                    <Metric
                      icon={Flame}
                      label="Aktuelle Streak"
                      value={
                        streak(activities) +
                        (streak(activities) === 1 ? " Tag" : " Tage")
                      }
                      detail="Aufeinanderfolgende Trainingstage"
                    />
                    <Metric
                      icon={Clock}
                      label="Trainingszeit"
                      value={
                        number(annual.reduce((n, a) => n + a.minutes, 0) / 60) +
                        " h"
                      }
                      detail="Dieses Jahr"
                    />
                    <Metric
                      icon={CalendarDays}
                      label="Aktive Tage"
                      value={new Set(annual.map((a) => a.day)).size}
                      detail="Dieses Jahr"
                    />
                  </div>
                  <div className="dashboard-grid">
                    <WeeklyChart activities={activities} />
                    <Breakdown activities={annual} />
                  </div>
                  <section className="panel">
                    <div className="section-head">
                      <div>
                        <h2>
                          {day
                            ? "Aktivitäten am " + niceDate(day)
                            : "Letzte Aktivitäten"}
                        </h2>
                        <p className="muted">
                          {day
                            ? "Trainingseinheiten an diesem Tag"
                            : "Dein aktueller Trainingsverlauf"}
                        </p>
                      </div>
                      {day ? (
                        <div className="flex gap-2">
                          <button
                            className="secondary small"
                            onClick={() => setDay(null)}
                          >
                            Alle
                          </button>
                          <button
                            className="primary small"
                            onClick={() => workout()}
                          >
                            <Plus size={16} />
                            Eintragen
                          </button>
                        </div>
                      ) : (
                        <button className="link" onClick={() => go("workouts")}>
                          Alle ansehen <ArrowRight size={15} />
                        </button>
                      )}
                    </div>
                    <ActivityList
                      items={shown}
                      onEdit={edit}
                      onDelete={deleteWorkout}
                    />
                  </section>
                </>
              )}
              {page === "personal" && (
                <section className="panel">
                  <div className="section-head">
                    <div>
                      <h2>
                        Meine Aktivitäten{" "}
                        <span className="count">{personal.length}</span>
                      </h2>
                      <p className="muted">
                        Deine Aktivitäten erscheinen automatisch im Kalender.
                      </p>
                    </div>
                  </div>
                  {personal.length ? (
                    <div className="exercise-grid">
                      {personal.map((a) => (
                        <article className="exercise-card" key={a.id}>
                          <div
                            className="activity-icon"
                            style={{
                              background: a.color + "26",
                              color: a.color,
                            }}
                          >
                            <Check size={21} />
                          </div>
                          <div>
                            <strong>{a.name}</strong>
                            <p className="muted">
                              {a.checkins.length} Tage erledigt
                            </p>
                          </div>
                          <button
                            className="iconbtn"
                            aria-label={a.name + " bearbeiten"}
                            onClick={() =>
                              setDialog({ type: "personal", initial: a })
                            }
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className="iconbtn danger"
                            aria-label={a.name + " löschen"}
                            onClick={() =>
                              remove("personal-activities", a.id, a.name)
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      action={
                        <button
                          className="primary"
                          onClick={() => setDialog({ type: "personal" })}
                        >
                          <Plus size={16} /> Aktivität anlegen
                        </button>
                      }
                    >
                      Lege deine erste Aktivität an.
                    </Empty>
                  )}
                </section>
              )}
              {page === "workouts" && (
                <>
                  <section className="panel">
                    <div className="section-head">
                      <h2>
                        Alle Einheiten{" "}
                        <span className="count">{visible.length}</span>
                      </h2>
                      <button
                        className="primary small"
                        onClick={() => {
                          setDay(null);
                          setDialog({
                            type: "workout",
                            kind: "strength",
                          });
                        }}
                      >
                        <Plus size={16} /> Erfassen
                      </button>
                    </div>
                    <div className="toolbar">
                      <div className="search">
                        <Search size={17} />
                        <input
                          aria-label="Training suchen"
                          placeholder="Training suchen …"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                      {page === "workouts" && (
                        <select
                          value={filter}
                          onChange={(e) => setFilter(e.target.value)}
                          aria-label="Sportart filtern"
                        >
                          <option value="all">Alle Sportarten</option>
                          {Object.entries(kinds).map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <ActivityList
                      items={visible}
                      onEdit={edit}
                      onDelete={deleteWorkout}
                    />
                  </section>
                </>
              )}
              {page === "exercises" && (
                <section className="panel">
                  <div className="section-head">
                    <h2>
                      Übungsbibliothek{" "}
                      <span className="count">{exercises.length}</span>
                    </h2>
                    <div className="search">
                      <Search size={17} />
                      <input
                        placeholder="Übungen suchen …"
                        aria-label="Übungen suchen"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  {filteredExercises.length ? (
                    <div className="exercise-grid">
                      {filteredExercises.map((e) => (
                        <article className="exercise-card" key={e.id}>
                          <div className="activity-icon strength">
                            <Dumbbell size={21} />
                          </div>
                          <div>
                            <strong>{e.name}</strong>
                            <p className="muted">{e.muscle}</p>
                          </div>
                          <button
                            className="iconbtn"
                            aria-label={e.name + " bearbeiten"}
                            onClick={() =>
                              setDialog({ type: "exercise", initial: e })
                            }
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className="iconbtn danger"
                            aria-label={e.name + " löschen"}
                            onClick={() => remove("exercises", e.id, e.name)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <Empty>Keine passenden Übungen.</Empty>
                  )}
                </section>
              )}
              {page === "plans" && (
                <div className="plans-grid">
                  {plans.length ? (
                    plans.map((p) => (
                      <article className="panel plan-card" key={p.id}>
                        <div className="section-head">
                          <div className="activity-icon strength">
                            <ListChecks size={21} />
                          </div>
                          <div className="flex gap-1">
                            <button
                              className="iconbtn"
                              aria-label={p.title + " bearbeiten"}
                              onClick={() =>
                                setDialog({ type: "plan", initial: p })
                              }
                            >
                              <Pencil size={17} />
                            </button>
                            <button
                              className="iconbtn danger"
                              aria-label={p.title + " löschen"}
                              onClick={() => remove("plans", p.id, p.title)}
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                        </div>
                        <h2>{p.title}</h2>
                        <p className="muted">{p.description}</p>
                        <div className="record-list">
                          {p.exercises.map((e, i) => (
                            <div key={i}>
                              <span>{e.exercise}</span>
                              <strong>
                                {e.sets} × {e.reps} · {e.weight} kg
                              </strong>
                            </div>
                          ))}
                        </div>
                        <button
                          className="secondary full"
                          onClick={() =>
                            setDialog({
                              type: "workout",
                              kind: "strength",
                              plan: p,
                            })
                          }
                        >
                          Workout starten <ArrowRight size={16} />
                        </button>
                      </article>
                    ))
                  ) : (
                    <section className="panel wide">
                      <Empty
                        action={
                          <button
                            className="primary"
                            onClick={() => setDialog({ type: "plan" })}
                          >
                            <Plus size={16} /> Plan erstellen
                          </button>
                        }
                      >
                        Erstelle deinen ersten Trainingsplan.
                      </Empty>
                    </section>
                  )}
                </div>
              )}
              {page === "stats" && <Stats activities={activities} />}
            </>
          )}
          <footer>
            FitnessHub <span>·</span> Dein persönliches Aktivitätslog
          </footer>
        </main>
      </div>
      {dialog?.type === "workout" && (
        <WorkoutForm
          initial={dialog.initial}
          exercises={exercises}
          kind={dialog.kind}
          day={dialog.day}
          plan={dialog.plan}
          onClose={() => setDialog(null)}
          onSave={(v) => save("activities", dialog.initial?.id, v)}
        />
      )}
      {dialog?.type === "exercise" && (
        <ExerciseForm
          initial={dialog.initial}
          onClose={() => setDialog(null)}
          onSave={(v) => save("exercises", dialog.initial?.id, v)}
        />
      )}
      {dialog?.type === "plan" && (
        <PlanForm
          initial={dialog.initial}
          exercises={exercises}
          onClose={() => setDialog(null)}
          onSave={(v) => save("plans", dialog.initial?.id, v)}
        />
      )}
      {dialog?.type === "personal" && (
        <PersonalActivityForm
          initial={dialog.initial}
          onClose={() => setDialog(null)}
          onSave={(v) => save("personal-activities", dialog.initial?.id, v)}
        />
      )}
      {confirm && (
        <Modal title="Eintrag löschen?" onClose={() => setConfirm(null)}>
          <div className="confirm-body">
            <p>
              „{confirm.title}“ unwiderruflich löschen?{" "}
              {confirm.route === "personal-activities" &&
                "Alle zugehörigen Häkchen werden ebenfalls gelöscht."}
            </p>
            <div className="modal-actions">
              <button className="secondary" onClick={() => setConfirm(null)}>
                Abbrechen
              </button>
              <button
                className="delete-btn"
                disabled={deleting}
                onClick={deleteConfirmed}
              >
                Löschen
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function SessionWorkspace({ user, sessionId, onLogout, onIdleLogout, settings, refreshSettings }: {
  settings: AppSettings; refreshSettings: () => void;
  user: User; sessionId: string; onLogout: () => void; onIdleLogout: () => void;
}) {
  const storage = browserStorage();
  const [minutes, setMinutes] = useState<IdleMinutes>(() => readMinutes(user.id, storage));
  const timeout = useRef(minutes);
  const last = useRef(readActivity(sessionId, Date.now(), storage));
  const [locked, setLocked] = useState(() => idleExpired(minutes, last.current, Date.now()));
  const expired = useRef(locked);
  const requested = useRef(false);
  const [logoutError, setLogoutError] = useState("");
  const [busy, setBusy] = useState(false);
  const logout = async () => {
    if (requested.current) return;
    requested.current = true;
    setBusy(true);
    setLogoutError("");
    try {
      await api("/logout", "POST");
      onIdleLogout();
    } catch (e) {
      // Keep private data hidden even if the network is down or revocation fails.
      requested.current = false;
      setLogoutError("Abmeldung noch nicht abgeschlossen. Stelle eine Internetverbindung her und versuche es erneut.");
    } finally { setBusy(false); }
  };
  useEffect(() => {
    const check = () => {
      if (expired.current) return;
      const now = Date.now();
      last.current = Math.max(last.current, readActivity(sessionId, now, storage));
      if (idleExpired(timeout.current, last.current, now)) {
        expired.current = true;
        setLocked(true);
      }
    };
    const activity = (event: Event) => {
      if (!event.isTrusted || document.visibilityState !== "visible") return;
      check(); // A late interaction must not revive an expired session.
      if (expired.current) return;
      const now = Date.now();
      if (now - last.current >= 1000) {
        last.current = now;
        writeValue(activityKey(sessionId), String(now), storage);
      }
    };
    const sync = (event: StorageEvent) => {
      if (event.key === preferenceKey(user.id)) {
        const next = readMinutes(user.id, storage);
        timeout.current = next;
        setMinutes(next);
      }
      check();
    };
    const events = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"];
    events.forEach((name) => window.addEventListener(name, activity, { passive: true }));
    window.addEventListener("storage", sync);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", check);
    const interval = window.setInterval(check, 1000);
    check();
    return () => {
      window.clearInterval(interval);
      events.forEach((name) => window.removeEventListener(name, activity));
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [sessionId, user.id]);
  useEffect(() => {
    if (locked) void logout();
  }, [locked]);
  const changeMinutes = (next: IdleMinutes) => {
    if (!IDLE_OPTIONS.includes(next) || expired.current) return;
    const now = Date.now();
    // Changing the setting is a deliberate user action and starts a new idle period.
    timeout.current = next;
    last.current = now;
    writeValue(activityKey(sessionId), String(now), storage);
    writeValue(preferenceKey(user.id), String(next), storage);
    setMinutes(next);
  };
  return locked ? (
    <div className="loading">
      <Logo />
      <div className="panel idle-locked">
        <h2>Sitzung wegen Inaktivität beendet</h2>
        <p className="muted">{logoutError || "Deine persönlichen Daten wurden ausgeblendet. Du wirst abgemeldet."}</p>
        {logoutError && <button className="primary" disabled={busy} onClick={() => void logout()}>Abmeldung erneut versuchen</button>}
      </div>
    </div>
  ) : (
    <Dashboard settings={settings} refreshSettings={refreshSettings} user={user} onLogout={onLogout} idleMinutes={minutes} onIdleChange={changeMinutes} />
  );
}
function App() {
  const [user, setUser] = useState<User | null>(null),
    [sessionId, setSessionId] = useState(""),
    [idleNotice, setIdleNotice] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(sessionUser(session));
      setSessionId(session ? sessionIdentity(session.access_token, session.user.id) : "");
      setReady(true);
    });
    const expired = () => setUser(null);
    window.addEventListener("session-expired", expired);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener("session-expired", expired);
    };
  }, []);
  const [settings,setSettings]=useState<AppSettings>(defaults);
  const refreshSettings=()=>{void supabase?.from("fh_app_settings").select("default_profile_visibility,community_enabled,registration_enabled,default_comparison_days,announcement").eq("id",1).single().then(({data,error})=>{if(!error&&data)setSettings(old=>JSON.stringify(old)===JSON.stringify(data)?old:data as AppSettings)})};
  useEffect(()=>{refreshSettings();window.addEventListener("focus",refreshSettings);const timer=window.setInterval(refreshSettings,30000);return()=>{window.removeEventListener("focus",refreshSettings);clearInterval(timer)}},[]);
  if (!configured)
    return (
      <div className="loading">
        <Logo />
        <div className="panel">
          <h2>Supabase verbinden</h2>
          <p className="muted">
            Konfiguriere VITE_SUPABASE_URL und VITE_SUPABASE_PUBLISHABLE_KEY.
            Die Anleitung findest du in README.md.
          </p>
        </div>
      </div>
    );
  return !ready ? (
    <div className="loading">
      <Logo />
      <span>Wird geladen …</span>
    </div>
  ) : user ? (
    <SessionWorkspace settings={settings} refreshSettings={refreshSettings} key={sessionId || user.id} user={user} sessionId={sessionId || user.id}
      onLogout={() => setUser(null)}
      onIdleLogout={() => { setIdleNotice(true); setUser(null); }} />
  ) : (
    <Auth settings={settings} key={String(idleNotice)} idleNotice={idleNotice} onLogin={(u) => { setIdleNotice(false); setUser(u); }} />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js", {
        scope: import.meta.env.BASE_URL,
      })
      .catch(console.warn),
  );
