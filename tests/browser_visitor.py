import sys
from playwright.sync_api import sync_playwright
V=sys.argv[1]; S='/tmp/khy_'+V+'_'; B='http://localhost:8765'; f=0
def chk(n,c,i=''):
    global f; print('ok  ' if c else 'FAIL',n,'' if c else str(i)[:300]); f+=not c
with sync_playwright() as pw:
    br=pw.chromium.launch(); ctx=br.new_context(viewport={'width':1280,'height':800} if V=='wide' else {'width':390,'height':800},is_mobile=V!='wide',has_touch=V!='wide'); p=ctx.new_page(); er=[]
    p.on('pageerror',lambda e:er.append(str(e)))
    p.goto(B+'/'); p.wait_for_timeout(3800); p.screenshot(path=S+'home.png')
    for s in ('class','lessons','voice','chat'):
        p.evaluate("s=>document.getElementById(s).scrollIntoView()",s); p.wait_for_timeout(4200 if s=='chat' else 2600); p.screenshot(path=S+'home_%s.png'%s)
    chk('order: class, voice, chat',p.evaluate("[...document.querySelectorAll('main section[id]')].map(x=>x.id).join()")=='top,class,lessons,voice,chat,faq')
    chk('no sideways scroll',p.evaluate('document.documentElement.scrollWidth-innerWidth')<=0)
    # a visitor picks a topic
    p.locator('#class .chip').nth(1).click(); p.wait_for_selector('#user-input'); p.wait_for_timeout(900)
    chk('the topic waits in the box, address clean','کسرها' in p.input_value('#user-input') and p.url==B+'/tutor',(p.input_value('#user-input'),p.url)); p.screenshot(path=S+'tutor.png')
    p.click('#send-btn'); p.wait_for_selector('.two-links',timeout=9000); p.wait_for_timeout(600); chk('a guest is invited to make an account (visible)',p.locator('.two-links a').first.is_visible() and p.locator('.two-links a').count()==2); p.screenshot(path=S+'guest.png')
    p.locator('.two-links a').nth(1).click(); p.wait_for_url('**/login'); p.fill('#email','a@t.t'); p.fill('#password','password1'); p.click('#submit-btn'); p.wait_for_url('**/tutor'); p.wait_for_timeout(1500)
    chk('after signing in: the class page, with the topic still there','کسرها' in p.input_value('#user-input'),p.input_value('#user-input'))
    p.goto(B+'/chat'); p.wait_for_timeout(1300); p.screenshot(path=S+'chat.png'); chk('chat points to the class',p.locator('.to-class').is_visible())
    p.locator('.to-class').click(); p.wait_for_url('**/tutor')
    p.goto(B+'/pricing'); p.wait_for_timeout(1300); chk('tutor plans first, one tab lit',p.locator('#tab-tutor').is_visible() and not p.locator('#tab-general').is_visible() and p.locator('.pr-tab.active').count()==1); p.screenshot(path=S+'price.png')
    p.click('#pt-general'); p.wait_for_timeout(300); chk('switching works',p.locator('#tab-general').is_visible() and p.locator('.pr-tab.active').count()==1)
    p.goto(B+'/pricing?tab=chat'); p.wait_for_timeout(500); chk('from the chat: chat plans',p.locator('#tab-general').is_visible())
    c2=br.new_context(viewport=p.viewport_size); g=c2.new_page(); g.on('pageerror',lambda e:er.append(str(e))); g.goto(B+'/tutor?sample=1'); g.wait_for_timeout(6500); g.screenshot(path=S+'sample.png'); chk('sample class plays for a guest',g.evaluate("!!window.__board || document.getElementById('board-empty').hidden"))
    chk('no page errors',not er,er)
print('FAILS',f)
