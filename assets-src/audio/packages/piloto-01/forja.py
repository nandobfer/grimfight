"""Grimfight • piloto V1. Executar com pnpm audio:generate."""
import io, zipfile, subprocess, json, base64, hashlib, re
from pathlib import Path
from functools import lru_cache
import numpy as np
import scipy.signal as sig
import scipy.ndimage as ndi
import soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe

import os, sys
A=Path(os.environ['SFX_SOURCE'])/'amostras'
M=Path(sys.argv[1]); M.mkdir(parents=True,exist_ok=False)
R=44100
vzip=Path(os.environ['SFX_VSCO'])
banks=[zipfile.ZipFile(f) for f in [A/'RPGsounds_Kenney.zip',A/'battle_sound_effects_0.zip',vzip]]
mapping={}
for bank in banks:
    for file in bank.namelist():
        if file.endswith(('.wav','.ogg')) and '/temp/' not in file:
            mapping.setdefault(Path(file).stem,(bank,file))
for file in A.glob('*'):
    if file.suffix in ('.ogg','.wav'): mapping[file.stem]=(None,file)
used={}
def n(s):return round(R*s)
def axis(s):return np.arange(n(s))/R
def amp(db):return 10**(db/20)
def db(a):return 20*np.log10(np.maximum(1e-10,a))
def peak(x):return np.abs(x).max()
def filt(x,lo=0,hi=0):
    if not (lo or hi):return x
    sos=sig.butter(2,(lo,hi) if hi and lo else lo or hi,'bandpass' if lo and hi else 'highpass' if lo else 'lowpass',fs=R,output='sos')
    return sig.sosfilt(sos,x,axis=0)
def fade(x,a=.001,d=.02):
    x=x.copy()
    for y,l in [(x,a),(x[::-1],d)]:
        k=min(n(l),len(x))
        if k:y[:k]*=np.sin(np.linspace(0,np.pi/2,k))[(slice(None),)+(None,)*(x.ndim-1)]**2
    return x
def speed(x,r):
    if r>1.03:x=filt(x,0,min(19900,19200/r))
    return np.interp(np.arange(0,len(x)-1,r),np.arange(len(x)),x)
def power(x,secs=.038):
    y=x*x
    if x.ndim==2:y=y.mean(axis=1)
    return np.sqrt(max(1e-14,ndi.uniform_filter1d(y,size=min(len(y),n(secs)),mode='constant').max()))
def norm(x):
    return x/max(power(x),peak(x)/7,1e-7)
