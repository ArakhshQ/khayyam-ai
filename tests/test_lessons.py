import os,sys,tempfile,threading,shutil,json,time,re
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'.')
shutil.rmtree('/tmp/khayyam-lesson-voice',ignore_errors=True)
os.environ.update(DATABASE_URL='sqlite:///'+tempfile.mkdtemp()+'/t.db',SECRET_KEY='t',OPENAI_API_KEY='x',GROQ_API_KEY='x')
import app as A, metering as M, lessons as L
from database import db,User,TutorStudent
from auth import hash_password
from sqlalchemy import text
A.limiter.enabled=False; A.app.config['WTF_CSRF_ENABLED']=False
f=0
def chk(n,c,i=''):
    global f; print('ok  ' if c else 'FAIL',n,'' if c else str(i)[:300]); f+=not c
calls=[]; mode={'fail':False}
def create(**k):
    calls.append(k); time.sleep(.3)
    if mode['fail']: raise RuntimeError('no credit')
    class R: read=staticmethod(lambda: b'ID3'+k['input'].encode()+b'\0'*900)
    return R
A.openai_client.audio.speech.create=create
with A.app.app_context():
    db.create_all(); db.session.add(User(username='ali',email='a@t.t',password_hash=hash_password('password1'),is_verified=True,email_verified=True)); db.session.add(User(username='boss',email='b@t.t',password_hash=hash_password('password1'),is_verified=True,email_verified=True,is_admin=True)); db.session.commit()
c=A.app.test_client(); g=lambda u,**k:c.get(u,**k)
for u in ['/lessons','/practice','/offline','/sw.js','/manifest.webmanifest']+['/lessons/'+m['slug'] for m in L.INDEX]: chk(u,g(u).status_code==200)
chk('unknown lesson 404',g('/lessons/x').status_code==404 and g('/lessons/gravity/voice/99.mp3').status_code==404 and g('/lessons/../app.py').status_code==404)
out=[]
ts=[threading.Thread(target=lambda:out.append(A.app.test_client().get('/lessons/gravity/voice/0.mp3').status_code)) for _ in range(6)]
[t.start() for t in ts]; [t.join() for t in ts]
chk('six phones at once: recorded exactly once',out==[200]*6 and len(calls)==1,(out,len(calls)))
r=g('/lessons/gravity/voice/0.mp3?v=abc'); chk('served again without a new recording, kept a year',len(calls)==1 and 'max-age=31536000' in r.headers['Cache-Control'] and r.mimetype=='audio/mpeg',r.headers)
r=g('/lessons/gravity/voice/0.mp3',headers={'Range':'bytes=0-99'}); chk('range request',r.status_code==206 and len(r.data)==100)
shutil.rmtree('/tmp/khayyam-lesson-voice'); g('/lessons/gravity/voice/0.mp3'); chk('new server: comes from the database',len(calls)==1)
with A.app.app_context():
    r=db.session.execute(text("select user_id,mode,micro_usd from voice_usage" if 'micro_usd' in str(db.session.execute(text("select sql from sqlite_master where name='voice_usage'")).scalar()) else "select * from voice_usage")).all(); chk('cost recorded once',len(r)==1,r); print('   ',r)
    def spend(m): M.record_voice_usage(db,'big',1,M.utc_now().strftime('%Y-%m-%d'),'live','x',usage={},seconds=60,mode='class',micro=m); M._BREAKER['at']=0
    spend(16000000)
