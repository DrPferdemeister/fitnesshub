"""Verify the Pages-subdirectory PWA shell is installed and available offline."""
from playwright.sync_api import sync_playwright
import os,json
from urllib.parse import urlparse
url=os.environ.get("APP_URL","http://127.0.0.1:4173/fitnesshub/")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),headless=True,args=["--no-sandbox","--disable-gpu"])
    context=browser.new_context()
    page=context.new_page()
    page.goto(url)
    page.get_by_role("heading",name="Willkommen zurück").wait_for()
    scope=page.evaluate("async () => (await navigator.serviceWorker.ready).scope")
    assert scope==url,(scope,url)
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    entries=page.evaluate("async () => { const names=await caches.keys();const result=[];for(const name of names){const c=await caches.open(name);result.push(...(await c.keys()).map(x=>x.url));}return result;}")
    assert any(x.endswith("/fitnesshub/manifest.webmanifest") for x in entries),entries
    assert all(x.startswith(url) for x in entries),entries
    assert all("supabase.co" not in x for x in entries),entries
    context.set_offline(True)
    page.reload()
    page.get_by_role("heading",name="Willkommen zurück").wait_for()
    print("PWA scope, static cache isolation and offline shell OK:",scope)
    browser.close()