@lru_cache(None)
def sample(key):
    bank,f=mapping[key]
    raw=bank.read(f) if bank else f.read_bytes()
    used[key]=dict(file=str(f) if bank else f.name,sha256=hashlib.sha256(raw).hexdigest())
    x,r=sf.read(io.BytesIO(raw),always_2d=True)
    x=x.mean(axis=1)
    if r!=R:x=sig.resample_poly(x,R//np.gcd(r,R),r//np.gcd(r,R))
    x=filt(x,30)
    return x[max(0,np.argmax(abs(x)>peak(x)*.035)-n(.002)):]
def noise(d,lo,hi):
    return filt(rng.standard_normal(n(d)),lo,hi)
def osc(f):return np.sin(2*np.pi*np.cumsum(f)/R)
def slow(t,dt):
    pts=np.arange(0,t[-1]+dt,dt)
    return np.interp(t,pts,rng.uniform(-1,1,len(pts)))
def hall(x,d,wet):
    t=axis(d); out=x.copy()
    for c in range(2):
        ir=noise(d,160,5300)*np.exp(-7*t/d)*(1-np.exp(-60*t))
        for ms in (16,28,39,57,71):
            ir[n(ms*.001+u(-.002,.002))]+=u(-7,7)
        ir/=np.linalg.norm(ir)
        out[n(.012):,c]+=wet*sig.oaconvolve(x[:,c]*.8+x[:,1-c]*.2,ir)[:len(x)-n(.012)]
    return out
class Mix:
    def __init__(self,d):
        self.x=np.zeros((n(d),2))
    def put(self,at,x,g,p=0):
        i=n(at); k=min(len(x),len(self.x)-i)
        if k>0:self.x[i:i+k]+=x[:k].reshape(k,-1)*g*np.sqrt([1-p,1+p])
    def hit(self,at,x,g,p=0,a=.0006,d=.018):
        self.put(at,norm(fade(x,a,d)),g,p)
    def wav(self,at,k,g,r=1,dur=1,p=0,lo=0,hi=0,start=0,tail=.05,rev=False):
        y=sample(k)[n(start):n(start+r*dur+.001)]
        y=filt(speed(y,r),lo,hi)
        self.hit(at,y[::-1] if rev else y,g,p,.00055,tail)
    def wind(self,at,d,g,lo,hi,attack,decay,p=0,rough=.24):
        t=axis(d);e=(1-np.exp(-t/attack))*np.exp(-t/decay)
        self.hit(at,noise(d,lo,hi)*e*(1+rough*slow(t,.024)),g,p,d=min(.075,d/4))
    def boom(self,at,g,f,end,d,k=.033):
        t=axis(d);y=osc(end+(f-end)*np.exp(-t/k))
        self.hit(at,(y+.18*y**3)*np.exp(-4.8*t/d),g,a=.002)
    def ring(self,at,g,f,d,p=0,drift=0,a=.0008):
        t=axis(d);z=osc(f*(1+drift*t/d+.002*np.sin(32*t)))
        self.hit(at,z*np.exp(-5*t/d),g,p,a=a)
    def rush(self,at,d,g,c=.55,p=0,base=185):
        t=axis(d);s=t/d
        for lo,hi,v,b,w in [(65,630,.8,0,.2),(440,3200,.56,-.036,.145),(3200,10500,.23,-.06,.1)]:
            self.hit(at,noise(d,lo,hi)*np.exp(-((s-c-b)/w)**2)*(1+.23*slow(t,.013)),g*v,p)
        self.hit(at,osc(base*(1.48-.95*s))*np.exp(-((s-c)/.205)**2),g*.32,p)
    def shards(self,at,count,span,g,f):
        for i in range(count):
            z=u(0,1)**1.65;pos=u(-.78,.78);hz=f*u(.7,2.1)
            gain=g*u(.3,1)*(1-z*.75);t=at+z*span
            self.ring(t,gain,hz,u(.038,.23),pos,.024)
            self.wind(t,.04,gain*.81,1600,12900,.0003,.004,pos)
            if i%3==0:self.ring(t+.021,gain*.45,hz*1.35,.087,pos)

titles=['Corte de espada','Impacto no aço','Bloqueio de escudo','Disparo de flecha','Flecha no alvo','Bola de fogo','Impacto de fogo','Explosão arcana','Congelamento','Gelo se partindo','Relâmpago','Coleta de ouro','Abertura de baú','Cura','Morte']
slugs='espada aco escudo disparo flechada bola-de-fogo impacto-de-fogo explosao congelamento estilhacos relampago ouro bau cura morte'.split()
durations=[.64,.83,1.07,.82,.65,1.05,1.19,3.35,1.55,1.36,2.04,.83,1.78,1.97,2.12]
levels=[-16,-14.6,-14.3,-16.8,-15,-16,-14.2,-11.8,-17,-14.8,-13,-19,-16.6,-18,-15.5]
def render(i,v):
    global rng,u
    rng=np.random.default_rng(273000+100*i+v);u=rng.uniform
    r=[1,.936,1.072][v];p=[0,-.09,.09][v]
    m=Mix(durations[i-1]); w=m.wav; h=m.hit;wind=m.wind;b=m.boom;ring=m.ring
    bd='BDrumNewhit_v6_rr1_Sum';wood='LogDrumLo_MedM_v3_rr1_Sum';iron='Anvil_Hit1_v3_Sum'
    wet=.15; room=.58
    if i==1:
        w(0,['swish_2','swish_4','swish_3'][v],.83,.86*r,.41,lo=115)
        m.rush(.009,.246,.92,.38,p,224*r)
        w(.02,'knifeSlice',.47,1.18*r,.36,-p,720)
        w(.092,'drawKnife2',.25,1.43*r,.31,.13,1600)
        ring(.102,.078,1795*r,.26,-.11,-.08)
    if i==2:
        w(0,'chop',.72,1.07*r,.23)
        w(.004,iron,.56,.96*r,.57,p,480,6300,tail=.27)
        w(.011,'metal_hit2',.49,.78*r,.47,-p,240,6500,tail=.22)
        b(.002,.68,245,94,.18);wind(.002,.19,.5,360,7600,.0007,.025)
        m.shards(.035,6,.18,.082,3200)
    if i==3:
        w(0,'metalPot3',.83,.57*r,.71,hi=5500,tail=.33)
        w(.002,'Anvil_Hit1_v2_Sum',.65,.745*r,.74,lo=630,tail=.38)
        w(.006,wood,.48,.75,.25);w(.008,bd,.53,1.61,.34,hi=300)
        w(.084,'metalLatch',.33,.81*r,.28,-.19)
        b(.004,.86,188,69,.31);ring(.012,.18,461*r,.65,p,-.018)
        wind(.01,.22,.38,110,1800,.004,.044);wet=.23
    if i==4:
        w(0,'Bow',.94,r,.53);w(.008,'beltHandle1',.29,1.44*r,.17,lo=420)
        t=axis(.24);hz=184*r*(1+.28*np.exp(-t*36))
        twang=sum(osc(hz*j*(1+.002*j*j))*np.exp(-t*(15+j*4))/j**.74 for j in range(1,8))
        h(.012,twang,.49);wind(.003,.15,.41,800,8200,.001,.016)
        m.rush(.032,.367,.57,.33,-.17,475*r)
        w(.044,'swish_4',.38,1.41*r,.31,.17,760)
        t=axis(.38);h(.034,osc(1460*r*np.exp(-2.4*t))*np.sin(np.pi*t/.38)**2,.078,.24)
    if i==5:
        w(0,'chop',.96,.79*r,.25);w(.004,wood,.51,1.18*r,.24)
        w(.014,'dropLeather',.52,1.33,.26,p)
        wind(.002,.18,.62,460,5300,.001,.021);b(.002,.72,196,76,.21)
        t=axis(.34);h(.027,osc(333*r+16*np.sin(98*t))*np.exp(-14*t),.128,p)
        for j in range(4):w(.047+.036*j,'metalClick',.079/(j+1),u(1.5,2),.057,u(-.38,.38))
    if i==6:
        w(.004,'fire-1_0',.54,1.3*r,.7,start=.33*v,tail=.34)
        m.rush(0,.46,1.05,.31,p,153*r);b(.104,.48,186,59,.42,.077)
        wind(.001,.52,.51,900,10000,.012,.117)
        wind(.048,.81,.85,70,650,.052,.176,rough=.67)
        t=axis(.51);h(.002,osc(82*r+380*(1-np.exp(-t*11)))*np.exp(-6*t),.19)
        for j in range(10):wind(u(.08,.59),.08,u(.05,.16),660,7100,.001,.012,u(-.67,.67))
    if i==7:
        w(0,'chop',.44,.68*r,.23);w(.006,bd,.57,1.94*r,.44)
        w(.009,'fire-1_0',.45,.8*r,.86,p,start=.94+.18*v,tail=.4)
        b(.002,.85,203,58,.36,.022);wind(0,.36,.71,240,6700,.0008,.053)
        wind(.005,.73,1.02,66,860,.011,.121,rough=.64)
        for j in range(13):wind(.018+u(0,1)**2*.52,.065,u(.07,.22),1300,9800,.0004,.007,u(-.54,.54))
        wet=.24
    if i==8:
        room=2.32;wet=.36
        m.rush(.003,.367,.58,.72,p,104)
        t=axis(.295);h(0,osc(64*r*2**(3*t/.295))*(t/.295)**2,.31,d=.008)
        w(.001,'gongscrape_pp',.31,1.48,.286,lo=350,rev=True)
        at=.332
        w(at,bd,1.11,.915*r,1.45,hi=640,tail=.84)
        w(at+.003,'chop',.52,.49*r,.31)
        w(at+.012,'glass_breaking',.29,.59*r,1.1,lo=1000,tail=.52)
        b(at,.94,161,38*r,.89,.045)
        wind(at,.54,.99,530,8800,.001,.064)
        wind(at+.003,1.25,1.14,66,1260,.006,.247,rough=.6)
        for j in range(3):
            pos=[-.58,.62,-.16][j]
            wind(at+.036+j*.114,1.76,.73/(1+j*.27),33,246,.017,.39,pos,.78)
        w(.478,'fire',.31,.79,1.81,-.14,lo=180,start=10.32,tail=1.02)
        w(.613,'fire-1_0',.22,.77,1.66,.28,start=.38,tail=1.03)
        for j in range(21):
            dt=u(0,1)**1.4;w(.49+dt*1.44,'chop',u(.04,.2)*(1-dt*.73),u(.62,2.1),.11,u(-.79,.79),220)
    if i==9:
        wet=.27;room=1.18
        w(.003,'glass_breaking',.51,.91*r,.56,p,650,rev=True)
        w(.06,'gongscrape_pp',.32,2.12,.54,-.22,920,rev=True)
        wind(.001,1.1,.66,840,9800,.23,.33);wind(.02,.91,.45,164,755,.19,.27)
        for j in range(13):
            at=u(.012,.49);ring(at,.12,1330*r*(1+at*2)*u(.96,1.13),.25,u(-.71,.71),.085)
        w(.558,'metalClick',.53,1.38,.26);w(.56,'glass_breaking',.48,1.2*r,.56,start=.02,tail=.35)
        b(.556,.58,145,83,.25);m.shards(.542,14,.5,.15,2740)
    if i==10:
        wet=.23;room=.89
        w(.009,'glass_breaking',.95,.87*r,1.01,lo=340,tail=.42)
        w(.001,'chop',.73,1.3*r,.2);b(.002,.59,237,85,.26)
        wind(.001,.32,.58,680,7900,.001,.064)
        for a in [.107,.253,.42]:w(a,'glass_breaking',.22,u(1.21,1.66),.32,u(-.72,.72),1560,start=u(.2,.59),tail=.14)
        m.shards(.008,31,.84,.21,2540)
    if i==11:
        room=1.58;wet=.34
        for j,t0 in enumerate([0,.024,.067,.082,.154,.233,.271,.35]):
            g=[.55,.37,1,.84,.61,.45,.38,.23][j];pan=u(-.53,.53)
            wind(t0,.11,1.02*g,1000,12500,.00025,.013,pan)
            t=axis(.084);x=np.sign(osc(190*r+4300*np.exp(-t*98)+slow(t,.001)*226))
            h(t0,filt(x,530,8500)*np.exp(-t*46),g*.52,pan,a=.0002)
        w(.062,'chop',.62,.61,.31);w(.069,bd,.71,1.3*r,.75)
        b(.067,.82,155,49,.41)
        wind(.065,.65,1.02,121,3100,.001,.082)
        for k in range(4):wind(.089+k*.115,1.19,.64/(1+.36*k),44,335,.009,.295,u(-.58,.58),.79)
    if i==12:
        w(.001,'handleCoins2',.72,1.04*r,.34)
        w(.065,'handleCoins',.32,1.27*r,.39,.16,1200,tail=.19)
        w(.011,'Triangle3-HitM_v1_rr1_Sum',.28,1.3*r,.27,-.15,1800,tail=.18)
        for j,at in enumerate([.009,.082,.124]):
            f=[1960,2624,3920][j]*r
            ring(at,[.33,.42,.116][j],f,.42,p)
            ring(at,.084,f*2.34,.14,-p)
        wet=.113
    if i==13:
        w(0,'metalLatch',.79,.91*r,.28);w(.092,'metalClick',.61,.72*r,.28)
        w(.202,'doorOpen_1',.46,1.23*r,.61,-.13,hi=6800,tail=.18)
        w(.241,'creak2',.46,1.29*r,.68,.13,hi=4700,tail=.105)
        w(.84,'bookClose',.76,.82*r,.32);b(.843,.4,117,64,.19)
        w(.883,'handleCoins',.47,1.13*r,.67,p,tail=.21)
        w(.865,'BellTree_Stroke2_v1_Sum',.19,1.8,.7,-.15,tail=.38)
        wind(.81,.66,.29,1100,9100,.04,.151)
    if i==14:
        room=1.44;wet=.35
        wind(.003,1.32,.45,380,6100,.089,.307)
        w(.006,'glock_medium_G5',.23,.75,.31,rev=True)
        w(.226+.011*v,'glock_medium_C6',.46,1,1.3,-.13,tail=.77)
        w(.163,'BellTree_Stroke2_v1_Sum',.28,1.22*r,1.24,.22,tail=.54)
        t=axis(1.56)
        for j,f in enumerate([261.63,392,523.25,1046.5,1568]):
            x=osc(f*(1-.058*np.exp(-t*13)+.003*np.sin(26*t)))
            h(.009+j*.043,x*np.exp(-3.7*t),[.28,.13,.29,.16,.057][j],(-1)**j*.28,a=.175,d=.34)
        m.shards(.296,11,.59,.053,2020)
    if i==15:
        room=1.64;wet=.31
        w(.004,'dropLeather',.78,.71*r,.48)
        w(.046,'metalLatch',.34,.6*r,.42,-.22)
        w(.016,bd,.66,1.16*r,.79,tail=.46)
        w(.102,'gongscrape_pp',.39,.5*r,1.52,.09,hi=2100,tail=.94)
        wind(.033,1.43,.54,186,1770,.046,.355,rough=.48)
        t=axis(1.56);pitch=(67+199*np.exp(-t*2.9))*r*(1+.019*slow(t,.04))
        x=sum(osc(pitch*j)/j**1.1 for j in range(1,8))
        h(.061,x*np.exp(-2.67*t),.39,a=.104,d=.47);b(.002,.72,134,47,.58)
        w(.262,'beltHandle2',.17,.63,.52,.18)
    x=fade(filt(hall(m.x,room,wet),35,15400),.0006,.085)
    x*=amp(levels[i-1])/power(x,.085)
    return .865*np.tanh(x/.865)

def save(name,x,dest,title):
    file=dest/(name+'.mp3')
    cmd=[get_ffmpeg_exe(),'-loglevel','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','pipe:0',
         '-metadata','title='+title,'-metadata','album=Grimfight • Efeitos sonoros','-c:a','libmp3lame','-b:a','224k',str(file)]
    subprocess.run(cmd,input=x.astype('<f4').tobytes(),check=True)
    y,r=sf.read(file)
    assert r==R and len(x)==len(y) and np.isfinite(y).all() and power(y)>.015
    true=db(peak(sig.resample_poly(y,4,1,axis=0)))
    if true>-.95:
        return save(name,x*amp(-1.35-true),dest,title)
    stats[name]={'duration':round(len(x)/R,3),'dBTP':round(float(true),2),'bytes':file.stat().st_size}
    return file
def name(i,v):return '%02d-%s-%s'%(i,slugs[i-1],'abc'[v])
def wav(key,x):
    f=M/(key+'.wav');sf.write(f,x,R,subtype='PCM_24')
    y,r=sf.read(f);assert y.shape==x.shape and r==R and peak(y-x)<2**-22
    assert peak(y)<.92 and peak(y[[0,-1]])<.0001
    return f
stats={}
if __name__ == "__main__":
    for i in range(1,16):
        for v in range(3):
            x=render(i,v);key=name(i,v)
            wav(key,x); save(key,x,M,titles[i-1]+' · '+'ABC'[v])
