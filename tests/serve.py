import os,sys,tempfile
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0,'.')
os.environ.update(DATABASE_URL='sqlite:///'+tempfile.mkdtemp()+'/t.db',SECRET_KEY='t',OPENAI_API_KEY='x',GROQ_API_KEY='x',SUMMARY_DISABLED='1')
import app as A
from database import db,User
from auth import hash_password
A.limiter.enabled=False
import io,wave,shutil,lessons as RL
shutil.rmtree('/tmp/khayyam-lesson-voice',ignore_errors=True)
class FakeSpeech:
    n=0
    def create(self,**k):
        FakeSpeech.n+=1; b=io.BytesIO(); w=wave.open(b,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b'\0\0'*8000*2); w.close()
        import time; time.sleep(.4)
        class R: read=staticmethod(lambda: b.getvalue())
        return R
A.openai_client.audio.speech.create=FakeSpeech().create
A.app.config['SESSION_COOKIE_SECURE']=False
with A.app.app_context():
    db.create_all(); db.session.add(User(username='ali',email='a@t.t',password_hash=hash_password('password1'),is_verified=True,email_verified=True,personality='coach')); db.session.add(User(username='boss',email='b@t.t',password_hash=hash_password('password1'),is_verified=True,email_verified=True,personality='coach',is_admin=True)); db.session.commit()
A.app.run(port=8765,threaded=True)
