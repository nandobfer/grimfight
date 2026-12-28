"""Grim Fight, adapted from the Sete Mundos V3 production engine. Offline stereo instruments from VSCO 2 CE (CC0)."""
import io,os,zipfile,sys,subprocess,json,random,re,math
from pathlib import Path
from functools import lru_cache
from collections import defaultdict
import numpy as np, scipy.signal as sig, soundfile as sf, imageio_ffmpeg
P=Path(os.environ['MUSIC_SOURCE']).resolve()
R=44100
ff=imageio_ffmpeg.get_ffmpeg_exe()
Z=zipfile.ZipFile(os.environ['SFX_VSCO'])
folders={
'vn':'Violin Section/susVib','va':'Viola Section/susvib','vc':'Cello Section/susvib','db':'Solo Contrabass/SusNV',
'solo':'Solo Violin/Arco Vib','vs':'Violin Section/Spic','as':'Viola Section/spic','cs':'Cello Section/spic','bs':'Solo Contrabass/Spic',
'vp':'Violin Section/Pizz','ap':'Viola Section/pizz','cp':'Cello Section/pizzT','bp':'Solo Contrabass/Pizz',
'vt':'Violin Section/Trem','ct':'Cello Section/trem','at':'Viola Section/trem','hp':'Strings/Harp',
'fl':'Flute/susvib','wh':'Flute/susNV','fs':'Flute/stac','ob':'Oboe/Vib','os':'Oboe/Stacc',
'cl':'Clarinet/susLong','ks':'Clarinet/stac','bn':'Bassoon/sus','ns':'Bassoon/stac',
'hn':'F Horn/sus','hs':'F Horn/stac','tb':'Tenor Trombone/sus','ts':'Tenor Trombone/stac',
'tp':'Trumpet/susvib','ps':'Trumpet/stac','tu':'Tuba/sus','gl':'Percussion/Glock','ma':'Percussion/Marimba',
'pno':'Keys/Upright Nr1','org':'Organ/Quiet','mt':'F Horn/mute'}
drums={'bd':'BDrumNewhit','sn':'Snare2-HitSN','skin':'Snare2-HitNS','rim':'Snare2-taps','tamb':'Tamb1-Hit','sh':'Tamb1-Shake','cr':'cymbal-crash1_mf','gong':'gongHit_mf','anvil':'Anvil_Hit1','hand':'Tumba-HitN','wood':'LogDrumLo_MedM','roll':'Snare2-rollNS','tri':'Triangle3-HitFM','scr':'gongscrape_pp','bell':'TB_hit_C4','cy':'susCymb1-hit_mp','star':'BellTree_Stroke2','bow':'susCymb1-bow','snow':'Sleighbells_Hit','troll':'Timpani2_Roll','conga':'Conga-HitN'}
short=set('vs as cs bs vp ap cp bp fs os ks ns hs ts ps gl hp ma pno cel lute'.split())|set(drums)
pos=dict(vn=-.42,va=.23,vc=.4,db=.12,solo=-.13,vs=-.44,cs=.37,bs=.09,vp=-.33,cp=.29,vt=-.5,at=.34,ct=.2,hp=-.36,fl=-.16,wh=-.23,ob=.12,cl=.21,bn=.29,hn=-.28,tb=.39,tp=-.04,gl=.42,ma=-.3,lute=.38)
dbank=defaultdict(list)
bank=defaultdict(lambda:defaultdict(list))
def pc(n):return 'C D EF G A B'.index(n[0])+n.count('#')-n.count('b')
def read(s,sec):
    with sf.SoundFile(io.BytesIO(Z.read(s))) as f:
        r=f.samplerate;x=f.read(int(sec*r),dtype='float32',always_2d=True)
    return x,r
