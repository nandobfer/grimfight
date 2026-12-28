"""S03 · Astra · pedra, ferro e ar subterrâneo."""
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
loops = {"embers","tension","cavern"}

@cache
def sample(name):
    e = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    raw = next(b.read(e["file"]) for b in banks if e["file"] in b.namelist())
    if sha(raw)!=e["sha256"]: raise ValueError(name)
    report["samples"][name]=e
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
    anvil="Anvil_Hit1_v3_Sum"
    if key in loops:
        lo,hi={"cavern":(51,213),"tension":(42,112),"embers":(112,1030)}[key]
        air(lo,hi,.13,duration/2,duration)
        for _ in range(12):
            air(hi,hi*u(1.1,3.3),u(.018,.067),u(0,duration),u(.17,1.3))
        if key=="embers":
            grit("chop",58,duration,.58)
            for _ in range(42): air(1300,7200,u(.08,.3),u(0,duration),u(.001,.007))
        if key=="tension":
            for _ in range(6): tap("gongscrape_pp",.6,u(.24,.55),1.1,u(0,duration))
            air(243,262,.071,2.7,1.5)
    elif key=="drip":
        ring(521,1210,.5,.026)
        ring(940,1920,.21,.048,.012)
        air(500,7100,.075,.011,.012)
        ring(570,1640,.14,.021,u(.18,.36))
    elif key=="chains":
        tap("metalLatch",.85,.63,.28)
        grit("metalClick",9,.53,.6)
        ring(1180,970,.09,.28)
    elif key=="stoneStep":
        tap("dropLeather",.87,.87,.09)
        tap("bookClose",.63,.72,.053,u(.026,.074))
        ring(172,71,.32,.045)
        grit("chop",5,.107,.13)
    elif key=="presence":
        tap("beltHandle2",.6,.62,.18)
        air(192,1860,.11,.21,.14)
        air(90,443,.08,.43,.21)
    elif key=="kingRage":
        tap("gongscrape_pp",1,.52,.69)
        grit("chop",12,.41,.54)
        ring(72,176,.22,.39)
        tap(anvil,.73,.42,.27,.19)
    else:
        family,phase=key.rsplit("-",1)
        ready,hit,f,color={
            "royal-strike":("metalLatch",anvil,517,1480),
            "royal-decree":("gongscrape_pp","metalPot3",319,970),
            "unholy-grave":("creak2","chop",183,2900),
            "royal-execution":("drawKnife2","knifeSlice",1023,6100)
        }[family]
        if phase=="warning":
            tap(ready,1,.84,.13)
            ring(f*.67,f,.32,.094)
            ring(f*2.1,f*1.53,.13,.081,.044)
        elif phase=="build":
            air(90,color,.14,.72,.27)
            tap(ready,.51,.49,.54)
            mix[:]+=.17*(t/duration)**2*sig.chirp(t,f*.4,duration,f*1.25*pitch)
            if family=="unholy-grave": grit("chop",21,.72,.42)
        elif phase=="burst":
            tap(hit,1.12,.75,.17)
            ring(f*.64,53,.52,.105)
            air(60,color,.16,.035,.063)
            if family=="royal-strike": tap("bookClose",.82,.54,.1)
            if family=="royal-decree": air(170,544,.21,.14,.125)
            if family=="unholy-grave": grit("chop",18,.27,.71)
            if family=="royal-execution": tap(anvil,.91,1.14,.17,.083)
        else:
            air(85,color*.62,.07,.047,.25)
            ring(f,f*.97,.17,.21)
            grit(hit,12 if family=="unholy-grave" else 4,.39,.23)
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
        if key in loops:
            m.update(loopStart=.1,loopEnd=duration-.1,seam=round(float(abs(x[R//10]-x[-R//10-1]).max()),6))
        report["mp3"][stem]=m
        hashes[stem]={p.suffix[1:]:sha(p.read_bytes()) for p in [wav,mp3]}
for name,data in [("sources",hashes),("conferencia",report)]:
    path=out/(name+".json")
    if action=="generate": path.write_text(json.dumps(data,indent=2)+"\n")
    else:
        expected=json.loads(path.read_text())
        if name=="conferencia": data["samples"]=expected["samples"]
        if data!=expected: raise ValueError(path)
