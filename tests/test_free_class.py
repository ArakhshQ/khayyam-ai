"""The free class (free_class.py) without any real service."""
import os,sys,tempfile,json
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'.')
os.environ.update(DATABASE_URL='sqlite:///'+tempfile.mkdtemp()+'/t.db',SECRET_KEY='t',OPENAI_API_KEY='x',GROQ_API_KEY='x',FREE_CLASS='on',
                  FREE_GEMINI_KEY='',FREE_AZURE_SPEECH_KEY='',FREE_AZURE_SPEECH_REGION='',FREE_BRAIN_MODEL='')
import app as A, free_class as F
from database import db,User
from auth import hash_password
A.limiter.enabled=False; A.app.config.update(WTF_CSRF_ENABLED=False,SESSION_COOKIE_SECURE=False); A.app.instance_path
fails=0
def chk(n,ok,x=''):
    global fails; fails+=0 if ok else 1; print('ok  ' if ok else 'FAIL',n,'' if ok else x)
R=F.BeatReader
src='```json\n[{"say":"یک {نیم} است","do":[{"op":"math","m":"\\frac{1}{2} \\times 4"}]},\n{"say":"دو \\"نقل\\"","do":[]}, {bad}, {"say":"سه"}]\n```'
r=R(); got=[]
for ch in src: got+=r.feed(ch)
chk('beats read one letter at a time, broken one skipped',[b['say'] for b in got]==['یک {نیم} است','دو "نقل"','سه'],got)
chk('one backslash in a formula is repaired',got[0]['do'][0]['m']=='\\frac{1}{2} \\times 4',got[0])
chk('doubled backslashes stay right',R().feed('{"say":"x","do":[{"m":"\\\\frac{1}{2}"}]}')[0]['do'][0]['m']=='\\frac{1}{2}')
c=A.app.test_client()
chk('needs an account',c.get('/free').status_code in (302,401) and c.post('/api/free/ask',json={'q':'x'}).status_code in (302,401))
with A.app.app_context():
    db.create_all(); db.session.add(User(username='ali',email='a@t.t',password_hash=hash_password('password1'),is_verified=True,email_verified=True,personality='coach')); db.session.commit()
r=c.post('/api/login',json={'email':'a@t.t','password':'password1'}); page=c.get('/free'); chk('page opens',page.status_code==200,(r.status_code,page.status_code))
import re
def cls(): return re.search(r'"cls": ?"(\w+)"',c.get('/free').text).group(1)
def ask(k,q='س',**kw):
    r=c.post('/api/free/ask',json=dict(cls=k,q=q,**kw)); return r.status_code,[json.loads(l) for l in r.text.splitlines() if l.startswith('{')] if r.status_code==200 else r.json
k=cls(); s,o=ask(k); b=[x for x in o if x['type']=='beat']
chk('example answer: every beat and every drawing survives the checker',s==200 and len(b)==len(F.EXAMPLE) and [len(x['beat']['do']) for x in b]==[len(x['do']) for x in F.EXAMPLE],o)
chk('a later sentence circles what an earlier one wrote',[x for x in b[4]['beat']['do'] if x['op']=='mark'][0]['target']=='f3_f',b[4])
chk('no voice key: 404',c.get('/api/free/voice/%s/0'%k).status_code==404)
s,o=ask(k,shown=2); chk('interrupted after 2: goes on from there',[x['i'] for x in o if x['type']=='beat'][0]==2,o)
chk('an older page is refused',ask('old')[0]==409)
# a stand-in Gemma and Azure
os.environ.update(FREE_GEMINI_KEY='g',FREE_AZURE_SPEECH_KEY='a',FREE_AZURE_SPEECH_REGION='eastus',FREE_VOICE='test-'+os.urandom(4).hex())
seen={}; calls=[]
def fake(t):
    def f(model,system,prompt,key,wait=0): seen.update(model=model,prompt=prompt,key=key); yield from [t[i:i+7] for i in range(0,len(t),7)]
    return f
