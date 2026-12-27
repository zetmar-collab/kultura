"""Lokalny test PWA. Wymaga Playwright dla Pythona i Chrome."""
import threading, json, os
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'public'
sample = dict(title="Teatr",start="2090-01-03",end="2090-01-06",cities=["Kraków"],region="małopolskie",
              category="teatr",description="test",time="18:00",organizer="A")
events = [dict(sample,title=str(i)+" teatr" if i else 'Koncert',category='teatr' if i else 'koncert') for i in range(1000)]
good = json.dumps(dict(updated="2026-12-27T00:00:00Z",events=events)).encode()
body = good

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):
        super().__init__(*args,directory=str(root),**kw)
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path!="/data/events.json": return super().do_GET()
        self.send_response(200 if body else 503)
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        self.wfile.write(body)

server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url="http://127.0.0.1:%s/"%server.server_port
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome")
    p=browser.new_page(viewport={"width":320,"height":700})
    p.set_default_timeout(6500)
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector("article")
    print(p.inner_text('#updated'),p.inner_text('#notice'),p.inner_text('#status'),errors)
    print(p.locator('body').aria_snapshot()[:480])
    assert p.locator('article').count()==40
    assert p.evaluate("document.documentElement.scrollWidth")==320
    p.click('[data-range=tomorrow]')
    assert p.input_value('#from')==p.input_value('#to')!=''
    p.click('[data-range=tomorrow]')
    p.click('#more')
    assert p.locator('article').count()==80
    p.locator('summary').first.focus()
    p.locator('article summary').first.press('Enter')
    p.fill('#text','teatr')
    p.wait_for_selector('#status:has-text("999")')
    p.fill('#text','')
    p.wait_for_selector('#status:has-text("1000")')
    assert p.locator('article details').first.get_attribute('open') is not None
    p.click('[data-category=teatr]')
    p.click('[type=reset]')
    p.wait_for_selector('#status:has-text("1000")')
    p.fill('#from','2090-01-04')
    assert 'trwa' not in p.locator('.date').first.inner_text()
    p.click('[type=reset]')
    p.click('[data-category=koncert]')
    p.select_option('#theme','dark')
    p.locator('.save').first.click()
    p.reload()
    p.wait_for_selector("article")
    assert p.locator('article').count()==1
    assert p.locator('html').get_attribute('data-theme')=='dark'
    p.click('#fav')
    assert p.locator('.save').get_attribute('aria-pressed')=='true'
    p.click('.event summary')
    p.get_by_text("Dodaj do kalendarza").click()
    with p.expect_download() as download: p.get_by_text("Pobierz ICS").click()
    assert "BEGIN:VEVENT" in download.value.path().read_text(encoding="utf-8")
    event=p.locator('article').get_attribute('id')
    p.goto(url+'#'+event)
    p.wait_for_selector('article details[open]')
    p.click('#mapView')
    p.click('#map g')
    assert p.input_value('#city')=="Kraków"
    for body in [b'',b'bad json']:
        p.click('#refresh')
        p.wait_for_selector('#updated:has-text("Kopia offline")')
        p.wait_for_selector('#refresh:enabled')
        assert p.locator('article').count()==1
    p.context.set_offline(True)
    p.reload()
    p.wait_for_selector('article')
    p.click('#mapView')
    p.wait_for_selector('#map g')
    assert not errors,errors
    p=browser.new_page()
    p.goto(url)
    p.wait_for_selector('#refresh:enabled')
    p.fill('#text','test')
    p.wait_for_timeout(300)
    assert 'Nie udało' in p.inner_text('#status')
    body=good
    p.click('#refresh')
    p.wait_for_selector('article')
    print("OK • offline, 503, JSON, filtry, ulubione, mapa, ICS, motyw, ponawianie")
    browser.close()
server.shutdown()
