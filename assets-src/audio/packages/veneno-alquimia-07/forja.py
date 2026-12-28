"""S07 · Astra · líquidos, quitina e gases. Primitivas e exportação do rig S03."""
import hashlib, io, json, os, subprocess, sys, zipfile
from pathlib import Path
from functools import cache
import numpy as np
import scipy.signal as sig
import soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe

out, spec, action = Path(sys.argv[1]), json.loads(sys.argv[2]), sys.argv[3]
root = Path(os.environ["SFX_SOURCE"])/"amostras"
refs = json.loads((Path(__file__).parent.parent/"piloto-01/conferencia.json").read_text())
banks = [zipfile.ZipFile(p) for p in (root/"RPGsounds_Kenney.zip", root/"battle_sound_effects_0.zip", os.environ["SFX_VSCO"])]
report = {"samples":{}, "mp3":{}}
hashes = {}
R = 44100
sha = lambda b: hashlib.sha256(b).hexdigest()
loops = {"trailGas","acidGas","novaFlow","snakeFlow","swarm"}

@cache
def sample(name):
    e = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    raw = next((b.read(e["file"]) for b in banks if e["file"] in b.namelist()),None) or (root/e["file"]).read_bytes()
    if sha(raw)!=e["sha256"]: raise ValueError(name)
    author="Kenney" if e["file"].startswith("OGG/") else "Till Behrend" if name=="glass_breaking" else "Versilian Studios"
    report["samples"][name]=dict(e,author=author,license="CC0-1.0")
    x,rate = sf.read(io.BytesIO(raw),always_2d=True)
    x=x.mean(axis=1)
    x=x[np.argmax(abs(x)>.04*abs(x).max()):]
    return x/abs(x).max(),rate

