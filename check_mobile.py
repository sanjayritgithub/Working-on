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
        name=os.getenv('ENGINE','chromium')
        config=dict(executable_path=os.getenv('CHROME_BIN'),args=json.loads(os.getenv('CHROME_ARGS','[]'))) if name=='chromium' else {}
        browser=getattr(pw,name).launch(**config)
        base=f'http://127.0.0.1:{server.effective_port}'
        print(name,browser.version,flush=True)
        try:
            animated=os.getenv('QC_ANIMATED')=='1'
            cases=[('concert',812,375)] if animated else [('concert',390,844),('standing',740,360),('theatre',360,800)]
            for flow,w,h in cases:
                page=browser.new_page(viewport=dict(width=w,height=h),has_touch=True,is_mobile=name!='firefox',reduced_motion='no-preference' if animated else 'reduce')
                page.set_default_timeout(45000)
                errors=[]
                page.on('pageerror',lambda err: errors.append(str(err)))
                if flow=='standing':
                    page.add_init_script("const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t.startsWith('webgl')?null:orig.call(this,t,...a)}")
                try:
                    if flow=='theatre':
                        page.goto(base)
                        page.wait_for_selector('.mainAction')
                        page.fill('#search','Beyond Mars')
                        page.locator('.posterCard').first.tap()
                        page.locator('.hall button').first.tap()
                        page.tap('#allRows')
                        page.locator('#rowGuide button').nth(5).tap()
                        page.locator('#map button[data-id="F5"]').tap()
                        page.wait_for_function("document.querySelector('#protection').textContent.includes('Protected')")
                        assert 'F5' in page.inner_text('#summary')
                        button='#reserve'
                    else:
                        page.goto(base+'/static/arena.html?id='+str(app.events[0]['id']))
                        page.wait_for_selector('#seats button')
                        page.wait_for_function("document.querySelector('#mode').textContent.match(/overview|unavailable/)")
                        if flow=='standing':
                            page.wait_for_selector('#viewer.flat')
                            page.tap('#floor')
                            page.tap('#more')
                        else:
                            if animated:page.wait_for_selector('#scene canvas')
                            if page.is_visible('#scene canvas'):
                                page.tap('#expand')
                                page.wait_for_selector('#viewer.expanded')
                                page.tap('#expand')
                                page.tap('#section')
                            page.tap('#seats button:nth-child(7)')
                        page.wait_for_function("document.querySelector('#message').textContent.includes('Protected')")
                        button='#hold'
                    print(flow,w,h,'canvas',page.is_visible('#scene canvas'),flush=True)
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
                    if animated:
                        page.wait_for_timeout(1400)
                        page.tap('#plus')
                        page.tap('#audio10')
                        page.wait_for_function("document.querySelector('#audio10').getAttribute('aria-pressed')==='true'")
                        page.tap('#audio10')
                        print("Render sample",page.evaluate("""async()=>{
                          const frames=[];
                          window.svFrame=()=>frames.push(performance.now());
                          await new Promise(r=>setTimeout(r,5000));
                          delete window.svFrame;
                          if(frames.length<2)throw Error("Insufficient frames");
                          const d=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b);
                          return {frames:frames.length,fps:1000*d.length/(frames.at(-1)-frames[0]),p95ms:d[Math.floor(.95*d.length)]};
                        }"""),flush=True)
                    if os.getenv('QC_CAPTURE'):page.screenshot(path='/tmp/'+name+flow+'.jpg')
                    if not animated and flow=='concert' and page.is_visible('#scene canvas'):
                        page.eval_on_selector('#scene canvas', "c=>c.dispatchEvent(new Event('webglcontextlost'))")
                        page.wait_for_selector('#viewer.flat')
                        assert page.get_attribute('#seats button:nth-child(7)','aria-pressed')=='true'
                    page.tap(button)
                    page.wait_for_url('**/static/checkout.html?**')
                    page.wait_for_selector('#total:not(:empty)')
                    amount={'concert':'3499','standing':'9998','theatre':'600'}[flow]
                    assert amount in page.inner_text('#total').replace(',','')
                    print(page.inner_text('#total'),flush=True)
                    page.tap('#proceed')
                    page.tap('#pay')
                    page.wait_for_selector('#lines img')
                    page.wait_for_function("document.querySelector('#lines img').naturalWidth>0")
                    assert not errors,errors
                    print(flow,'QR PASS',flush=True)
                finally:
                    if errors:print(errors,flush=True)
                    page.close()
        finally:
            browser.close()
            server.close()
if __name__=='__main__':run()
