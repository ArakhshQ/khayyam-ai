import os,sys,tempfile,datetime as D
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'.')
os.environ.update(DATABASE_URL='sqlite:///'+tempfile.mkdtemp()+'/t.db',SECRET_KEY='t',OPENAI_API_KEY='x',GROQ_API_KEY='x')
for k in ('GLOBAL_DAILY_USD_LIMIT',): os.environ.pop(k,None)
import app as A, metering as M
from database import db,User
from auth import hash_password
from sqlalchemy import text
A.limiter.enabled=False; A.app.config['WTF_CSRF_ENABLED']=False
f=0
def chk(n,c,i=''):
    global f; print('ok  ' if c else 'FAIL',n,'' if c else i); f+=not c
with A.app.app_context():
    db.create_all()
    for n in 'ab': db.session.add(User(username=n*3,email=n+'@t.t',password_hash=hash_password('password1'),is_verified=True,email_verified=True))
    db.session.commit()
    chk('daily limit is 15',M.GLOBAL_DAILY_USD_LIMIT==15)
    chk('free voice total still $1',abs(M.voice_pool_caps('tutor','free')[0]+M.voice_pool_caps('chat','free')[0]-1)<1e-9)
    q=A._voice_quota_snapshot(1,'tutor'); chk('free class voice: whole month at once',q['week']['monthly'] and q['week']['left_usd']==.8 and q['usd_cap']==.8,q)
    now=M.utc_now()
    def spend(uid,sid,micro,mode,day=None):
        M.record_voice_usage(db,sid,uid,day or now.strftime('%Y-%m-%d'),'live','gpt-live-1.1',usage={},seconds=60,mode=mode,micro=micro)
    spend(1,'s1',500000,'class'); q=A._voice_quota_snapshot(1,'tutor'); chk('after $0.50: 30 cents left',abs(q['week']['left_usd']-.3)<1e-6 and q['remaining_seconds']>0,q['week'])
    spend(1,'s2',310000,'class'); q=A._voice_quota_snapshot(1,'tutor'); chk('after $0.81: the class voice is closed, no borrowing',q['remaining_seconds']==0 and not q['week']['can_borrow'],q)
    chk('chat voice is separate',A._voice_quota_snapshot(1,'chat')['remaining_seconds']>0)
    chk('other plans keep weeks',M.voice_week_status(db,1,'tutor_pro').get('monthly') is None and M.voice_week_status(db,1,'tutor_pro')['limit']==7500000)
    dec=M.voice_week_status(db,1,'free',D.datetime(2026,12,31,23)); chk('December rolls into January',D.datetime.utcfromtimestamp(dec['resets_at'])==D.datetime(2027,1,1),dec)
    chk('breaker closed at $0.81',not M.breaker_open(db)); 
    spend(2,'s3',14300000,'class'); M._BREAKER['at']=0; chk('everything stops at $15 in a day',M.breaker_open(db))
c=A.app.test_client()
for u,e in (('/login','"/tutor"'),('/login?next=/chat','"/chat"'),('/login?next=https://evil.com','"/tutor"'),('/login?next=//evil.com','"/tutor"')): chk(u,('window.location.href = '+e) in c.get(u).get_data(as_text=True))
c.post('/api/login',json={'email':'a@t.t','password':'password1'}); r=c.get('/login'); chk('signed in -> class',r.status_code==302 and r.location.endswith('/tutor'),r.location)
for p in ('/','/tutor','/chat','/pricing','/pricing?tab=chat','/profile','/terms','/privacy','/register','/sitemap.xml','/tutor/classic','/admin'): chk(p,c.get(p).status_code in (200,302,403),c.get(p).status_code)
print('FAILS',f)