def tune(s,m):
    a,r=read(s,1.8);a=a.mean(1);a=a[:max(1000,len(a))]
    w=abs(np.fft.rfft(a*np.hanning(len(a)),131072))
    f=440*2**((m-69+np.arange(-55,56)/100)/12)*131072/r
    h=np.arange(1,min(12,int(9000/(f[55]*r/131072)))+1)
    peak=np.interp(f[:,None]*h,np.arange(len(w)),w)
    energy=(peak/h**.45).sum(1)
    delta=(int(np.argmax(energy))-55)/100
    return round(delta,2),round(12*math.log2(max(.01,w.argmax()/f[55])),2)
def profile():
    out={}
    for s in Z.namelist():
        if not s.endswith('.wav'):continue
        tail=s.split('/')[-1]
        for k,fold in folders.items():
            if '/'+fold+'/' not in s:continue
            if k=='org':
                if 'Man3Quiet' not in s:continue
                m=int(tail.split('_')[2])-86
            else:
                p=re.search(r'[_ ]([A-G][#b]?)(-?\d)(?:_|\.)',tail)
                if not p:continue
                m=pc(p[1])+12*(int(p[2])+(1 if k in ('hp','solo','pno') else 2))
            off,pk=tune(s,m)
            out[s]=[k,m,off,pk]
    (P/'intonation.json').write_text(json.dumps(out,indent=1))
    for k in folders:
        a=[(m,off,pk) for i,m,off,pk in out.values() if i==k]
        print(k,len(a),min(a)[0],max(a)[0],round(float(np.median([o for m,o,pk in a])),2),[v for v in a if abs(v[1])>.34 or v[2]<-2][:6])
if __name__=='__main__':profile();sys.exit()
for s,(k,m,off,pk) in json.loads((P/'intonation.json').read_text()).items():
    if abs(off)>.35:continue
    if k=='pno' and '_f_' in s:continue
    bank[k][m].append((s,off))
for s in Z.namelist():
    if '/Percussion/' not in s or '/temp/' in s or not s.endswith('.wav'):continue
    for k,a in drums.items():
        if s.split('/')[-1].startswith(a):dbank[k].append(s)
assert all(dbank[k] for k in drums),[k for k in drums if not dbank[k]]
def flt(a,f,kind='lowpass',order=2):
    return sig.sosfilt(sig.butter(order,f,fs=R,btype=kind,output='sos'),a,axis=0).astype('f')
