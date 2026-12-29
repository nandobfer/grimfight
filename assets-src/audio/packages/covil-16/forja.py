"""S16 · Astra · motor de renderização S14, câmara e anatomia do dragão."""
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
loops = {"vaultAir","vaultFight","vaultFire"}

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
    def throat(f, end, level, center, width):
        # Two coupled folds, irregular growl, moving formants.
        hz=(f+(end-f)*t/duration)*pitch*(1+.073*np.sin(31*t)+.044*np.sin(109*t))
        phase=2*np.pi*np.cumsum(hz)/R
        source=np.tanh(3*np.sin(phase)+1.7*np.sin(.493*phase)+rng.normal(0,.34,len(t)))
        env=np.exp(-((t-center)/width)**2)
        for lo,hi,g in [(105,390,.8),(540,930,1.3),(1280,1850,.74)]:
            mix[:]+=level*g*env*sig.sosfilt(sig.butter(2,[lo,hi],fs=R,btype="band",output="sos"),source)
        air(180,1800,level*.18,center,width)
    if key=="vaultAir":
        air(70,175,.09,4,8); air(320,630,.032,3,5)
        for at in (.3,2.4,5.7):
            tap(gong,.38,.27,.85,at); air(480,1200,.038,at,.91)
    elif key=="vaultFire":
        air(120,660,.08,2.5,5); grit("chop",64,5,.55)
        for _ in range(27):
            at=u(0,5); ring(165,510,.17,.027,at); air(620,3800,.033,at,.17)
    elif key=="vaultFight":
        air(86,238,.084,3,6)
        for at in (.18,1.91,3.52,4.98):
            ring(172,73,.39,.24,at); tap("creak2",.48,.39,.41,at+.14)
    elif key=="vaultHoard":
        tap("metalPot3",.8,.54,.24); grit("metalLatch",22,.77,.62); grit("metalClick",32,.63,.41)
        air(440,3200,.069,.33,.24)
    elif key=="vaultStone":
        tap("bookClose",.72,.55,.11); grit("chop",13,.51,.61)
        for i in range(3): ring(384,158,.25/(i+1),.22,.31*i)
    elif key in ("elderRage","vaultPresence","fallElder"):
        f,end,level={"elderRage":(78,157,.49),"vaultPresence":(92,62,.18),"fallElder":(147,39,.39)}[key]
        throat(f,end,level,duration*.38,duration*.33)
        tap("creak2",.53,.4,.25); air(100,810,.085,duration*.65,.31)
        if key=="fallElder":
            tap("bookClose",1,.32,.47,.74); ring(171,52,.64,.3,.74); grit("chop",26,1.56,.47)
    elif "-" not in key:
        mat,speed,f={
          "vaultStep":("dropLeather",.89,161),"stepRaider":("beltHandle2",1.38,245),
          "stepBomber":("metalLatch",.83,185),"stepDrake":("chop",.67,143),"stepElder":("bookClose",.33,78),
          "raiderAxe":("knifeSlice",.82,580),"bomberThrow":("beltHandle2",.75,342),
          "drakeSnap":("chop",1.29,205),"elderSnap":("bookClose",.56,102),
          "raiderHit":("creak2",1.72,423),"bomberHit":("metalPot3",1.24,318),
          "drakeHit":("creak2",.86,242),"elderHit":(gong,.48,124),
          "fallRaider":("dropLeather",.79,248),"fallBomber":("metalPot3",.7,198),"fallDrake":("bookClose",.49,162)
        }[key]
        tap(mat,.85,speed,.15); ring(f*1.65,f*.59,.29,duration*.18)
        if key.startswith(("step","vault")): grit("chop",6,.1,.31)
        elif key in ("raiderAxe","bomberThrow"): air(260,f*8,.14,.13,.092)
        else: throat(f,f*.43,.34,duration*.26,duration*.24)
        if key.startswith("fall"): tap("bookClose",.9,speed,.32,.24); grit("chop",15,.65,.47)
        if "Bomber" in key or "Raider" in key: grit("metalClick",5,duration*.64,.39)
    else:
        family,phase=key.rsplit("-",1)
        breath=family in ("drake","elder-breath")
        blast=family in ("ember-rain","kobold_bomber")
        sweep=family=="tail-sweep"
        mat,f={"drake":("creak2",283),"elder-breath":(gong,105),"dragon-bite":("bookClose",142),
               "tail-sweep":("metalLatch",410),"ember-rain":(anvil,691),
               "kobold_bomber":("chop",958),"kobold_raider":("drawKnife2",1270)}[family]
        if phase in ("warning","build"):
            first=phase=="warning"
            tap(mat,.74 if first else .33,.69,.16)
            if breath:
                throat(f,f*1.7,.31,duration*.64,duration*.42)
                air(610,4300,.12,duration*.88,duration*.37)
            elif sweep:
                for at in (0,.28,.55):
                    tap("metalLatch",.93,.6,.092,at*duration)
                    air(220,1740,.12,at*duration,.046)
                air(80,820,.18,.84*duration,.22*duration)
            elif blast:
                grit("chop",17,duration,.64); air(950,5500,.087,duration*.6,duration*.51)
                for i in range(4): ring(f,f*1.4,.24,.037,duration*i/5)
            elif family=="dragon-bite":
                throat(147,82,.44,.11,.17); tap("chop",.92,.81,.095,.17)
            else:
                tap("knifeSlice",.92,1.24,.28,.084); ring(f*.48,f,.18,.165)
            if not first: mix[:]*=.24+t/duration
        elif phase=="burst":
            tap("knifeSlice" if sweep or family=="kobold_raider" else "bookClose",1,.72,.19)
            ring(f*.84,62,.42,.113)
            if breath:
                air(91,1380,.26,.07,duration*.62); air(1000,5500,.084,.14,duration*.43)
                throat(f,f*.75,.28,.22,duration*.46)
            elif blast:
                for i in range(4 if family=="ember-rain" else 1):
                    air(76,3600,.25/(i+1),.047*i,.082); ring(168,63,.48/(i+1),.13,.047*i)
                grit("chop",19,.24,.58)
            elif sweep: air(135,2800,.21,.069,.12); tap("chop",.95,.58,.21,.082)
            else: tap(mat,1,1.16,.14); air(310,4700,.11,.02,.042)
        else:
            tap(mat,.48,.47,.26); air(115,720+f,.083,.082,.28)
            if blast or breath: grit("chop",14,.67,.41)
            else: ring(f,102,.19,.21)
    mix=sig.sosfilt(sig.butter(3,68,fs=R,btype="highpass",output="sos"),mix)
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
