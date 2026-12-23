"""Local, isolated browser check. Never connects to payment or delivery providers."""
import os,tempfile,threading,json
from playwright.sync_api import sync_playwright
from waitress import create_server

def run():
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        os.environ.update(SEAT_DB=tmp+'/test.db',DATABASE_URL='',REDIS_URL='',SV_ENV='local',
            SV_TESTING='1',PAYMENTS='demo',DELIVERY='terminal',TMDB_TOKEN='',LISTINGS_URL='',FOOTBALL_DATA_TOKEN='')
        import app
        server=create_server(app.app,host='127.0.0.1',port=0)
        threading.Thread(target=server.run,daemon=True).start()
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'),args=json.loads(os.getenv('CHROME_ARGS','[]')))
        try:
            for width in (1280,390):
                page=browser.new_page(viewport={'width':width,'height':820},reduced_motion='reduce')
                page.set_default_timeout(60000)
                errors=[]
                page.on('pageerror',lambda exc:errors.append(str(exc)))
                page.goto('http://127.0.0.1:'+str(server.effective_port))
                page.wait_for_selector('.mainAction')
                assert page.evaluate('document.body.scrollWidth')<=width
                page.fill('#search','Beyond Mars')
                page.locator('.posterCard').first.click()
                page.locator('.hall button').nth(0 if width==1280 else 1).click()
                page.wait_for_selector('#map button[data-id="F5"]')
                page.locator('#map button[data-id="F5"]').click()
                page.wait_for_selector('#peek strong')
                page.wait_for_function("document.getElementById('protection').textContent.includes('Protected')")
                assert 'F5' in page.locator('#peek').inner_text()
                page.evaluate("document.querySelector('#bar').scrollIntoView({block:'end'})")
                assert page.evaluate("document.querySelector('#scene canvas').getBoundingClientRect().bottom>0")
                assert page.evaluate('document.body.scrollWidth')<=width
                page.select_option('#drinks','1')
                page.locator('#reserve').click()
                page.wait_for_selector('#total:not(:empty)')
                assert '680' in page.locator('#total').inner_text()
                page.click('#proceed')
                page.click('#pay')
                page.wait_for_selector('#lines img')
                assert not errors,errors
                print(width,'PASS search, 3D seat, juice, demo checkout, QR',flush=True)
                page.close()
                # Use a different showtime for each simulated customer.
            game=next(x for x in app.events if x['model']>=3)
            page=browser.new_page(viewport={'width':390,'height':820})
            errors=[]
            page.on('pageerror',lambda exc:errors.append(str(exc)))
            page.goto('http://127.0.0.1:'+str(server.effective_port)+'/static/stadium.html?id='+str(game['id']))
            page.set_default_timeout(50000)
            page.click('#add')
            page.wait_for_function("document.getElementById('lease7').textContent.includes('Protected')")
            page.click('#hold')
            page.wait_for_selector('#total:not(:empty)')
            assert not errors,errors
            print('Stadium protection and checkout PASS')
        finally:
            browser.close()
            server.close()

if __name__=='__main__':run()
