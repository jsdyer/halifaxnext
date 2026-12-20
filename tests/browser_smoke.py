"""Exercise the passenger app at a project subpath with deterministic public-feed fixtures."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os,json,shutil,tempfile,threading
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def main():
    screenshots=ROOT/'browser-checks';screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT/'dist',Path(temporary)/'halifaxnext')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=temporary));threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
                page=browser.new_page(viewport={'width':1280,'height':1000});errors=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                edition=json.loads((ROOT/'web/data/index.json').read_text())
                capture_day=max(edition['start'], min(edition['retrieved'][:10], edition['through']))
                frozen=__import__('datetime').datetime.fromisoformat(capture_day+'T17:00:00+00:00')
                page.clock.install(time=frozen)
                def api(route):
                    feed=parse_qs(urlparse(route.request.url).query)['feed'][0]
                    def varint(n):
                        values=[]
                        while n>=128:values.append((n&127)|128);n>>=7
                        return bytes(values+[n])
                    header=bytes([10,3])+b'2.0'+bytes([24])+varint(int(frozen.timestamp()))
                    route.fulfill(status=200,content_type='application/x-protobuf',headers={'X-CoolCode-Fetched-At':frozen.isoformat()},body=bytes([10])+varint(len(header))+header)
                page.route('https://coolcode-visitor-api.jeffdyer.workers.dev/api/**',api)
                page.goto(f'http://127.0.0.1:{server.server_port}/halifaxnext/')
                page.wait_for_selector('.departure')
                assert 'Spring Garden' in page.locator('#stop-title').inner_text()
                def meeting():
                    link = urlparse(page.locator('#meeting-link').get_attribute('href'))
                    assert (link.scheme, link.netloc, link.path)==('https','coolcode.ca','/meetbytime/')
                    assert parse_qs(link.query)=={'stop':parse_qs(urlparse(page.url).query)['stop'],
                                                   'date':[page.input_value('#date')]}
                    return parse_qs(link.query)['stop'][0]
                assert meeting() == '8330'
                page.fill('#walk','7')
                assert page.locator('#walk-options article').count()==2
                assert page.locator('#walk-options article').first.inner_text().startswith('Scheduled')
                assert 'walk' not in page.url and meeting()=='8330'
                page.set_viewport_size({'width':390,'height':844})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.set_viewport_size({'width':1280,'height':1000})
                assert page.locator('#stop-results').is_hidden()
                page.locator('#browse').click()
                assert page.locator('#stop-results button').count()>0
                page.locator('#browse').click()
                assert page.locator('#stop-results').is_hidden()
                page.set_viewport_size({'width':390,'height':844})
                assert 'Scheduled' in page.locator('#next-sign').inner_text()
                route=page.locator('.route-pill').first
                displayed=route.inner_text()
                route.click()
                assert page.input_value('#route') and 'route=' in page.url
                assert page.input_value('#walk')=='7' and meeting()=='8330'
                assert set(page.locator('.route-pill').all_inner_texts())=={displayed}
                assert page.locator('.route-pill').first.get_attribute('aria-pressed')=='true'
                assert displayed in page.locator('#next-sign strong').inner_text()
                route.click()
                assert not page.input_value('#route') and 'route=' not in page.url
                assert page.input_value('#walk')=='7'
                page.set_viewport_size({'width':1280,'height':1000})
                page.fill('#walk','-1')
                assert 'whole minutes' in page.inner_text('#walk-ready')
                page.fill('#walk','7')
                assert page.locator('#route option').count()>81
                page.locator('#save').click();page.reload();page.wait_for_selector('.departure')
                assert 'Remove saved stop' in page.locator('#save').inner_text()
                page.locator('#search').fill('ferry')
                assert page.locator('#stop-results button').count()>0
                page.locator('#stop-results button').first.click();page.wait_for_selector('.departure')
                assert 'Ferry' in page.locator('#stop-title').inner_text()
                assert meeting() != '8330'
                page.fill('#date',edition['through'])
                page.dispatch_event('#date','change')
                if edition['through']!=capture_day:
                    assert page.locator('#walk').is_disabled()
                    assert page.locator('#walk-match').is_hidden()
                meeting()
                page.locator('#search').fill('<img src=x onerror=alert(1)>')
                assert page.locator('#stop-results img').count()==0
                assert '0 matching' in page.locator('#search-status').inner_text()
                page.wait_for_function("document.querySelector('#vehicle-status').textContent.includes('no vehicle positions')")
                page.locator('#auto-live').uncheck()
                assert not page.locator('#auto-live').is_checked()
                page.locator('#clear-saved').evaluate('(el)=>el.click()')
                assert page.evaluate("JSON.parse(localStorage.getItem('coolcode:halifaxnext:stops')).length") == 0
                page.screenshot(path=str(screenshots/'desktop.png'),full_page=True)
                page.set_viewport_size({'width':390,'height':844})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots/'mobile.png'),full_page=True)
                assert not errors,errors
                # Exercise the direct search landing page in a fresh browser context.
                case_page = browser.new_page(viewport={'width': 390, 'height': 844})
                case_page.route('https://**/*', lambda route: route.abort())
                case_page.goto(f'http://127.0.0.1:{server.server_port}/halifaxnext/alderney-ferry.html')
                case_page.wait_for_function("() => {const q=s=>document.querySelector(s);return q('#stop-code').textContent.includes('1074') && q('#stop-title').textContent.includes('Alderney');}")
                assert case_page.locator('link[rel="canonical"]').get_attribute('href') == 'https://coolcode.ca/halifaxnext/alderney-ferry.html'
                assert case_page.locator('h1').inner_text() in case_page.title()
                assert case_page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                for slug,code in [('halifax-ferry-terminal','1073'),('woodside-ferry','1075')]:
                    case_page.goto(f'http://127.0.0.1:{server.server_port}/halifaxnext/{slug}.html')
                    case_page.wait_for_function("code => document.querySelector('#stop-code').textContent.includes(code)", arg=code)
                    assert case_page.locator('link[rel="canonical"]').get_attribute('href') == 'https://coolcode.ca/halifaxnext/' + slug + '.html'
                    assert code in case_page.locator('.place-evidence').inner_text()
                    assert case_page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                if edition['sha256']=='410466dc3b002cc46e173ed5d365543564c8575605dc39b586ec80e71a244c09':
                    # Use a real departure with an artificial early prediction. With
                    # requests paused the timestamp must still expire on its own.
                    walking=browser.new_page(viewport={'width':390,'height':844})
                    date=__import__('datetime').datetime.fromisoformat('2026-12-13T17:00:00+00:00')
                    walking.clock.install(time=__import__('datetime').datetime.fromisoformat('2026-12-13T16:59:00+00:00'))
                    walking.clock.pause_at(date)
                    def fixture(route):
                        feed=parse_qs(urlparse(route.request.url).query)['feed'][0]
                        trip={'trip':{'id':'4690625','date':'20261213'},'stops':[
                            {'sequence':23,'id':'8330','departure':{'time':int(date.timestamp())+540}}]}
                        route.fulfill(json={'data':{'schema':1,'feed':feed,'timestamp':int(date.timestamp()),
                            'entities':[trip] if feed=='trips' else []}})
                    walking.route('https://coolcode-visitor-api.jeffdyer.workers.dev/api/**',fixture)
                    walking.goto(f'http://127.0.0.1:{server.server_port}/halifaxnext/?stop=8330')
                    walking.wait_for_selector('.badge.live')
                    walking.uncheck('#auto-live')
                    walking.fill('#walk','7')
                    assert walking.locator('#walk-options article').count()==2
                    prediction=walking.locator('#walk-options article').nth(1)
                    assert 'Predicted' in prediction.inner_text() and 'Scheduled' in prediction.inner_text()
                    assert '10B' in prediction.inner_text()
                    walking.clock.fast_forward(182000)
                    assert 'stale' in walking.inner_text('#live-status')
                    assert 'Predicted' not in walking.inner_text('#walk-options')
                    assert walking.locator('.badge.live').count()==0
                    walking.close()
                browser.close()
        finally:server.shutdown()
    print('Browser checks passed: schedule, ferries, persisted favourites, safe text, subpath and mobile layout')
if __name__=='__main__':main()
