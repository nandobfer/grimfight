"""S14 · Astra · cinza, basalto e ecos funerários. Motor de renderização derivado da S03.."""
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
loops = {"caldera","heatWave","lavaBank","cryptAir","haunting","vigil"}

@cache
def sample(name):
    e = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    raw = next(b.read(e["file"]) for b in banks if e["file"] in b.namelist())
    if sha(raw)!=e["sha256"]: raise ValueError(name)
    author="Kenney" if e["file"].startswith("OGG/") else "Versilian Studios"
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
    anvil="Anvil_Hit1_v3_Sum"
    gong="gongscrape_pp"
    def steam(at, width, level):
        air(90,520,level,at,width)
        air(1400,6500,level*.35,at,width*.64)
    def ghost(f,at,width,gain):
        envelope=np.exp(-((t-at)/width)**2)
        for ratio in (1,1.017,2.41):
            mix[:]+=gain*envelope*sig.chirp(t,f*ratio*pitch,duration,f*.66*ratio,method="quadratic")/ratio
        air(f,2*f,gain*.42,at,width)
    if key in loops:
        low,high,material={"caldera":(43,152,"creak2"),"heatWave":(62,240,"bookClose"),
            "lavaBank":(125,730,"chop"),"cryptAir":(96,370,gong),
            "haunting":(261,323,"drawKnife2"),"vigil":(53,119,"metalPot3")}[key]
        air(low,high,.11,duration/2,duration)
        for _ in range(9):
            at=u(0,duration)
            tap(material,.44,u(.24,.66),.44,at)
            if key in ("caldera","heatWave","lavaBank"):
                steam(at,u(.12,.95),u(.02,.096))
            else:
                ghost(u(low,high),at,u(.29,1.45),.045)
        if key=="lavaBank":
            grit("chop",35,duration,.47)
            for _ in range(23): ring(u(90,184),u(385,590),.26,.038,u(0,duration))
        if key in ("heatWave","vigil"):
            for at in np.arange(.12,duration,.68): ring(142,48,.31,.14,at+u(0,.11))
    elif key in ("hotPresence","coldPresence"):
        tap("beltHandle2",.48,.49,.18)
        if key=="hotPresence": steam(.25,.21,.13); ring(120,58,.12,.24)
        else: ghost(353,.42,.3,.11); air(620,3100,.04,.19,.18)
    elif key=="cinders":
        grit("chop",14,.61,.67); steam(.11,.18,.052)
    elif key=="fissure":
        tap("creak2",1,.55,.38); grit("bookClose",9,.65,.41); ring(148,39,.48,.26)
    elif key=="debris":
        tap("metalClick",.42,.58,.08); grit("chop",8,.49,.62); grit("metalLatch",5,.37,.29)
    elif key=="cryptEcho":
        tap(anvil,.83,.72,.37); ghost(612,.41,.44,.074); tap(anvil,.16,.69,.43,.29)
    elif key in ("ashStep","cryptStep","stepBrute","stepDemon","stepLich","stepWraith"):
        mat,speed,f={"ashStep":("dropLeather",.9,123),"cryptStep":("bookClose",.92,174),
            "stepBrute":("bookClose",.47,93),"stepDemon":("creak2",.57,75),
            "stepLich":("metalLatch",.68,225),"stepWraith":("drawKnife2",.31,432)}[key]
        tap(mat,.7,speed,.082)
        if key=="stepWraith": ghost(f,.14,.11,.13)
        else: ring(f*1.8,f*.56,.36,.061); grit("chop",5,.085,.24)
        if key in ("ashStep","stepDemon"): steam(.084,.071,.064)
    elif key in ("hammerLift","spectralDraw","spectralReturn","lichGuard","lichRage","demonRage"):
        mat,f,end,count={"hammerLift":("creak2",92,276,3),"spectralDraw":(gong,580,967,1),
            "spectralReturn":("knifeSlice",748,207,0),"lichGuard":("metalLatch",312,473,8),
            "lichRage":(gong,231,723,11),"demonRage":(anvil,61,165,18)}[key]
        tap(mat,.84,.63,.37); grit("chop",count,duration*.64,.55)
        mix[:]+=.19*sig.chirp(t,f*pitch,duration,end)*np.sin(np.pi*t/duration)**.6
        if key in ("hammerLift","demonRage"): steam(duration*.48,.24,.12)
        else: ghost(f,duration*.45,duration*.33,.11)
        if key=="lichGuard": tap("metalPot3",.74,.72,.17,.26)
    elif "-" not in key:
        mat,f,speed,spirit={
            "bruteSwing":("bookClose",162,.65,False),"bruteHit":("chop",229,.64,False),
            "demonClaw":("knifeSlice",375,.82,False),"demonHit":("creak2",107,.81,False),
            "wraithBolt":("drawKnife2",862,1.16,True),"wraithHit":("knifeSlice",654,.61,True),
            "lichStaff":("metalPot3",376,.99,True),"lichHit":("metalClick",498,.73,True),
            "fallLich":(gong,386,.41,True),"fallWraith":("drawKnife2",934,.45,True),
            "fallBrute":("bookClose",89,.38,False),"fallDemon":(anvil,68,.35,False),
            "hammerBreak":(anvil,122,.54,False),"spectralBurst":(gong,712,.89,True)}[key]
        tap(mat,.96,speed,duration*.32); ring(f*1.7,f*.48,.29,duration*.22)
        if spirit: ghost(f,.19*duration,.32*duration,.12)
        else: steam(.08,duration*.23,.136)
        if key.startswith("fall") or key=="hammerBreak": grit("chop",14,duration*.7,.65)
    else:
        family,phase=key.rsplit("-",1)
        ready,hit,f,color,pulses={
            "abyss-claw":("drawKnife2","knifeSlice",702,5200,3),
            "hell-charge":("creak2",anvil,235,1760,2),
            "magma":("metalPot3","bookClose",324,860,4),
            "volcano":(anvil,"chop",164,2750,5),
            "death-touch":("metalClick","chop",1070,3600,1),
            "seal":("metalLatch",gong,631,1670,2),
            "procession":("bookClose","metalPot3",412,1340,4),
            "judgment":(gong,anvil,859,2600,3)}[family]
        fire=family in ("abyss-claw","hell-charge","magma","volcano")
        if phase=="warning":
            tap(ready,.96,.81,.114)
            for i in range(pulses): ring(f*(.5 if fire else 1.7),f,.35,.064,.21*i/pulses)
            if fire: steam(.062,.044,.081)
            else: ghost(f,.104,.085,.09)
        elif phase=="build":
            tap(ready,.5,.47,.39)
            mix[:]+=.18*(t/duration)**1.6*sig.chirp(t,f*.48,duration,f*1.4*pitch)
            air(89,color,.13,.77,.23)
            for i in range(pulses): tap(hit,.38,.59,.084,.7*i/pulses)
        elif phase=="burst":
            tap(hit,1,.74,.17); ring(f*.86,51,.48,.12); air(61,color,.15,.04,.082)
            if fire: grit("chop",pulses*3,.26,.62)
            else: ghost(f,.13,.16,.17)
            if family=="magma": ring(128,510,.44,.058,.08)
            if family=="hell-charge": steam(.16,.12,.14)
        else:
            tap(hit,.34,.43,.22); air(80,color,.084,.045,.19)
            if fire: grit("chop",pulses*2,.58,.42)
            else: ghost(f*.77,.26,.31,.071)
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
               channels=x.shape[1],rate=R,decodedBytes=x.size*4,edge=float(abs(x[[0,-1]]).max()),
               clipped=int(np.count_nonzero(abs(x)>=1)),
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
