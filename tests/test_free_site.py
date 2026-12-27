"""The small test website (free_site.py) without any real service."""
import os,sys,json,re
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'.')
os.environ.update(FREE_SITE_CODE='',COOKIE_SECURE='false',FREE_GEMINI_KEY='',FREE_AZURE_SPEECH_KEY='',FREE_AZURE_SPEECH_REGION='')
import free_site as S
fails=0
def chk(n,ok,x=''):
    global fails; fails+=0 if ok else 1; print('ok  ' if ok else 'FAIL',n,'' if ok else x)
tok=lambda h: re.search(r'csrf-token" content="([^"]+)',h).group(1)
c=S.app.test_client(); enter=lambda code: c.post('/',data={'code':code,'csrf_token':tok(c.get('/').text)})
chk('no code set: closed for everyone','FREE_SITE_CODE' in enter('').text and c.get('/free').status_code==302)
os.environ['FREE_SITE_CODE']='khayyam-test'
chk('a wrong code stays outside',enter('x').status_code==200 and c.get('/free').status_code==302 and enter('کود').status_code==200)
r=c.post('/api/free/ask',json={'q':'x'}); chk('no entry to the teacher without the code',r.status_code in (400,401),r.status_code)
chk('right code opens the class',enter('khayyam-test').location=='/free')
d=S.app.test_client(); r=d.post('/',data={'code':'khayyam-test','csrf_token':'old'}); chk('an old page: a fresh code page, and nobody gets in',r.status_code==400 and 'name="code"' in r.text and 'session token' not in r.text and d.get('/free').status_code==302,r.text[:200])
chk('the fresh page works at once',d.post('/',data={'code':'khayyam-test','csrf_token':tok(r.text)}).location=='/free')
p=c.get('/free'); chk('page has no links to the real site',p.status_code==200 and '/pricing' not in p.text and 'free_class.js' in p.text)
k=json.loads(re.search(r'window\.FREE = (\{.*?\});',p.text).group(1))['cls']
chk('without the page token: refused',c.post('/api/free/ask',json={'cls':k,'q':'x'}).status_code==400)
r=c.post('/api/free/ask',json={'cls':k,'q':'زلزله چیست؟'},headers={'X-CSRFToken':tok(p.text)}); o=[json.loads(l) for l in r.text.splitlines()]
chk('the teacher answers',r.status_code==200 and [x['type'] for x in o]==['beat']*6+['done'],r.text[:300])
for f in set(re.findall(r'(?:src|href)="(/static/[^"?]+)',p.text+c.get('/').text)): chk('file '+f,c.get(f).status_code==200)
os.environ['FREE_GEMINI_KEY']='g'; os.environ['FREE_USER_DAILY_ASKS']='1'
import free_class as F; F.brain_stream=lambda *a: (x for x in ['{"say":"سلام شاگرد"}'])
h={'X-CSRFToken':tok(p.text)}; got=[c.post('/api/free/ask',json={'cls':k,'q':'x'},headers=h).status_code for _ in range(2)]
chk('its own counter works',got==[200,429],got)
chk('the app of the real site is not loaded','app' not in sys.modules)
print('FAILS',fails)