def render(key,duration,seed):
    rng=np.random.default_rng(seed)
    u=rng.uniform
    pitch=u(.92,1.09)
    t=np.arange(round(duration*R))/R
    mix=np.zeros_like(t)
    def tap(name,gain,speed,decay,at=0):
        x,rate=sample(name)
        s=t-at
        mix[:]+=gain*np.interp(s*rate*speed*pitch,np.arange(len(x)),x,left=0,right=0)*np.exp(-np.maximum(s,0)/decay)
    def ring(f,end,gain,decay,at=0):
        s=np.maximum(t-at,0)
        mix[:]+=gain*np.exp(-s/decay)*np.sin(2*np.pi*pitch*(end*s+(f-end)*.042*(1-np.exp(-s/.042))))
    def air(lo,hi,gain,at,width):
        x=sig.sosfilt(sig.butter(3,[lo,hi],fs=R,btype="band",output="sos"),rng.normal(size=len(t)))
        mix[:]+=gain*x/x.std()*np.exp(-((t-at)/width)**2)
    def grit(name,n,length,gain):
        for _ in range(n):
            tap(name,gain*u(.3,1),u(.55,2.1),u(.012,.056),u(.013,length))
    def drops(n,span,base,gain):
        for _ in range(n):
            f=base*u(.58,1.7)
            ring(f,f*u(1.7,4),gain*u(.28,1),u(.008,.039),u(0,span))
    drum="LogDrumLo_MedM_v3_rr1_Sum"
    if key=="venom":
        tap("chop",.41,1.32,.03)
        drops(8,.1,610,.35)
        air(1600,6500,.14,.034,.049)
    elif key=="catalysis":
        tap("knifeSlice",.57,.68,.13)
        ring(1480,74,.51,.12)
        drops(22,.3,930,.21)
        air(280,2400,.22,.1,.09)
    elif key=="escapeGas":
        tap("beltHandle1",.58,.85,.06)
        air(170,970,.21,.07,.072)
        air(550,4300,.095,.12,.13)
    elif key=="overdrive":
        tap(drum,.92,.6,.31)
        ring(73,192,.41,.26)
        air(130,520,.19,.19,.17)
        air(700,3900,.14,.31,.14)
    elif key=="trailGas":
        air(86,370,.12,1.4,2.9)
        for i in range(6): air(310,1450,.08,i*.49,u(.13,.42))
        grit("beltHandle1",8,duration,.15)
    elif key=="acidGas":
        air(1720,6100,.063,1.3,3)
        drops(105,duration,770,.24)
        grit("metalClick",22,duration,.17)
    elif key=="bubbleShot":
        tap(drum,.35,1.42,.06)
        ring(174,595,.73,.12)
        ring(430,212,.29,.095,.068)
        air(160,740,.096,.19,.12)
    elif key=="bubblePop":
        tap("chop",.61,1.8,.036)
        ring(821,73,.78,.036)
        drops(12,.17,740,.19)
    elif key=="novaCast":
        tap(drum,.68,.58,.21)
        ring(86,315,.59,.19)
        drops(33,.38,420,.2)
        air(320,2300,.14,.14,.14)
    elif key=="novaFlow":
        air(120,670,.081,1.2,2.5)
        drops(45,duration,253,.29)
        grit(drum,8,duration,.27)
    elif key=="snakeCast":
        tap("drawKnife2",.81,.59,.18)
        for i in range(3): air(1860,7800,.19,.05+i*.09,.057)
        ring(310,81,.37,.1)
    elif key=="snakeFlow":
        for i in range(9):
            air(2200,6400,.08,i*.26,.13)
            tap("beltHandle1",.43,u(.7,1.22),.14,i*.26)
    elif key=="snakeBite":
        tap("chop",.89,1.3,.08)
        tap("metalClick",.54,1.81,.03,.031)
        air(1300,8200,.15,.015,.029)
        drops(7,.106,330,.32)
    elif key.startswith(("flask","alchemy")):
        large=key.startswith("alchemy")
        k=.64 if large else 1
        if key.endswith("Shot"):
            tap("metalPot3",.55,1.26*k,.12)
            ring(1820*k,1470*k,.32,.11)
            air(180,1300,.16,.141,.104)
            drops(11,.2,343*k,.24)
            if large: tap(drum,.71,.78,.13)
        elif key.endswith("Prime"):
            tap("metalClick",.46,k,.051)
            drops(19,duration,530*k,.22)
            mix*=.35+t/duration
            air(910,4200,.14,.78*duration,.14)
        else:
            tap("glass_breaking",1,1.3*k,.38)
            ring(320*k,59,.49,.1)
            drops(25,.32,580*k,.17)
            air(380,2200,.15,.097,.096)
            if large: tap("BDrumNewhit_v6_rr1_Sum",1,.82,.37)
    elif key=="eggPlant":
        tap("chop",.8,.81,.043)
        ring(421,142,.52,.042)
        tap("metalClick",.22,1.61,.021,.071)
    elif key=="hatch":
        tap("chop",.92,.56,.13)
        grit("metalClick",14,.21,.56)
        ring(244,65,.44,.115)
        air(340,2150,.12,.16,.11)
    elif key=="swarm":
        grit("chop",104,duration,.59)
        grit("metalClick",91,duration,.24)
        for i in range(18): air(410,2500,.058,i*.14,.07)
    else: raise ValueError(key)
    channels=[]
    for _ in range(2):
        room=rng.normal(size=len(t))*np.exp(-t/.156)/135
        room[:int(.021*R)]=0
        for d in [.036,.077,.123]: room[int((d+u(0,.008))*R)]+=.18
        channels.append(mix+sig.fftconvolve(mix,room)[:len(t)])
    x=np.column_stack(channels)
    if key in loops:
        # Equal-power overlap, rotated into the middle. Guards survive MP3 priming.
        n=R//5
        a=np.linspace(0,np.pi/2,n)[:,None]
        x[:n]=x[:n]*np.sin(a)+x[-n:]*np.cos(a)
        x=np.pad(np.roll(x[:-n],len(t)//2,axis=0),((n//2,n//2),(0,0)),mode="wrap")
        x*=np.minimum(1,np.minimum(t,duration-t)/.04)[:,None]**2
    else:
        x*=(np.clip((t-.004)/.002,0,1)*np.minimum(1,(duration-t)/.052)**2)[:,None]
    return .56*x/abs(x).max()

for key,duration in spec.items():
    for v in "abc":
        stem=key+"-"+v
        seed=int(sha(stem.encode())[:12],16)
        wav,mp3=[out/(stem+"."+ext) for ext in ("wav","mp3")]
        if action=="generate":
            sf.write(wav,render(key,duration,seed),R,subtype="PCM_24")
            subprocess.run([get_ffmpeg_exe(),"-loglevel","error","-i",str(wav),"-b:a","160k",str(mp3)],check=True)
        x,_=sf.read(mp3)
        active=np.flatnonzero(abs(x).max(axis=1)>.001)
        peak=20*np.log10(abs(sig.resample_poly(x,4,1,axis=0)).max())
        m=dict(seed=seed,duration=duration,bytes=mp3.stat().st_size,dBTP=round(float(peak),2),
               onset=round(float(active[0])/R,5),tail=round(float(len(x)-active[-1])/R,5))
        if m["onset"]>.03 or m["tail"]>.3: raise ValueError((stem,m))
        if key in loops:
            m.update(loopStart=.1,loopEnd=duration-.1,seam=round(float(abs(x[R//10]-x[-R//10-1]).max()),6))
        report["mp3"][stem]=m
        hashes[stem]={p.suffix[1:]:sha(p.read_bytes()) for p in [wav,mp3]}
for name,data in [("sources",hashes),("conferencia",report)]:
    path=out/(name+".json")
    if action=="generate": path.write_text(json.dumps(data,indent=2)+"\n")
    else:
        expected=json.loads(path.read_text())
        if name=="conferencia":
            for s in expected["samples"]: sample(s)
        if data!=expected: raise ValueError(path)
