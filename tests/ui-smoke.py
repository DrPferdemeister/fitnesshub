"""Optional UI smoke test: use /fitnesshub/ build and mocked Supabase HTTP responses.
No real Supabase project or credential is used. See README for commands."""
import base64,json,os,time
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright,expect
UID="11111111-1111-4111-8111-111111111111"
USER={"id":UID,"aud":"authenticated","role":"authenticated","email":"demo@example.test","user_metadata":{"name":"Alex"},"app_metadata":{"provider":"email"},"created_at":"2026-01-01T00:00:00Z"}
def b64(obj):return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip("=")
def token(session_id):
    return b64({"alg":"HS256","typ":"JWT"})+"."+b64({"sub":UID,"aud":"authenticated","role":"authenticated","session_id":session_id,"exp":int(time.time())+3600})+".mock"
auth_session=["mock-session-0"]
OTHER="22222222-2222-4222-8222-222222222222"
application_settings={"default_profile_visibility":"private","community_enabled":True,"registration_enabled":True,"default_comparison_days":30,"announcement":""}
profiles=[{"user_id":OTHER,"display_name":"Bea","is_public":True}]
records={"fh_workouts":[],"fh_exercises":[{"id":"e1","name":"Bankdrücken","muscle":"Brust"}],"fh_plans":[],"fh_personal_activities":[],"fh_checkins":[]}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),headless=True,args=["--no-sandbox","--disable-gpu"])
    page=browser.new_page(viewport={"width":1440,"height":920},locale="de-DE",service_workers="block")
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    def route(r):
        req=r.request;u=urlparse(req.url);path=u.path;method=req.method;params=parse_qs(u.query)
        headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS","access-control-allow-headers":"*","access-control-expose-headers":"content-range","content-type":"application/json"}
        def respond(body=None,status=200):
            if status==204:return r.fulfill(status=status,headers=headers)
            return r.fulfill(status=status,headers=headers,json=body)
        if method=="OPTIONS":return respond(None,204)
        if path=="/auth/v1/signup":return respond(USER)
        if path=="/auth/v1/token":
            if params.get("grant_type") == ["password"]:
                auth_session[0]="mock-session-"+str(int(auth_session[0].rsplit("-",1)[1])+1)
            return respond({"access_token":token(auth_session[0]),"token_type":"bearer","expires_in":3600,"refresh_token":"mock-refresh","user":USER})
        if path=="/auth/v1/user":return respond(USER)
        if path=="/auth/v1/logout":return respond(None,204)
        if path=="/rest/v1/fh_app_settings":return respond(application_settings)
        if path=="/rest/v1/rpc/fh_is_admin":return respond(True)
        if path=="/rest/v1/rpc/fh_admin_dashboard":return respond({"users_total":2,"public_total":1,"admins_total":1,"matching":2,"users":[{"id":UID,"email":USER["email"],"display_name":"Alex","created_at":USER["created_at"],"last_sign_in_at":None,"is_public":False,"is_admin":True}],"logs":[],"auth_logs":[]})
        if path=="/rest/v1/rpc/fh_admin_save_settings":
            b=req.post_data_json
            application_settings.update(default_profile_visibility=b["visibility"],community_enabled=b["community"],registration_enabled=b["registration"],default_comparison_days=b["comparison_days"],announcement=b["banner"])
            return respond(None,204)
        if path=="/rest/v1/rpc/fh_profile_snapshot":
            body=req.post_data_json; uid=body["target_user"]
            profile=next((x for x in profiles if x["user_id"]==uid and (uid==UID or x["is_public"])),None)
            if not profile:return respond({"code":"42501","message":"Profile not available"},403)
            today=body["end_day"]
            return respond({"profile":profile,"stats":{"active_days":1,"checkins":1 if uid==OTHER else 0,"workouts":2 if uid==OTHER else 1,"training_minutes":50 if uid==OTHER else 30},"activities":[{"id":"h-other","name":"Dehnen","color":"#55dca0","checkins":[today]}] if uid==OTHER else [],"workout_days":[{"day":today,"kind":"cardio","count":1,"minutes":30}]})
        if path=="/rest/v1/fh_profiles":
            selected=[x for x in profiles if ("user_id" not in params or params["user_id"][0]=="eq."+x["user_id"]) and ("is_public" not in params or x["is_public"])]
            single="application/vnd.pgrst.object+json" in req.headers.get("accept","")
            if method=="GET":return respond(selected[0] if single and selected else selected)
            if method=="POST":
                row=req.post_data_json
                if not any(x["user_id"]==row["user_id"] for x in profiles):profiles.append(row)
                return respond(None,201)
            if method=="PATCH":
                for row in selected:row.update(req.post_data_json)
                return respond(selected[0] if single else selected)
        name=path.rsplit("/",1)[-1]
        if name not in records:return respond({"message":"Unknown mock route "+path},404)
        def matches(row):
            for key in ["id","activity_id","day"]:
                if key in params and params[key][0].startswith("eq.") and str(row.get(key))!=params[key][0][3:]:return False
            return True
        single="application/vnd.pgrst.object+json" in req.headers.get("accept","")
        if method=="GET":
            selected=[x for x in records[name] if matches(x)]
            for spec in reversed(params.get("order",[""])[0].split(",")):
                if not spec:continue
                field=spec.split(".")[0]
                selected.sort(key=lambda x:str(x.get(field,"")),reverse=".desc" in spec)
            offset=int(params.get("offset",["0"])[0]);limit=int(params.get("limit",["500"])[0])
            return respond(selected[offset:offset+limit])
        if method=="POST":
            body=req.post_data_json
            if name=="fh_checkins":
                if not any(x["activity_id"]==body["activity_id"] and x["day"]==body["day"] for x in records[name]):records[name].append(body)
                return respond(None,204)
            item={"id":name+str(len(records[name])+1),**body};records[name].append(item);return respond(item if single else [item],201)
        if method=="PATCH":
            selected=[x for x in records[name] if matches(x)]
            for item in selected:item.update(req.post_data_json)
            return respond(selected[0] if single else selected)
        if method=="DELETE":
            selected=[x for x in records[name] if matches(x)];records[name]=[x for x in records[name] if not matches(x)]
            if name=="fh_checkins":return respond(None,204)
            return respond(selected[0] if single else selected)
        return respond({"message":"Mock method not supported"},400)
    page.route("https://demo.supabase.co/**",route)
    page.clock.install()
    page.goto(os.environ.get("APP_URL","http://127.0.0.1:4173/fitnesshub/"))
    page.get_by_role("heading",name="Willkommen zurück").wait_for()
    policy=page.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute("content")
    assert "script-src 'self'" in policy and "connect-src 'self' https://demo.supabase.co" in policy
    assert "unsafe-eval" not in policy
    page.evaluate("""() => { const s=document.createElement('script'); s.textContent='window.cspProbe=1'; document.body.appendChild(s); }""")
    assert page.evaluate("window.cspProbe === undefined"), "CSP did not block inline script"
    page.get_by_role("button",name="Neu hier? Konto erstellen").click()
    page.get_by_label("Name",exact=True).fill("Alex")
    page.get_by_label("E-Mail",exact=True).fill(USER["email"])
    page.get_by_label("Passwort",exact=True).fill("example-password")
    page.get_by_role("button",name="Konto erstellen",exact=True).click()
    page.get_by_text("Bitte bestätige deine E-Mail-Adresse",exact=False).wait_for()
    page.get_by_label("Passwort",exact=True).fill("example-password")
    page.get_by_role("button",name="Anmelden",exact=True).click()
    page.get_by_role("heading",name="Aktivitätskalender").wait_for()
    page.get_by_role("button",name="Aktivität anlegen",exact=True).first.click()
    page.get_by_label("Name",exact=True).fill("Vitamine")
    page.get_by_role("button",name="Speichern",exact=True).click()
    row=page.locator("tr").filter(has_text="Vitamine")
    row.wait_for()
    cell=row.locator("td.today-column button")
    cell.click()
    expect(cell).to_have_attribute("aria-pressed","true")
    assert len(records["fh_checkins"])==1
    cell.click()
    expect(cell).to_have_attribute("aria-pressed","false")
    assert not records["fh_checkins"]
    page.get_by_role("button",name="Training erfassen",exact=True).click()
    page.get_by_label("Titel",exact=True).fill("Oberkörper")
    page.get_by_role("button",name="Speichern",exact=True).click()
    page.get_by_text("Oberkörper",exact=True).wait_for()
    page.get_by_role("button",name="Trainingspläne",exact=True).click()
    page.get_by_role("button",name="Neuer Plan").click()
    page.get_by_label("Name",exact=True).fill("Push Day")
    page.get_by_role("button",name="Plan speichern").click()
    page.get_by_role("heading",name="Push Day").wait_for()
    page.get_by_role("button",name="Workout starten").click()
    assert page.get_by_label("Wdh.",exact=True).count()==3
    page.get_by_role("button",name="Abbrechen").click()
    page.get_by_role("button",name="Community",exact=True).click()
    page.get_by_role("button",name="Profil bearbeiten").wait_for()
    assert next(x for x in profiles if x["user_id"]==UID)["is_public"] is False
    page.get_by_role("button",name="Profil bearbeiten").click()
    page.get_by_label("Anzeigename").fill("AlexFit")
    page.get_by_label("Profil-Sichtbarkeit").select_option("public")
    page.get_by_role("button",name="Profil speichern").click()
    page.get_by_text("Dein Profil ist jetzt öffentlich.").wait_for()
    assert next(x for x in profiles if x["user_id"]==UID)["display_name"]=="AlexFit"
    page.get_by_role("button",name="Bea Öffentliches Profil").click()
    page.get_by_role("heading",name="Vergleich mit dir").wait_for()
    page.get_by_role("heading",name="Aktivitäten im Vergleich").wait_for()
    page.get_by_text("Dehnen",exact=True).first.wait_for()
    page.get_by_label("Vergleichszeitraum").select_option("7")
    page.get_by_role("heading",name="Vergleich mit dir").wait_for()
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width":1440,"height":920})
    page.get_by_role("button",name="Mein Profil",exact=True).click()
    page.get_by_role("button",name="Profil bearbeiten").click()
    page.get_by_label("Profil-Sichtbarkeit").select_option("private")
    page.get_by_role("button",name="Profil speichern").click()
    page.get_by_text("Dein Profil ist jetzt privat.").wait_for()
    assert next(x for x in profiles if x["user_id"]==UID)["is_public"] is False
    page.get_by_role("button",name="Administration",exact=True).click()
    page.get_by_role("heading",name="Globale Einstellungen").wait_for()
    page.get_by_label("Standard-Vergleichszeitraum").select_option("7")
    page.get_by_role("button",name="Einstellungen speichern").click()
    page.get_by_text("Einstellungen gespeichert.",exact=True).wait_for()
    assert application_settings["default_comparison_days"]==7
    page.get_by_role("button",name="Benutzer",exact=True).click()
    page.get_by_text(USER["email"],exact=True).wait_for()
    page.get_by_role("button",name="Protokolle",exact=True).click()
    page.get_by_role("heading",name="Protokolle",exact=True).wait_for()
    page.get_by_role("button",name="Übersicht",exact=True).click()
    page.get_by_role("heading",name="Aktivitätskalender").wait_for()
    page.reload()
    page.get_by_role("heading",name="Aktivitätskalender").wait_for()
    assert page.get_by_text("Vitamine",exact=True).first.is_visible()
    page.set_viewport_size({"width":390,"height":844})
    page.wait_for_timeout(300)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Menü öffnen").click()
    idle=page.get_by_label("Automatische Abmeldung")
    expect(idle).to_have_value("30")
    idle.select_option("15")
    page.reload()
    page.get_by_role("heading",name="Aktivitätskalender").wait_for()
    page.get_by_role("button",name="Menü öffnen").click()
    idle=page.get_by_label("Automatische Abmeldung")
    expect(idle).to_have_value("15")
    idle.select_option("0")
    page.clock.fast_forward(16*60*1000)
    expect(idle).to_have_value("0")
    idle.select_option("15")
    page.clock.fast_forward(14*60*1000)
    expect(idle).to_have_value("15")
    # Real pointer/keyboard activity restarts the idle period.
    page.get_by_role("button",name="Übersicht",exact=True).click()
    page.clock.fast_forward(14*60*1000)
    page.get_by_role("heading",name="Aktivitätskalender").wait_for()
    page.clock.fast_forward(2*60*1000)
    page.get_by_role("heading",name="Willkommen zurück").wait_for()
    page.get_by_text("Du wurdest wegen Inaktivität abgemeldet.",exact=False).wait_for()
    page.get_by_label("E-Mail",exact=True).fill(USER["email"])
    page.get_by_label("Passwort",exact=True).fill("example-password")
    page.get_by_role("button",name="Anmelden",exact=True).click()
    page.get_by_role("heading",name="Aktivitätskalender").wait_for()
    page.get_by_role("button",name="Menü öffnen").click()
    page.get_by_title("Abmelden").click()
    page.get_by_role("heading",name="Willkommen zurück").wait_for()
    assert not errors,errors
    print("Mocked Supabase UI passed: registration confirmation, login, activities, check-ins, workout, plans, reload, mobile, CSP and idle logout.")
    browser.close()
