"""Astra · S15 · câmara solar e abismo."""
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
anvil, gong = "Anvil_Hit1_v3_Sum", "gongscrape_pp"
# fundamental, material de preparação, contato, número de impulsos
gestures = {
    "solar-blade":(825,"drawKnife2","knifeSlice",1),
    "sky-aegis":(352,"metalPot3",anvil,2),
    "light-judgment":(664,anvil,"metalClick",3),
    "wings":(495,"beltHandle2","dropLeather",2),
    "void-jaws":(122,"creak2","chop",2),
    "gravity":(86,gong,"bookClose",1),
    "void-waves":(155,"dropLeather",gong,3),
    "devouring-rift":(104,"creak2","knifeSlice",5),
    "celestial_sentinel":(725,"metalLatch","knifeSlice",2),
    "solar_construct":(415,"metalClick",anvil,3),
    "seraph":(565,"beltHandle2","knifeSlice",2),
    "abyssal_crawler":(183,"beltHandle2","chop",4),
    "void_watcher":(235,gong,"metalPot3",1),
    "devourer":(80,"creak2","bookClose",3),
}

@cache
def sample(name):
    e = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    raw = next(b.read(e["file"]) for b in banks if e["file"] in b.namelist())
    if sha(raw)!=e["sha256"]: raise ValueError(name)
    author={"OGG":"Kenney","VSCO-2-CE-master":"Versilian Studios"}[e["file"].split("/")[0]]
    report["samples"][name]=dict(e,author=author,license="CC0-1.0")
    x,rate = sf.read(io.BytesIO(raw),always_2d=True)
    x=x.mean(axis=1)
    x=x[np.argmax(abs(x)>.04*abs(x).max()):]
    return x/abs(x).max(),rate

