import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Globe, Lock, Search, Users, RefreshCw, CalendarDays, BarChart3, ArrowLeft, Check } from "lucide-react";
import { supabase } from "./supabase";
import { dateKey, localDate, kinds, number, type Kind, type User } from "./types";

import type { AppSettings } from "./admin";
type Profile = { user_id: string; display_name: string; is_public: boolean };
type Stats = { active_days: number; checkins: number; workouts: number; training_minutes: number };
type SharedActivity = { id: string; name: string; color: string; checkins: string[] };
type WorkoutDay = { day: string; kind: Kind; count: number; minutes: number };
type Snapshot = { profile: Profile; stats: Stats; activities: SharedActivity[]; workout_days: WorkoutDay[] };
const columns = "user_id,display_name,is_public";
const statsLabels: { key: keyof Stats; label: string; unit: string }[] = [
  { key: "active_days", label: "Aktive Tage", unit: "" },
  { key: "checkins", label: "Erledigte Aktivitäten", unit: "" },
  { key: "workouts", label: "Trainingseinheiten", unit: "" },
  { key: "training_minutes", label: "Trainingszeit", unit: " min" },
];
function db() {
  if (!supabase) throw new Error("Supabase ist nicht verbunden.");
  return supabase;
}
function check(error: { message: string; code?: string } | null) {
  if (error?.code === "42501") throw new Error("Dieses Profil ist privat oder nicht mehr verfügbar.");
  if (error) throw new Error(error.message);
}
async function ownProfile(user: User): Promise<Profile & { newlyCreated?:boolean }> {
  const c=db();
  const first=await c.from("fh_profiles").select(columns).eq("user_id",user.id).maybeSingle();
  check(first.error);
  if (first.data) return first.data as Profile;
  // Only a private row is created automatically. The name is never shared until opt-in.
  const created=await c.from("fh_profiles").upsert({
    user_id:user.id, display_name:user.name.trim().slice(0,80)||"FitnessHub", is_public:false,
  },{onConflict:"user_id",ignoreDuplicates:true});
  check(created.error);
  const result=await c.from("fh_profiles").select(columns).eq("user_id",user.id).single();
  check(result.error);
  return {...result.data as Profile,newlyCreated:true};
}
async function listProfiles(search: string): Promise<Profile[]> {
  let q=db().from("fh_profiles").select(columns).eq("is_public",true)
    .order("display_name").order("user_id").limit(100);
  if (search.trim()) q=q.ilike("display_name","%"+search.trim().replace(/[\\%_]/g,"\\$&")+"%");
  const {data,error}=await q;
  check(error);
  return (data||[]) as Profile[];
}
async function snapshot(id: string, start: string, end: string): Promise<Snapshot> {
  const {data,error}=await db().rpc("fh_profile_snapshot",{target_user:id,start_day:start,end_day:end});
  check(error);
  if (!data) throw new Error("Profil nicht verfügbar.");
  return data as Snapshot;
}
const initials=(name: string)=>name.trim().split(/\s+/).slice(0,2).map(p=>p.charAt(0)).join("").toUpperCase();
function Avatar({profile}:{profile:Profile}) {
  return <span className="community-avatar" aria-hidden="true">{initials(profile.display_name)}</span>;
}
function PublicCalendar({data,days}:{data:Snapshot;days:string[]}) {
  const workouts = useMemo(() => {
    const m=new Map<string,number>();
    for (const w of data.workout_days) m.set(w.day,(m.get(w.day)||0)+w.count);
    return m;
  },[data]);
  const rows=[{id:"workouts",name:"Training",color:"#55dca0",dates:new Set(workouts.keys())},
    ...data.activities.map(a=>({id:a.id,name:a.name,color:a.color,dates:new Set(a.checkins)}))];
  return <div className="panel community-panel">
    <div className="section-head"><div><h2><CalendarDays size={18}/> Aktivitätskalender</h2><p className="muted">Erledigte Aktivitäten im gewählten Zeitraum · nur Ansicht</p></div></div>
    <div className="community-calendar" tabIndex={0} aria-label="Aktivitätskalender, horizontal scrollbar">
      <table><thead><tr><th>Aktivität</th>{days.map(d=><th key={d} title={d}>{d.slice(8)}.{d.slice(5,7)}.</th>)}<th>Σ</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.id}><th>{row.name}</th>{days.map(d=><td key={d}><span
        className="community-cell" style={row.dates.has(d)?{background:row.color}:undefined}
        aria-label={row.name+", "+d+": "+(row.dates.has(d)?"erledigt":"nicht erledigt")}
        title={row.name+" · "+d+(row.dates.has(d)?" · erledigt":"")}/></td>)}<td>{row.dates.size}</td></tr>)}</tbody>
      </table>
    </div>
    <p className="muted community-legend"><i/> Kein Eintrag <span><Check size={14}/> Erledigt</span></p>
  </div>;
}
function ActivityComparison({own,other}:{own:Snapshot;other:Snapshot}) {
  type Row = {name:string;mine:number|null;theirs:number|null};
  const rows=new Map<string,Row>();
  const add=(a:SharedActivity,side:"mine"|"theirs")=>{
    const key=a.name.trim().toLocaleLowerCase("de-DE");
    const row=rows.get(key)||{name:a.name,mine:null,theirs:null};
    row[side]=(row[side]??0)+a.checkins.length;
    rows.set(key,row);
  };
  own.activities.forEach(a=>add(a,"mine"));
  other.activities.forEach(a=>add(a,"theirs"));
  return <div className="panel community-panel">
    <div className="section-head"><div><h2>Aktivitäten im Vergleich</h2><p className="muted">Erledigte Check-ins je Aktivitätsname. Ein Strich bedeutet, dass die Aktivität nicht angelegt ist.</p></div></div>
    {rows.size===0?<p className="muted">Noch keine Aktivitäten vorhanden.</p>:<div className="community-compare-table">
      <table><thead><tr><th>Aktivität</th><th>Du</th><th>{other.profile.display_name}</th></tr></thead>
      <tbody>{Array.from(rows.values()).sort((a,b)=>a.name.localeCompare(b.name,"de")).map(row=><tr key={row.name}><th>{row.name}</th><td>{row.mine===null?"–":number(row.mine)}</td><td>{row.theirs===null?"–":number(row.theirs)}</td></tr>)}</tbody></table>
    </div>}
  </div>;
}
function Statistics({data,own,other}:{data:Snapshot;own:Snapshot|null;other:boolean}) {
  return <>
    <div className="community-stat-grid">
      {statsLabels.map(({key,label,unit})=><div className="panel community-stat" key={key}><span className="muted">{label}</span><strong>{number(data.stats[key])}<small>{unit}</small></strong></div>)}
    </div>
    {other&&own&&<div className="panel community-panel">
      <div className="section-head"><div><h2><BarChart3 size={18}/> Vergleich mit dir</h2><p className="muted">Gleicher Zeitraum · eigene Daten bleiben privat</p></div></div>
      <div className="comparison-key"><span><i className="own"/> Du · {own.profile.display_name}</span><span><i className="other"/> {data.profile.display_name}</span></div>
      {statsLabels.map(({key,label,unit})=>{
        const mine=own.stats[key],theirs=data.stats[key],max=Math.max(mine,theirs,1);
        return <div className="comparison-row" key={key}><strong>{label}</strong>
          <div className="comparison-value"><div className="comparison-track"><i className="own" style={{width:(mine/max*100)+"%"}}/></div><span>{number(mine)}{unit}</span></div>
          <div className="comparison-value"><div className="comparison-track"><i className="other" style={{width:(theirs/max*100)+"%"}}/></div><span>{number(theirs)}{unit}</span></div>
        </div>;
      })}
    </div>}
  </>;
}
export function Community({user,settings}:{user:User;settings:AppSettings}) {
  const [profile,setProfile]=useState<Profile|null>(null);
  const [name,setName]=useState("");
  const [visibility,setVisibility]=useState(false);
  const [editing,setEditing]=useState(false);
  const [saving,setSaving]=useState(false);
  const [directory,setDirectory]=useState<Profile[]>([]);
  const [search,setSearch]=useState("");
  const [directoryBusy,setDirectoryBusy]=useState(true);
  const [directoryError,setDirectoryError]=useState("");
  const [target,setTarget]=useState(user.id);
  const [period,setPeriod]=useState(settings.default_comparison_days);
  const [own,setOwn]=useState<Snapshot|null>(null);
  const [view,setView]=useState<Snapshot|null>(null);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [saveError,setSaveError]=useState("");
  const [notice,setNotice]=useState("");
  const [generation,setGeneration]=useState(0);
  const [today,setToday]=useState(()=>dateKey());
  const days=useMemo(()=>{
    const end=localDate(today), result:string[]=[];
    for(let i=period-1;i>=0;i--){const d=new Date(end);d.setDate(end.getDate()-i);result.push(dateKey(d));}
    return result;
  },[period,today]);
  useEffect(()=>{
    let live=true;
    ownProfile(user).then(p=>{if(live){setProfile(p);setName(p.display_name);setVisibility(p.newlyCreated&&settings.default_profile_visibility==="public"?true:p.is_public);if(p.newlyCreated&&settings.default_profile_visibility==="public")setEditing(true)}})
      .catch(e=>{if(live){setError((e as Error).message);setBusy(false)}});
    return()=>{live=false};
  },[user.id]);
  useEffect(()=>{
    let live=true;
    if(!settings.community_enabled){setDirectory([]);setDirectoryBusy(false);if(target!==user.id){setTarget(user.id);setView(null);}return;}
    setDirectoryBusy(true);setDirectoryError("");
    const timeout=window.setTimeout(()=>{listProfiles(search).then(p=>{if(live)setDirectory(p.filter(x=>x.user_id!==user.id))})
      .catch(e=>{if(live){setDirectory([]);setDirectoryError((e as Error).message)}})
      .finally(()=>{if(live)setDirectoryBusy(false)})},200);
    return()=>{live=false;clearTimeout(timeout)};
  },[search,user.id,generation,settings.community_enabled]);
  useEffect(()=>{
    if(!profile)return;
    let live=true;
    setBusy(true);setView(null);setOwn(null);setError("");
    Promise.all([snapshot(user.id,days[0],today),target===user.id?Promise.resolve(null):snapshot(target,days[0],today)])
      .then(([me,other])=>{if(live){setOwn(me);setView(other||me)}})
      .catch(e=>{if(live)setError((e as Error).message)})
      .finally(()=>{if(live)setBusy(false)});
    return()=>{live=false};
  },[profile,target,period,today,generation,user.id]);
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState==="visible"){setToday(dateKey());setGeneration(n=>n+1)}};
    window.addEventListener("focus",refresh);
    const interval=window.setInterval(refresh,60_000);
    return()=>{window.removeEventListener("focus",refresh);clearInterval(interval)};
  },[]);
  const select=(id:string)=>{setView(null);setOwn(null);setTarget(id);setBusy(true);setError("");};
  async function save(e:FormEvent) {
    e.preventDefault();if(!profile||saving)return;
    setSaving(true);setNotice("");setSaveError("");
    try{
      const {data,error}=await db().from("fh_profiles").update({display_name:name.trim(),is_public:visibility})
        .eq("user_id",user.id).select(columns).single();
      check(error);
      const updated=data as Profile;
      setProfile(updated);setName(updated.display_name);setVisibility(updated.is_public);setEditing(false);
      if(target===user.id){setView(null);setBusy(true);}
      setGeneration(n=>n+1);setNotice(updated.is_public?"Dein Profil ist jetzt öffentlich.":"Dein Profil ist jetzt privat.");
    }catch(e){setSaveError((e as Error).message)}finally{setSaving(false)}
  }
  return <div className="community-layout">
    <aside className="community-directory">
      <div className="panel community-panel">
        <h2><Users size={18}/> Profile</h2>{!settings.community_enabled&&<p className="muted">Community ist derzeit deaktiviert.</p>}
        <button className={"community-person "+(target===user.id?"chosen":"")} onClick={()=>target!==user.id&&select(user.id)}>
          {profile?<Avatar profile={profile}/>:<span className="community-avatar">{initials(user.name)}</span>}
          <span><strong>Mein Profil</strong><small>{profile?.is_public?"Öffentlich":"Privat"}</small></span>
          {profile?.is_public?<Globe size={16}/>:<Lock size={16}/>}
        </button>
        <label className="search community-search"><Search size={16}/><input aria-label="Profile suchen" placeholder="Nutzer suchen …" maxLength={80} value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div className="community-list">
          {directoryBusy?<p className="muted">Profile werden geladen …</p>:directoryError?<p className="error">{directoryError}</p>:directory.length===0?<p className="muted">Keine öffentlichen Profile gefunden.</p>:directory.map(p=>
            <button key={p.user_id} className={"community-person "+(target===p.user_id?"chosen":"")} onClick={()=>target!==p.user_id&&select(p.user_id)}>
              <Avatar profile={p}/><span><strong>{p.display_name}</strong><small>Öffentliches Profil</small></span><Globe size={15}/>
            </button>)}
        </div>
      </div>
      <div className="panel community-panel community-privacy"><h2><Lock size={18}/> Sichtbarkeit</h2>
        <p className="muted">Öffentliche Profile zeigen angemeldeten Nutzern Aktivitätsnamen, Check-ins und Trainingsstatistiken. E-Mail, Trainingsnotizen, Sätze und Pläne bleiben privat.</p>
      </div>
    </aside>
    <div className="community-detail">
      {target===user.id&&profile&&<div className="panel community-panel">
        <div className="community-profile-head"><Avatar profile={profile}/><div><h2>{profile.display_name}</h2><p className="muted">{profile.is_public?<><Globe size={14}/> Öffentlich</>:<><Lock size={14}/> Privat</>}</p></div>
          <button className="secondary" onClick={()=>{setEditing(!editing);setName(profile.display_name);setVisibility(profile.is_public);setSaveError("");}}>{editing?"Abbrechen":"Profil bearbeiten"}</button></div>
        {notice&&<p className="community-notice" role="status">{notice}</p>}
        {editing&&<form className="community-form" onSubmit={save}>
          <label>Anzeigename<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
          <label>Profil-Sichtbarkeit<select aria-label="Profil-Sichtbarkeit" value={visibility?"public":"private"} onChange={e=>setVisibility(e.target.value==="public")}><option value="private">Privat – nur ich</option><option value="public">Öffentlich – angemeldete Nutzer</option></select></label>
          <p className="muted">{visibility?"Mit dem Speichern teilst du deine bisherigen und zukünftigen Aktivitätsnamen, Check-ins und Trainingsstatistiken.":"Andere Nutzer können dein Profil und deine Aktivitätsstatistiken nicht abrufen."}</p>
          {saveError&&<p className="error" role="alert">{saveError}</p>}
          <button className="primary" disabled={saving||!name.trim()}>{saving?"Speichern …":"Profil speichern"}</button>
        </form>}
      </div>}
      {target!==user.id&&<button className="link community-back" onClick={()=>select(user.id)}><ArrowLeft size={16}/> Mein Profil</button>}
      <div className="community-period"><label>Zeitraum <select aria-label="Vergleichszeitraum" value={period} onChange={e=>setPeriod(Number(e.target.value))}><option value={7}>7 Tage</option><option value={30}>30 Tage</option><option value={90}>90 Tage</option></select></label><button className="secondary" aria-label="Profile aktualisieren" onClick={()=>setGeneration(n=>n+1)}><RefreshCw size={16}/> Aktualisieren</button></div>
      {busy?<div className="panel empty">Profil wird geladen …</div>:error?<div className="panel community-panel"><p className="error" role="alert">{error}</p><button className="secondary" onClick={()=>{if(!profile){ownProfile(user).then(p=>{setProfile(p);setName(p.display_name);setVisibility(p.is_public)}).catch(e=>setError((e as Error).message))}else setGeneration(n=>n+1)}}>Erneut versuchen</button></div>:view&&(settings.community_enabled||target===user.id)&&<>
        {target!==user.id&&<div className="panel community-panel community-profile-head"><Avatar profile={view.profile}/><div><h2>{view.profile.display_name}</h2><p className="muted"><Globe size={14}/> Öffentliches Profil</p></div></div>}
        <Statistics data={view} own={own} other={target!==user.id}/>
        {target!==user.id&&own&&<ActivityComparison own={own} other={view}/>}
        <PublicCalendar data={view} days={days}/>
        <div className="panel community-panel"><h2>Training nach Kategorie</h2>
          {Object.entries(kinds).map(([kind,label])=>{const w=view.workout_days.filter(d=>d.kind===kind);return <div className="community-category" key={kind}><span>{label}</span><strong>{number(w.reduce((s,d)=>s+d.count,0))} Einheiten · {number(w.reduce((s,d)=>s+d.minutes,0))} min</strong></div>})}
        </div>
      </>}
    </div>
  </div>;
}
