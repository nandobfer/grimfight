"""S06 · Astra · brasas, crosta, fluxo e harmônicos rituais."""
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
banks = [zipfile.ZipFile(p) for p in (root/"RPGsounds_Kenney.zip", os.environ["SFX_VSCO"])]
report = {"samples":{}, "mp3":{}}
hashes = {}
R = 44100
sha = lambda b: hashlib.sha256(b).hexdigest()
loops = {"lavaBody","fireRayFlow"}

@cache
def sample(name):
    e = refs["samples"][name]
    raw = next((b.read(e["file"]) for b in banks if e["file"] in b.namelist()),None)
    if raw is None: raw=(root/e["file"]).read_bytes()
    if sha(raw)!=e["sha256"]: raise ValueError(name)
    author={"fire":"PagDev","fire-1_0":"AntumDeluge","gongscrape_pp":"Versilian Studios"}.get(name,"Kenney")
    report["samples"][name]=dict(e,author=author,license="CC0-1.0")
    x,rate = sf.read(io.BytesIO(raw),always_2d=True)
    x=x.mean(axis=1)
    x=x[np.argmax(abs(x)>.03*abs(x).max()):]
    return x/abs(x).max(),rate

def render(key,duration,seed):
    rng=np.random.default_rng(seed)
    u=rng.uniform
    pitch=u(.94,1.06)
    t=np.arange(round(duration*R))/R
    m=np.zeros_like(t)
    def tap(name,gain,speed,decay,at=0):
        x,rate=sample(name)
        s=t-at
        start=u(0,len(x)*.5) if name.startswith("fire") else 0
        m[:]+=gain*np.interp(start+s*rate*speed*pitch,np.arange(len(x)),x,left=0,right=0)*np.exp(-np.maximum(s,0)/decay)*(s>=0)
    def ring(f,end,gain,decay,at=0):
        s=np.maximum(t-at,0)
        m[:]+=gain*np.exp(-s/decay)*np.sin(2*np.pi*pitch*(end*s+(f-end)*.042*(1-np.exp(-s/.042))))
    def air(lo,hi,gain,at,width):
        x=sig.sosfilt(sig.butter(3,[lo,hi],fs=R,btype="band",output="sos"),rng.normal(size=len(t)))
        m[:]+=gain*x/x.std()*np.exp(-((t-at)/width)**2)
    tap("fire-1_0",.64,1.3,duration*.52)
    if key=="orbIgnite":
        for i in range(4):
            air(530,3800,.17,.05+i*.112,.06)
            ring(230+i*85,580+i*110,.19,.075,.018+i*.112)
    elif key=="orbLaunch":
        air(270,2700,.29,.05,.047)
        ring(970,189,.29,.065)
    elif key=="orbHit":
        tap("chop",.7,1.65,.056)
        air(870,6200,.24,.022,.021)
        ring(420,122,.4,.079)
    elif key=="flameSlashLeap":
        air(92,1190,.25,.074,.054)
        tap("chop",.43,.79,.05)
    elif key=="flameSlashDraw":
        for at,speed in [(0,1.36),(.076,.89)]:
            tap("knifeSlice",1,speed,.12,at)
            air(1240,7500,.26,at+.031,.023)
    elif key=="flameSlashHit":
        tap("knifeSlice",.97,.61,.13)
        tap("chop",1.2,1,.09)
        air(164,2890,.24,.062,.086)
        ring(290,85,.42,.092)
    elif key.startswith("lava"):
        bed=key=="lavaBody"
        tap("fire",.96,.58,duration)
        air(64,315,.15,duration*.3,duration if bed else duration*.24)
        for _ in range(round(duration*14)):
            ring(u(72,131),u(160,324),u(.09,.24),.036,u(0,duration))
        if not bed:
            tap("chop",1.2,.43,.18)
            ring(265,52,.57,.23)
            if key=="lavaRetaliation":
                tap("gongscrape_pp",.66,.54,.41)
                air(310,3700,.23,.154,.16)
            else: air(510,4600,.27,.031,.044)
    elif key=="fireRayFlow":
        air(720,2130,.19,.45,1)
        air(220,530,.14,.45,1)
        m+=.21*np.sin(2*np.pi*351*pitch*t+2*np.sin(2*np.pi*19*t))
    elif key=="fireRayHit":
        air(320,7200,.32,.022,.024)
        ring(1410,316,.31,.065)
        ring(470,95,.36,.12)
    elif key in ("empowerCast","empowerHit"):
        cast=key=="empowerCast"
        tap("gongscrape_pp",.74,1.33,.33 if cast else .075)
        for i,f in enumerate([294,440,588,882]):
            ring(f*.98,f,.14,.37 if cast else .072,i*(.085 if cast else .009))
        air(1200,5200,.053,.28 if cast else .032,.21 if cast else .045)
    else: raise ValueError(key)
    channels=[]
    for _ in range(2):
        room=rng.normal(size=len(t))*np.exp(-t/.136)/144
        room[:int(.016*R)]=0
        channels.append(m+sig.fftconvolve(m,room)[:len(t)])
    x=np.column_stack(channels)
    if key in loops:
        n=R//5
        a=np.linspace(0,np.pi/2,n)[:,None]
        x[:n]=x[:n]*np.sin(a)+x[-n:]*np.cos(a)
        x=np.pad(np.roll(x[:-n],len(t)//2,axis=0),((n//2,n//2),(0,0)),mode="wrap")
    x*=(np.clip((t-.003)/.005,0,1)*np.minimum(1,(duration-t)/.051)**2)[:,None]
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
        if m["onset"]>.04 or m["tail"]>.12: raise ValueError(stem)
        if key in loops:
            m.update(loopStart=.1,loopEnd=duration-.1,seam=round(float(abs(x[R//10]-x[-R//10-1]).max()),6))
        report["mp3"][stem]=m
        hashes[stem]={p.suffix[1:]:sha(p.read_bytes()) for p in [wav,mp3]}
if action=="import":
    for name in json.loads((out/"conferencia.json").read_text())["samples"]: sample(name)
for name,data in [("sources",hashes),("conferencia",report)]:
    path=out/(name+".json")
    if action=="generate": path.write_text(json.dumps(data,indent=2)+"\n")
    elif data!=json.loads(path.read_text()): raise ValueError(path)