F.brain_stream=fake('{"say":"دو جمع دو چهار می‌شود.","do":[{"op":"math","m":"2+2=4"}]}\n{"say":"غلط","do":[{"op":"math","m":"2+3=6"}]}\n{"say":"بعدی"}')
k=cls(); s,o=ask(k,'دو جمع دو؟',model='gpt-6.2-sol')
chk('a wrong sum stops the answer before the board',[x['type'] for x in o]==['beat','stopped'],o)
chk('own key only, unknown model refused',seen['key']=='g' and seen['model'] in F.BRAINS,seen)
F.azure_voice=lambda say,*a: calls.append(say) or b'mp3'
made=[c.get('/api/free/voice/%s/0'%k) for _ in range(2)]; chk('voice made once, then reused',[r.data for r in made]==[b'mp3']*2 and len(calls)==1,calls)
chk('no voice for a sentence that does not exist',c.get('/api/free/voice/%s/7'%k).status_code==404)
ask(k,'چرا؟',shown=1); chk('the brain sees the class so far',all(w in seen['prompt'] for w in ('دو جمع دو؟','چهار می‌شود','چرا؟')),seen['prompt'])
H=[]; F.azure_hear=lambda w,*a: H.append(len(w)) or 'قانون دوم چیست؟'
def wav(s,rate=16000): n=int(s*32000); return b'RIFF'+(36+n).to_bytes(4,'little')+b'WAVEfmt '+(16).to_bytes(4,'little')+b'\1\0\1\0'+rate.to_bytes(4,'little')+(32000).to_bytes(4,'little')+b'\2\0\x10\0data'+n.to_bytes(4,'little')+b'\0'*n
hear=lambda b: c.post('/api/free/hear',data=b,content_type='audio/wav')
r=hear(wav(2)); chk('a spoken question becomes text',r.status_code==200 and r.json['text']=='قانون دوم چیست؟',r.data)
chk('too long, too short, not a recording: never sent',[hear(b).status_code for b in (wav(25),wav(.1),b'x'*5000,wav(2,8000))]==[400]*4 and len(H)==1,H)
os.environ['FREE_MONTHLY_HEAR']='4'; chk('monthly limit for listening',hear(wav(2)).status_code==429 and len(H)==1,H)
os.environ['FREE_MONTHLY_CHARS']='1'; os.environ['FREE_VOICE']+='x'; chk('monthly voice limit',c.get('/api/free/voice/%s/0'%k).status_code==429 and len(calls)==1)
os.environ['FREE_USER_DAILY_ASKS']='2'; chk('daily question limit',ask(k)[0]==429)
def boom(*a):
    raise F.FreeError('limit','429'); yield
os.environ['FREE_USER_DAILY_ASKS']='99'; F.brain_stream=boom; chk('Google limit is told plainly',ask(k)[1]==[{'type':'error','code':'limit'}])
tried=[]; F.BUSY.clear()
def busy(model,system,prompt,key,wait=0):
    tried.append(model)
    if len(tried)<3: raise F.FreeError('busy','503')
    yield '{"say":"سلام شاگرد"}'
F.brain_stream=busy; o=ask(k,model=F.BRAINS[1])[1]
chk('overloaded model: the next free one answers',tried==[F.BRAINS[1],F.BRAINS[0],F.SPARES[0]] and o[0]['model']==F.SPARES[0] and o[0]['type']=='beat',(tried,o))
def half(model,system,prompt,key,wait=0):
    tried.append(model); yield '{"say":"نیم جواب"}'; raise F.FreeError('busy','cut')
tried.clear(); F.BUSY.clear(); F.brain_stream=half; o=ask(k)[1]; chk('cut off in the middle: no second model starts over',len(tried)==1 and [x['type'] for x in o]==['beat','error'],(tried,o))
def nokey(model,*a):
    tried.append(model); raise F.FreeError('key','403'); yield
tried.clear(); F.brain_stream=nokey; o=ask(k)[1]; chk('a refused key is told at once',len(tried)==1 and o[0]['code']=='key',(tried,o))
import shutil,glob
for f in glob.glob(os.path.join(A.app.instance_path,'free-voice','*.mp3')):
    if open(f,'rb').read()==b'mp3': os.remove(f)
tried.clear(); F.BUSY.clear(); F.BUSY[F.BRAINS[0]]=9e12; F.brain_stream=busy; tried+=['','']; ask(k); chk('a model that was just overloaded is not asked first',tried[2]==F.BRAINS[1],tried)
print('FAILS',fails)
