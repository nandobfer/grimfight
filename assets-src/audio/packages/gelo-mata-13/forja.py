"""S13 · Astra · vento, gelo, seda, madeira e fauna. Exportação PCM da S03."""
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
loops = {k for k in spec if k.endswith(("-bed","-near","-fight","-hold"))}

@cache
def sample(name):
    e = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    i = next(i for i,b in enumerate(banks) if e["file"] in b.namelist())
    raw = banks[i].read(e["file"])
    e=dict(e,author=["Kenney","artisticdude","Versilian Studios"][i],license="CC0-1.0")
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
    bell="Anvil_Hit1_v3_Sum"
    def shards(f,count,span,level):
        for at in np.linspace(.008,span,count):
            hz=f*u(.87,1.22)
            ring(hz*.82,hz,level*u(.4,1),u(.05,.17),at)
            tap("metalClick",level*1.8,u(1.1,2.4),.025,at)
    def growl(f,span):
        throat=f*(1+.23*np.sin(t*13))*(1+.08*np.sin(t*197))
        mix[:]+=.31*sig.sawtooth(2*np.pi*pitch*np.cumsum(throat)/R,.72)*np.exp(-t/span)
        air(153,930,.13,.06,span)
    if key in loops:
        lo,hi,grain,count={
            "ice-bed":(75,375,bell,4),"ice-near":(380,1550,"metalClick",11),
            "ice-fight":(43,120,"gongscrape_pp",8),"wood-bed":(145,990,"beltHandle2",19),
            "wood-near":(470,2550,"chop",36),"wood-fight":(48,165,"creak2",10),
            "root-hold":(110,440,"creak2",6),"web-hold":(650,2300,"beltHandle2",9)
        }[key]
        air(lo,hi,.11,duration/2,duration)
        for _ in range(11):
            air(hi,hi*u(1.1,2.7),u(.018,.067),u(0,duration),u(.09,.86))
        for _ in range(count):
            tap(grain,.24,u(.35,1.3),.14,u(0,duration))
        if key.startswith("ice"):
            air(516,532,.046,duration*.6,duration*.24)
        if key=="web-hold": shards(1830,5,.72,.056)
    elif key.startswith(("wood-","ice-")) and key not in ("ice-galleries",) and not key.startswith("ice-galleries-"):
        ice=key.startswith("ice")
        role=key.split("-")[1]
        if role=="far":
            if ice:
                tap(bell,.52,1.4,.44)
                shards(2380,4,.74,.1)
            else:
                for at in (0,.16,.55,.71,.94):
                    ring(u(980,1550),u(1900,2450),.23,.069,at)
                    air(1300,2900,.045,at,.07)
        elif role=="step":
            tap("dropLeather",.86,.92,.07)
            grit("metalClick" if ice else "chop",8,.12,.28)
            air(870,5100 if ice else 2780,.09,.065,.064)
        elif role=="detail":
            tap("metalLatch" if ice else "chop",1,1.26,.13)
            if ice: shards(2100,6,.35,.22)
            else: tap("creak2",.7,1.65,.24,.048)
        elif role=="presence":
            air(100,650,.13,.18,.17)
            tap("gongscrape_pp" if ice else "beltHandle2",1,.66,.26)
        else:
            growl(72 if ice else 47,.54)
            tap(bell if ice else "creak2",1,.37,.63)
            if ice: shards(1100,9,.65,.21)
            else: grit("chop",20,.65,.62)
    elif "_" in key:
        phase,animal=key.split("-")
        mat,f,n={
            "ice_elemental":("metalClick",1420,6),"glacial_guardian":(bell,620,3),
            "forest_spider":("metalLatch",810,5),"forest_wolf":("dropLeather",144,2),
            "ancient_ent":("creak2",99,3)
        }[animal]
        speed,decay,end={
            "step":(.85,.055,.65),"bite":(1.35,.11,.43),"hurt":(1.64,.08,1.33),
            "fall":(.46,.39,.24),"warn":(.7,.19,1.52),"land":(.83,.18,.32)
        }[phase]
        tap(mat,.9,speed,decay)
        ring(f,f*end,.18,decay)
        if animal=="forest_wolf" and phase!="step": growl(96*speed,decay)
        if animal=="forest_spider": grit("beltHandle2",n,duration*.54,.45)
        if animal in ("ice_elemental","glacial_guardian"): shards(f*1.45,n,duration*.48,.13)
        if animal=="ancient_ent": grit("chop",8,duration*.6,.46)
        if phase in ("fall","land","step"):
            tap("bookClose",.73,speed,.09,.032)
            ring(184,53,.31,decay)
        if phase in ("bite","warn"): air(260,3200,.13,duration*.57,.08)
    else:
        family,phase=key.rsplit("-",1)
        mat,f,n,spacing={
            "glacial-hammer":(bell,742,2,.071),"ice-galleries":("metalClick",1450,5,.044),
            "crystal-prison":("metalLatch",2030,4,.032),"winter-sentence":("gongscrape_pp",985,7,.037),
            "crush":("bookClose",106,2,.087),"creeping-roots":("chop",173,6,.039),
            "entangle":("beltHandle2",288,4,.055),"forest-wrath":("creak2",79,7,.034)
        }[family]
        ice=f>500
        if phase=="warning":
            tap(mat,1,.94,.13)
            for i in range(n): ring(f*.61,f*(1+i*.12),.24,.073,i*spacing)
            if not ice: tap("creak2",.85,.77,.17)
        elif phase=="build":
            tap(mat,.58,.53,.29)
            air(84,3680 if ice else 780,.17,.72,.26)
            mix[:]+=.16*(t/duration)**2*sig.chirp(t,f*.38,duration,f*1.2*pitch)
            for i in range(n): tap(mat,.62,.6+i*.13,.08,.77-i*spacing)
        elif phase=="burst":
            tap(mat,1,.65,.24)
            ring(211,43,.56,.12)
            air(60,4100 if ice else 1220,.17,.032,.053)
            if ice: shards(f,n,n*spacing,.24)
            else:
                for i in range(n): tap("chop",.91,u(.47,1),.09,i*spacing)
        else:
            air(115,1830 if ice else 540,.08,.12,.24)
            tap(mat,.45,.72,.22)
            if ice: shards(f*1.27,n,.45,.13)
            else: grit("chop",n*3,.48,.63)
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
        if name=="conferencia":
            for key in expected["samples"]: sample(key)
        if data!=expected: raise ValueError(path)
