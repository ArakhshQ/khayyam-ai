import sys
from playwright.sync_api import sync_playwright
V=sys.argv[1]; S='/tmp/khy_P_'+V+'_'; B='http://localhost:8765'; f=0
def chk(n,c,i=''):
    global f; print('ok  ' if c else 'FAIL',n,'' if c else str(i)[:300]); f+=not c
kw=dict(viewport={'width':1280,'height':800}) if V=='wide' else dict(viewport={'width':390,'height':800},is_mobile=True,has_touch=True)
with sync_playwright() as pw:
    br=pw.chromium.launch(args=['--autoplay-policy=user-gesture-required']); ctx=br.new_context(**kw); p=ctx.new_page(); er=[]; posts=[]
    p.on('pageerror',lambda e:er.append(str(e))); p.on('request',lambda r:posts.append(r.post_data) if '/api/lesson/event' in r.url else None)
    p.goto(B+'/lessons'); p.locator('.ls-filter button').nth(2).click(); chk('filter',p.locator('.lc:visible').count()==2)
    p.locator('.lc:visible').nth(0).click(); p.wait_for_url('**/lessons/gravity'); p.wait_for_timeout(500); p.click('#start')
    p.wait_for_function("window.__board&&__board.playing",timeout=9000); p.wait_for_timeout(2500)
    p.screenshot(path=S+'play.png')
    au=p.evaluate("[document.querySelector('#player').className, document.getElementById('cap').textContent]"); chk('plays with a caption','playing' in au[0] and len(au[1])>10,au)
    chk('player fully on screen',p.evaluate("(()=>{const r=document.querySelector('.pl-bar').getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>0})()") or V=='wide')
    p.click('#play'); t=p.evaluate("__board.st"); p.wait_for_timeout(700); chk('pause stops',p.evaluate("__board.st")==t and not p.evaluate("__board.playing"))
    p.click('#play'); p.wait_for_timeout(500); chk('continues from the same place',p.evaluate("__board.playing") and p.evaluate("__board.st")>t and p.evaluate("__board.sceneIdx")==0)
    p.wait_for_function("__board.sceneIdx===1",timeout=30000); chk('goes to part 2 by itself',True)
    p.click('#next'); p.wait_for_timeout(900); chk('next',p.evaluate("__board.sceneIdx")==2); p.click('#prev'); p.wait_for_timeout(900); chk('previous',p.evaluate("__board.sceneIdx")==1)
    p.locator('#steps button').nth(6).click(); p.wait_for_timeout(900); chk('jump',p.evaluate("__board.sceneIdx")==6)
    p.click('#speed'); chk('speed',p.evaluate("__board.speed")==1.25)
    p.click('#voice'); p.wait_for_timeout(300); chk('mute remembered',p.evaluate("localStorage.getItem('khy_lesson_sound')")=='0' and p.evaluate("__board.playing"))
    p.evaluate("__board.speed=2"); p.wait_for_function("__board.sceneIdx===7",timeout=30000); chk('without sound it still moves on',True)
    p.locator('#steps button').nth(8).click(); p.wait_for_timeout(400); p.evaluate("__board.speed=2"); p.wait_for_function("document.getElementById('cap').textContent.includes('تمام شد')",timeout=30000); p.wait_for_timeout(1800)
    p.screenshot(path=S+'end.png'); chk('the quiz comes into view',p.evaluate("(()=>{const r=document.querySelector('.qz-a').getBoundingClientRect();return r.top<innerHeight&&r.bottom>0})()"))
    n=p.locator('.qz-c').count(); chk('four choices',n==4)
    for k in range(5):
        i=p.evaluate("[...document.querySelectorAll('.qz-c')].findIndex(b=>b._ok)"); 
        if k==1: i=(i+1)%4
        p.locator('.qz-c').nth(i).click(); p.wait_for_timeout(250)
        if k==1: p.screenshot(path=S+'wrong.png'); chk('wrong answer: the right one is shown with why',p.locator('.qz-c.ok').count()==1 and p.locator('.qz-c.no').count()==1 and len(p.inner_text('.qz-why'))>15)
        p.locator('.qz-after button').click(); p.wait_for_timeout(200)
    p.wait_for_timeout(500); p.screenshot(path=S+'score.png'); chk('score 4 of 5','۴ درست از ۵' in p.inner_text('.qz-end'),p.inner_text('.qz-end')); chk('ask the teacher about the mistake','/tutor?say=' in p.locator('.qz-row .btn-gold').get_attribute('href'))
    chk('events sent: start, finish, quiz',[x for x in ('"start"','"finish"','"quiz"') if any(x in (q or '') for q in posts)]==['"start"','"finish"','"quiz"'],posts)
    p.goto(B+'/lessons'); p.wait_for_timeout(500); chk('marked done in the list','۸۰' in p.locator('[data-slug=gravity] .lc-done').inner_text())
    # unfinished lesson: resume
    p.evaluate("localStorage.setItem('khy_lesson_sound','1')"); p.goto(B+'/lessons/fractions'); p.click('#start'); p.wait_for_function("window.__board&&__board.playing"); p.locator('#steps button').nth(3).click(); p.wait_for_timeout(1200); p.goto(B+'/lessons'); p.wait_for_timeout(400); chk('offers to continue',p.locator('#ls-resume').is_visible() and p.locator('#ls-resume').get_attribute('href')=='/lessons/fractions#4')
    p.click('#ls-resume'); p.wait_for_timeout(500); p.click('#start'); p.wait_for_timeout(1500); chk('continues at part 4',p.evaluate("__board.sceneIdx")==3)
    # voice broken -> silent lesson still runs
    p.route('**/voice/*.mp3*',lambda r:r.fulfill(status=503)); c3=br.new_context(**kw,service_workers='block'); q=c3.new_page(); q.route('**/voice/*.mp3*',lambda r:r.fulfill(status=503)); q.goto(B+'/lessons/atom'); q.click('#start'); q.wait_for_function("window.__board&&__board.sceneIdx===1",timeout=30000); chk('no voice available: the lesson runs on captions',True)
    # practice
    p.goto(B+'/practice?s=english'); p.wait_for_timeout(400); chk('practice by subject','۵' in p.inner_text('.qz-top') and p.locator('.ls-filter .on').inner_text()=='انگلیسی',p.inner_text('.qz-top')); p.screenshot(path=S+'practice.png')
    # offline
    p.wait_for_function("navigator.serviceWorker.controller",timeout=9000); p.goto(B+'/lessons/cell'); p.wait_for_timeout(3500); ctx.set_offline(True)
    p.goto(B+'/lessons/cell'); p.wait_for_timeout(500); p.click('#start'); p.wait_for_function("window.__board&&__board.playing",timeout=15000); chk('a visited lesson plays without internet',True)
    p.goto(B+'/tutor'); p.wait_for_timeout(700); chk('no-connection page lists kept lessons','انترنت وصل نیست' in p.inner_text('h1') and p.locator('#off-list a').count()>=2,p.inner_text('body')); p.screenshot(path=S+'offline.png')
    ctx.set_offline(False); p.wait_for_timeout(2500); keys=p.evaluate("caches.open('khy-pages').then(c=>c.keys()).then(k=>k.map(x=>new URL(x.url).pathname))"); chk('nothing private is kept',all(k in('/offline','/lessons','/practice') or k.startswith('/lessons/') for k in keys),keys)
    p.goto(B+'/tutor'); p.wait_for_timeout(900); chk('online again',p.locator('#user-input').is_visible() and p.locator('.sample-link').get_attribute('href')=='/lessons')
    chk('no page errors',not er,er)
print('FAILS',f)
