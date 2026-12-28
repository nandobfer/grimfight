"""Astra · S08 · motor de camadas, sala e emendas da S03."""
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
banks = [(zipfile.ZipFile(root/"RPGsounds_Kenney.zip"),"Kenney"),
         (zipfile.ZipFile(os.environ["SFX_VSCO"]),"Versilian Studios")]
report = {"samples":{}, "mp3":{}}
hashes = {}
R = 44100
sha = lambda b: hashlib.sha256(b).hexdigest()
loops = set("rageHeart frostRush frostReturn cleaveWave tempestWind silverFlight kiDash kiGather kiFlight kiMist".split())

@cache
def sample(name):
    e = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    raw,author = next((b.read(e["file"]),author) for b,author in banks if e["file"] in b.namelist())
    if sha(raw)!=e["sha256"]: raise ValueError(name)
    report["samples"][name]={**e,"author":author,"license":"CC0-1.0"}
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
        lo,hi,f,rate={
            "rageHeart":(46,170,67,2.5), "frostRush":(950,6200,1900,6),
            "frostReturn":(510,3280,940,3), "cleaveWave":(88,640,107,7),
            "tempestWind":(190,1780,381,4), "silverFlight":(1800,7200,2820,11),
            "kiGather":(380,950,660,5), "kiFlight":(240,1460,493,8),
            "kiDash":(320,2700,296,5), "kiMist":(225,1200,330,.9)
        }[key]
        air(lo,hi,.17,duration/2,duration)
        mix[:]+=.095*np.sin(2*np.pi*f*t*pitch+1.7*np.sin(t*rate*6.28))
        mix[:]*=.65+.35*np.cos(t*rate*6.28)
        if key=="rageHeart":
            for at in [.12,.28,.92,1.08]:
                ring(123,52,.85,.07,at)
                tap("bookClose",.4,.56,.09,at)
        if key=="tempestWind":
            for at in np.arange(.05,1.8,.24): air(760,3350,.13,at,.046)
        if key=="kiMist":
            for i in [1,1.5,2]: ring(301*i,330*i,.14,.88,u(0,.6))
        if key=="kiGather": ring(311,782,.42,.62)
        if key.startswith("frost"): grit("metalClick",6,.3,.16)
    elif key=="shadowOut":
        tap("beltHandle2",.6,.7,.07)
        air(96,980,.23,.07,.066)
        ring(240,42,.44,.085)
    elif key=="shadowIn":
        air(500,4200,.17,.038,.036)
        tap("drawKnife2",.93,1.28,.096)
        ring(98,316,.22,.06)
    elif key=="rageStart":
        tap("creak2",1,.54,.24)
        tap(anvil,.72,.37,.17,.067)
        ring(61,108,.44,.21)
    elif key in ("frostChain","frostCut"):
        tap("knifeSlice",1,1.49,.09)
        grit("metalClick",7,.12,.36)
        ring(1870,2130,.17,.09)
        if key=="frostChain": ring(2521,3170,.16,.14,.061)
        else: ring(315,110,.44,.043)
    elif key=="cleaveCast":
        tap("gongscrape_pp",1,.6,.22)
        air(95,870,.21,.095,.081)
        ring(368,64,.55,.16)
    elif key in ("cleaveBreak","silverWall"):
        speed=.51 if key=="cleaveBreak" else 1.72
        tap(anvil,1,speed,.14)
        grit("chop",15,.24,.74)
        ring(396*speed,99*speed,.5,.12)
    elif key=="tempestCast":
        tap("drawKnife2",.78,1.22,.16)
        air(390,2300,.16,.117,.094)
        ring(714,1330,.22,.125)
    elif key in ("silverShot","silverHit"):
        tap("metalLatch" if key=="silverShot" else "chop",1,1.31,.11)
        tap("metalClick",.77,1.7,.08,.019)
        ring(2840,2795,.21,.138)
        ring(488,139 if key=="silverShot" else 73,.41,.073)
    elif key in ("kiSpawn","kiLeaves"):
        grit("beltHandle2",19,.35,.7)
        air(480,5800,.09,.08,.109)
        rising=key=="kiSpawn"
        ring(165 if rising else 660,495 if rising else 220,.3,.18)
    elif key in ("kiLaunch","kiGuard","kiHit"):
        f={"kiLaunch":740,"kiGuard":247,"kiHit":98}[key]
        ring(392,f,.63,.092)
        ring(784,f*2,.17,.133,.019)
        tap("dropLeather",.77,f/380,.1)
        air(450,3600,.12,.035,.034)
    else:
        speed,f,hi={"shadowCut":(1.5,213,4200),"cleaveCut":(.71,104,1810),
                    "tempestCut":(1.11,431,3600)}[key]
        tap("knifeSlice",.94,speed,.102)
        tap("chop",.83,speed,.056,.01)
        air(287,hi,.14,.046,.051)
        ring(f*2,f,.35,.08)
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

recipe={"rukiaCut":"frostCut"}
for key,duration in spec.items():
    for v in "abc":
        stem=key+"-"+v
        # rukiaCut was renamed to avoid Arthas' frostCut; the take keeps its original recipe.
        source=recipe.get(key,key)
        seed=int(sha((source+"-"+v).encode())[:12],16)
        wav,mp3=[out/(stem+"."+ext) for ext in ("wav","mp3")]
        if action=="generate":
            sf.write(wav,render(source,duration,seed),R,subtype="PCM_24")
            subprocess.run([get_ffmpeg_exe(),"-loglevel","error","-i",str(wav),"-b:a","160k",str(mp3)],check=True)
        x,hz=sf.read(mp3)
        active=np.flatnonzero(abs(x).max(axis=1)>.001)
        peak=20*np.log10(abs(sig.resample_poly(x,4,1,axis=0)).max())
        m=dict(seed=seed,duration=duration,hz=hz,channels=x.shape[1],clipped=int(np.sum(abs(x)>=1)),
               edge=float(abs(x[[0,-1]]).max()),bytes=mp3.stat().st_size,dBTP=round(float(peak),2),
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