def render(key,duration,seed):
    u=np.random.default_rng(seed)
    rand=u.uniform
    t=np.arange(round(R*duration))/R
    mix=np.zeros_like(t)
    pitch=rand(.91,1.08)
    def tap(name,level,speed,at=0,decay=.16):
        x,hz=sample(name)
        s=t-at
        mix[:]+=level*np.interp(s*hz*speed*pitch,np.arange(len(x)),x,left=0,right=0)*np.exp(-np.maximum(s,0)/decay)
    def ring(f,end,level,decay,at=0):
        s=np.maximum(t-at,0)
        mix[:]+=level*np.sin(2*np.pi*pitch*(end*s+(f-end)*.048*(1-np.exp(-s/.048))))*np.exp(-s/decay)
    def air(lo,hi,level,at,width):
        x=sig.sosfilt(sig.butter(3,[lo,hi],fs=R,btype="band",output="sos"),u.normal(size=len(t)))
        mix[:]+=level*x/x.std()*np.exp(-((t-at)/width)**2)
    family,phase=key.rsplit("-",1) if "-" in key else (key[:-4],"rage")
    if family in ("temple","abyss"):
        sun=family=="temple"
        f=386 if sun else 92
        if phase in ("air","near","fight"):
            air(113 if sun else 45,530 if sun else 186,.12,duration/2,duration)
            for _ in range(9):
                at=rand(0,duration)
                freq=f*rand(.7,2.7)
                air(freq,freq*1.18,.043,at,rand(.3,1.9))
                if phase=="near":
                    tap("metalPot3" if sun else "creak2",.18,rand(.19,.51),at,.65)
                    ring(freq*1.6,freq,.065,.47,at)
            if phase=="fight":
                mix[:]*=.85+.28*np.sin(2*np.pi*t*1.64)
                for at in np.arange(.1,duration,.61):
                    tap(gong,.4,.63 if sun else .28,at,.35)
                    ring(f*.84,f*.52,.15,.126,at)
        elif phase=="walk":
            tap("dropLeather",1,.87 if sun else .64)
            tap("bookClose",.68,.8,rand(.027,.062),.05)
            ring(f*.8,f*.52,.18,.071)
        elif phase=="approach":
            tap("metalLatch" if sun else "creak2",.73,.58)
            air(90,1630,.14,.37,.23)
            ring(f*.6,f*1.25 if sun else 54,.2,.38)
        else:
            for i in range(3 if phase=="echo" else 10):
                at=i*rand(.04,.092)
                tap("metalClick" if sun else "chop",.49,rand(.31,1.7),at,.05)
                ring(f*2,f*rand(1,3),.12,.31 if phase=="echo" else .067,at)
    else:
        if family in ("step","attack","react","fall"): family,phase=phase,family
        f,draw,hit,count=gestures[family]
        sun=f>300
        speed=(1 if sun else .53)*rand(.88,1.15)
        hi=5900 if sun else 1750
        if phase=="build":
            tap(draw,.46,speed*.6)
            air(90,hi,.13,duration*.94,duration*.32)
            for ratio in ([1,1.5,2.01] if sun else [1,1.07,2.41]):
                mix[:]+=.097*(t/duration)**1.5*sig.chirp(t,f*ratio*pitch,duration,f*ratio*(1.62 if sun else .48))
            if family=="gravity": mix[:]*=1+.35*np.sin(22*t*t)
            if family=="sky-aegis": ring(797,803,.17,.85,.11)
        elif phase in ("step","react","warning"):
            tap(draw if phase!="react" else hit,.91,speed,.001,.083)
            ring(f*1.61,f,.21,.087)
            if phase=="step":
                tap("dropLeather",.78,speed,.03,.073)
                if family in ("seraph","void_watcher"): air(170,hi,.15,.13,.107)
            if phase=="warning":
                ring(f*.83,f*1.48,.31,.114,.032)
                ring(1200,1730 if sun else 491,.14,.086,.059)
        elif phase in ("attack","burst"):
            tap(hit,1.08,speed)
            air(70,hi,.19,.05,.068)
            ring(f,124 if sun else 53,.45,.118)
            for i in range(count):
                at=.018+i*rand(.028,.052)
                tap(draw,.51,speed*rand(.7,1.6),at,.072)
                ring(f*1.75,f*(1.5 if sun else .73),.16,.131,at)
            if family in ("wings","void-waves"): air(140,hi,.18,.19,.105)
            if family in ("solar_construct","light-judgment"): ring(2040,1490,.18,.15,.04)
            if family in ("abyssal_crawler","void-jaws"): tap("bookClose",.83,.69,.078)
        else:
            tap(gong if phase=="rage" else hit,.81,speed*.61,0,.43)
            air(60,hi,.087,.127,.27)
            ring(f,f*(1.82 if phase=="rage" else .58),.27,.31)
            for i in range(count+2):
                tap(draw,.37,speed*rand(.38,1.7),rand(.026,.56),.1)
            if phase=="fall": ring(170,48,.38,.21,.22)
    channels=[]
    for _ in range(2):
        room=u.normal(size=len(t))*np.exp(-t/(.21 if sun else .106))/137
        room[:int(.019*R)]=0
        for d in [.032,.075,.129]: room[int((d+rand(0,.012))*R)]+=.17
        channels.append(mix+sig.fftconvolve(mix,room)[:len(t)])
    x=np.column_stack(channels)
    if phase in ("air","near","fight"):
        n=R//5
        a=np.linspace(0,np.pi/2,n)[:,None]
        x[:n]=x[:n]*np.sin(a)+x[-n:]*np.cos(a)
        x=np.pad(np.roll(x[:-n],len(t)//2,axis=0),((n//2,n//2),(0,0)),mode="wrap")
        x*=np.minimum(1,np.minimum(t,duration-t)/.04)[:,None]**2
    else:
        x*=(np.clip((t-.004)/.002,0,1)*np.minimum(1,(duration-t)/.052)**2)[:,None]
    return .53*x/abs(x).max()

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
        if key.endswith(("-air","-near","-fight")):
            m.update(loopStart=.1,loopEnd=duration-.1,seam=round(float(abs(x[R//10]-x[-R//10-1]).max()),6))
        report["mp3"][stem]=m
        hashes[stem]={p.suffix[1:]:sha(p.read_bytes()) for p in [wav,mp3]}
for name,data in [("sources",hashes),("conferencia",report)]:
    path=out/(name+".json")
    if action=="generate": path.write_text(json.dumps(data,indent=2)+"\n")
    else:
        expected=json.loads(path.read_text())
        if name=="conferencia":
            for sample_name in expected["samples"]: sample(sample_name)
        if data!=expected: raise ValueError(path)