r=g('/lessons/gravity/voice/1.mp3'); chk('daily limit reached: no new recording',r.status_code==503 and len(calls)==1 and 'no-store' in r.headers['Cache-Control'],(r.status_code,len(calls)))
chk('already recorded still plays',g('/lessons/gravity/voice/0.mp3').status_code==200)
with A.app.app_context(): db.session.execute(text("delete from voice_usage where session_id='big'")); db.session.commit(); M._BREAKER['at']=0
mode['fail']=True; n0=len(calls); ts=[threading.Thread(target=lambda:A.app.test_client().get('/lessons/cell/voice/0.mp3')) for _ in range(6)]; [t.start() for t in ts]; [t.join() for t in ts]
chk('provider down, six waiting: only one try',len(calls)-n0==1,len(calls)-n0); time.sleep(.1); calls[:]=calls[:1]
a=g('/lessons/gravity/voice/2.mp3').status_code; b=g('/lessons/gravity/voice/3.mp3').status_code; chk('provider down: left alone for a while',a==b==503 and len(calls)==1,(a,b,len(calls))); mode['fail']=False
ev=lambda **k:c.post('/api/lesson/event',json=k)
chk('bad event refused',ev(slug='x',kind='start').status_code==400 and ev(slug='gravity',kind='zzz').status_code==400)
chk('guest events count',ev(slug='gravity',kind='start').json['ok'] and ev(slug='gravity',kind='start').json['ok'] and ev(slug='gravity',kind='quiz',right=99).json=={'ok':True,'xp':0})
chk('guest: nothing done',g('/api/lesson/done').json=={'done':{}})
c.post('/api/login',json={'email':'a@t.t','password':'password1'})
x=ev(slug='gravity',kind='quiz',right=2).json; chk('student: 2 of 5 gives 20 points',x['xp']==20,x)
d=g('/api/class/student').json['data']; chk('the tutor knows the weak topic','چرا سیب می‌افتد؟' in d['subjects']['science']['weak'],d)
x=ev(slug='gravity',kind='quiz',right=5).json; d=g('/api/class/student').json['data']; chk('done better: now strong, not weak; no points twice',x['xp']==0 and 'چرا سیب می‌افتد؟' in d['subjects']['science']['strong'] and 'چرا سیب می‌افتد؟' not in d['subjects']['science']['weak'] and d['lessons']['gravity']==100,(x,d))
c.delete('/api/class/student',json={}); d=g('/api/class/student').json['data']; chk('forget: memory gone, points and finished lessons stay','subjects' not in d and d['xp']['total']==20 and d['lessons'],d)
chk('admin page closed to students',g('/api/admin/lessons').status_code==302)
c.get('/logout'); c.post('/api/logout'); c=A.app.test_client(); g=lambda u,**k:c.get(u,**k); c.post('/api/login',json={'email':'b@t.t','password':'password1'})
r=g('/api/admin/lessons').json; row=[l for l in r['lessons'] if l['slug']=='gravity'][0]; chk('admin counters',row['start']==2 and row['quiz']==3 and row['pct']==80 and r['voices']==1 and r['voices_total']==99,(row,r['voices']))
import types; A.openai_client.audio.speech.create=lambda **k:(calls.append(k),types.SimpleNamespace(read=lambda:b'x'*900))[1]
n=len(calls); c.post('/api/admin/lessons'); 
for _ in range(60):
    time.sleep(.25); r=g('/api/admin/lessons').json
    if not r['working']: break
chk('admin makes all missing voices, once',r['voices']==99 and len(calls)-n==98,(r['voices'],len(calls)-n)); chars=sum(len(k['input']) for k in calls[n:]); print('    letters',chars,'about $%.2f'%(chars/11/60*.015))
h=g('/').get_data(as_text=True); un=[m for m in re.findall(r'/static/[\w./-]+\.(?:js|css)[^"\' ]*',h) if '?v=' not in m]; chk('every script and style has a fingerprint',not un,un)
u=re.search(r'/static/home\.js\?v=\w+',h).group(0); r=g(u); chk('fingerprinted file kept a year','immutable' in r.headers['Cache-Control']); chk('without a version: ten minutes','max-age=600' in g('/static/home.js').headers['Cache-Control'])
chk('pages are never kept',g('/').headers['Cache-Control']=='private, no-cache' and g('/sw.js').headers['Cache-Control']=='no-cache')
chk('sitemap has the lessons','/lessons/gravity' in g('/sitemap.xml').get_data(as_text=True))
chk('no 304 trouble',g(u,headers={'If-None-Match':g(u).headers.get('ETag','')}).status_code==304)
print('FAILS',f)