def rms(a):return np.sqrt(np.mean(a*a,dtype='d'))
def timeaxis(n):return np.arange(n,dtype='f')/R
@lru_cache(96)
def load(s):
    a,r=read(s,9)
    if r!=R:a=sig.resample_poly(a,R//math.gcd(R,r),r//math.gcd(R,r),axis=0)
    a=flt(a,29,'highpass')
    if a.shape[1]==1:a=np.repeat(a,2,axis=1)
    w=168;z=np.sqrt(np.mean(a[:len(a)//w*w].reshape(-1,w*2)**2,axis=1))
    start=max(0,int(np.argmax(z>z.max()*.059))-2)*w
    level=np.sqrt(np.convolve(z*z,np.ones(25)/25).max())
    a=a[start:]/max(level,.0001)
    return (a*.79+a[:,::-1]*.21).astype('f')
@lru_cache(145)
def wave(s,shift):
    a=load(s);rate=2**(shift/12)
    if rate>1.09:a=flt(a,19200/rate,order=4)
    p=np.arange(0,len(a)-1,rate);j=p.astype('i');f=(p-j).astype('f')
    return a[j]+(a[j+1]-a[j])*f[:,None]
@lru_cache(56)
def synth(k,m):
    rng=np.random.default_rng(8713+int(m*100))
    t=timeaxis(R*(4 if k in ('lute','cel') else 9));freq=440*2**((m-69)/12)
    phase=2*np.pi*freq*t
    a=np.zeros((len(t),2),'f')
    if k=='cel':
        for h,g,d in [(1,1,1.25),(2.006,.14,.6),(3.01,.05,.77),(5.32,.28,.21),(9.14,.056,.07)]:
            a+=((np.sin(phase*h)*g*np.exp(-t/d))*(1-np.exp(-t*450)))[:,None]
        a+=flt(rng.standard_normal(a.shape,dtype='f'),3100)*np.exp(-t[:,None]*160)*.31
    elif k=='lute':
        for j,det in enumerate([.997,1.002]):
            for h in range(1,min(27,int(15500/freq))):
                a[:,j]+=np.sin(phase*det*h*(1+h*h*.000021)+.4)*math.sin(.68*h)*np.exp(-t*(2.75+.62*h))/h**.64
        a=flt(a,4900)
    else:
        for j in range(6 if k=='voices' else 3):
            f=freq*(1+rng.uniform(-.006,.006))
            ph=2*np.pi*f*t+np.sin(t*rng.uniform(26,35)+j)*f*.00074+np.sin(t*3+j)*.44
            y=t*0
            for h in range(1,min(38,int(5100/f))):
                hz=f*h
                if k=='voices':
                    g=.24/h+sum(s*math.exp(-((hz-c*rng.uniform(.95,1.05))/w)**2) for c,s,w in [(470,.86,99),(910,.42,128),(2480,.106,234)])
                elif k=='reed':g=(.76 if h%2 else .44)*math.exp(-hz/3100)/h**.87
                else:g=math.exp(-hz/700)/h**1.35
                y+=np.sin(ph*h+rng.uniform(0,6.28))*g
            y*=1+.12*np.sin(t*rng.uniform(1,4)+j)
            a[:,j%2]+=y;a[:,1-j%2]+=.4*y
    return a/(max(.0001,rms(a[:R//5] if k in short else a)))
def source(k,m,g):
    if k in drums:
        files=dbank[k];i=min(len(files)-1,int(len(files)*min(.91,.16+g*.78+random.uniform(-.14,.15))))
        return wave(files[i],m)
    if k not in bank:return synth(k,m)
    keys=bank[k];key=min(keys,key=lambda n:abs(m-n))
    op=keys[key]
    if k in ('solo','pno'):op=sorted(op,key=lambda t:('pp_' not in t[0] and '_p.' not in t[0]))
    dyn=min(.96,max(.07,(g-.09)*1.42+random.uniform(-.12,.12)))
    if k in ('hp','pno'):dyn=random.random()
    if k in short and len(op)>=4:dyn=.5*(dyn>.55)+random.random()*.49
    s,dev=op[int(dyn*len(op))]
    return wave(s,round(m-key-dev*.9,3))
def extend(a,n):
    end=int(len(a)*.72);lo=int(end*.33);cross=min((end-lo)//4,R//4)
    out=np.empty((n,2),'f');out[:end]=a[:end]
    f=np.linspace(0,np.pi/2,cross,dtype='f')[:,None]
    while end<n:
        out[end-cross:end]=out[end-cross:end]*np.cos(f)+a[lo:lo+cross]*np.sin(f)
        size=min(n-end,len(a)*72//100-lo-cross)
        out[end:end+size]=a[lo+cross:lo+cross+size];end+=size
    return out
uniform=random.uniform
def play(k,at,m,dur,g,pan=None):
    if g<.001 or dur<.015:return
    a=source(k,m,g)
    if k in short:
        ahead=.009
        n=min(round(dur*R),len(a));v=a[:n].copy()
        l=min(int(R*.117),n//3);v[-l:]*=np.linspace(1,0,l,dtype='f')[:,None]**2
        v[:42]*=np.linspace(0,1,42,dtype='f')[:,None]
    else:
        string=k in ('vc','va','vn','db','ct','at','vt','solo')
        slow=k in ('voices','mist')
        attack=min(dur*.5, (.75 if slow else .22 if string else .125)*uniform(.8,1.18))
        ahead=attack*.61;release=min(dur*.46,.87 if slow else .34 if string else .22)
        n=int(R*(dur+ahead+release))
        v=a[:n].copy() if n<len(a)*.81 else extend(a,n)
        t=timeaxis(n)
        env=np.sin(1.5708*np.minimum(t/attack,1))*np.sin(1.5708*np.minimum((t[-1]-t)/release,1))
        bow=uniform(.21,.42);curve=uniform(.33,.67)
        env*=1-bow+bow*np.sin(np.pi*(t/t[-1])**(curve*1.73))
        if k in ('hn','tp','tb','cl','ob','fl','vn','solo') and dur>.55:
            env[:int(R*attack)]*=np.linspace(.65,1,int(R*attack),dtype='f')
        v*=env[:,None]
    pan=np.clip((pos.get(k,0) if pan is None else pan)+uniform(-.04,.04),-.9,.9)
    v*=np.array([math.sqrt(1-pan),math.sqrt(1+pan)],'f')*g*uniform(.92,1.06)
    start=round((at-ahead+uniform(-.011,.011))*R)%N
    end=min(N,start+n);bus=perc if k in drums else music
    bus[start:end]+=v[:end-start]
    if start+n>N:bus[:start+n-N]+=v[end-start:]
def room(x,decay,bright):
    out=np.zeros_like(x);t=timeaxis(int(decay*R))
    for j in range(2):
        ir=flt(rng.standard_normal(len(t),dtype='f'),[175,bright],'bandpass')*np.exp(-8.4*t/decay)
        ir+=.85*flt(rng.standard_normal(len(t),dtype='f'),[130,1550],'bandpass')*np.exp(-6.3*t/decay)
        ir*=1-np.exp(-t*47)
        for a in [.016,.021,.027,.035,.051,.062,.081]:
            ir[int((a+uniform(-.002,.002))*R)]+=uniform(-14,14)
        y=sig.oaconvolve(.69*x[:,j]+.31*x[:,1-j],ir)
        y[:len(y)-N]+=y[N:];out[:,j]=np.roll(y[:N],int(R*.021))
    return out/rms(out)
def init(seed,dur):
    global N,rng,music,perc
    N=round(dur*R);rng=np.random.default_rng(seed);random.seed(seed)
    if 0<N%1152<48:N-=N%1152
    music=np.zeros((N,2),'f');perc=np.zeros_like(music)
def measure(fn):
    log=subprocess.run([ff,'-hide_banner','-nostats','-i',str(fn),'-af','ebur128=peak=true:framelog=verbose','-f','null','-'],capture_output=True,text=True,check=True).stderr
    v=log.split('Summary:')[-1]
    return tuple(float(re.search(tag+r':\s+(-?\d+\.?\d*)',v)[1]) for tag in ('I','LRA','Peak'))
def finish(title,slug,decay,wet,bright):
    import scipy.ndimage as ndi
    print('Mix',slug,round(N/R,1),round(rms(music),3),round(rms(perc),3),flush=True)
    x=music+perc;rv=room(music+perc*.34,decay,bright)
    x+=rv*(rms(music)*wet);del rv
    x=np.concatenate((x[-R:],x))
    x=flt(x,31,'highpass')
    x+=.085*flt(x,5100,'highpass')-.13*flt(x,[215,440],'bandpass')
    x=x[R:]
    def envelope(a,v):
        m=len(a)//441
        amp=np.sqrt(np.maximum(1e-7,ndi.gaussian_filter1d((a[:m*441].reshape(m,-1)**2).mean(1),v,mode='wrap')))
        return np.interp(np.arange(len(a))/441,np.arange(m)+.5,amp,period=m).astype('f')
    level=envelope(x,65);x*=np.clip((np.median(level)/level)**.39,.49,1.72)[:,None]
    x/=rms(x)*7.8
    x=np.tanh(x*.91)
    wav=P/(slug+'.wav')
    sf.write(wav,x,R,subtype='PCM_24')
    db,_,pk=measure(wav)
    x*=10**((-18.5-db)/20)
    if abs(x).max()>.8:
        x=np.sign(x)*(np.minimum(abs(x),.68)+.16*np.tanh(np.maximum(0,abs(x)-.68)/.16))
    assert np.isfinite(x).all()
    sf.write(wav,x,R,subtype='PCM_24')
