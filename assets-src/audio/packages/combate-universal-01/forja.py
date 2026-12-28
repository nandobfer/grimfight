"""Grim Fight S02 · Astra. Síntese modal, ruído filtrado e percussão CC0."""
import hashlib, io, json, os, subprocess, sys, zipfile
from pathlib import Path
from functools import cache
import numpy as np
import scipy.signal as sig
import soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe

dest, spec, mode = Path(sys.argv[1]), json.loads(sys.argv[2]), sys.argv[3]
source = Path(os.environ["SFX_SOURCE"]) / "amostras"
refs = json.loads((Path(__file__).parent.parent/"piloto-01/conferencia.json").read_text())
banks = [zipfile.ZipFile(p) for p in (source/"RPGsounds_Kenney.zip", source/"battle_sound_effects_0.zip", os.environ["SFX_VSCO"])]
measure = {"samples": {}, "mp3": {}}
hashes = {}
R = 44100
sha = lambda b: hashlib.sha256(b).hexdigest()

@cache
def sample(name):
    entry = next(e for e in refs["samples"].values() if Path(e["file"]).stem == name)
    raw = next(b.read(entry["file"]) for b in banks if entry["file"] in b.namelist())
    if sha(raw) != entry["sha256"]: raise ValueError(name)
    measure["samples"][name] = entry
    x, rate = sf.read(io.BytesIO(raw), always_2d=True)
    x = x.mean(axis=1)
    x = x[np.argmax(abs(x) > abs(x).max()*.045):]
    return x / abs(x).max(), rate

# Ataque gravado, ressonância principal, velocidade de leitura e cor do ar.
log = "LogDrumLo_MedM_v3_rr1_Sum"
steel = "Anvil_Hit1_v3_Sum"
glass = "glock_medium_G5"
arms = {
    "axe":("swish_2",112,.74,1700), "hammer":("swish_4",74,.58,970),
    "knife":("knifeSlice",1080,1.32,6200), "katana":("swish_3",1580,1.22,7400),
    "bow":("creak2",362,1.32,3200), "crossbow":("metalLatch",244,1.2,4300),
    "throw":("swish_4",339,1.32,3100), "staff":(glass,523,.81,5300),
    "fist":("dropLeather",98,.95,1100), "claw":("knifeSlice",187,.74,4100),
    "bite":("chop",142,.76,2160), "spirit":("creak2",222,.44,870),
    "sword":("drawKnife2",707,.86,4700),
}
surface = {"flesh":("dropLeather",105,.036), "bone":("chop",840,.057),
           "metal":(steel,1210,.135), "wood":(log,322,.072), "stone":("bookClose",157,.095)}
effects = {
    "absorb":(glass,380,112,.09), "breach":("metalPot3",420,80,.055),
    "evade":("swish_3",190,64,.05), "drain":("creak2",115,407,.13),
    "root":("creak2",144,92,.08), "web":("beltHandle2",605,156,.11),
    "pull":("metalLatch",885,187,.06), "fade":(glass,960,530,.087),
    "pulse":(glass,392,587,.15), "crumble":(log,180,52,.14),
    "vanish":("gongscrape_pp",340,48,.24), "cloud":("metalPot3",807,273,.075),
}

def render(key, variant, duration):
    rng = np.random.default_rng(int(sha((key+variant).encode())[:12],16))
    u = rng.uniform
    t = np.arange(round(duration*R))/R
    mix = np.zeros_like(t)
    pitch = u(.88,1.12)
    def strike(name, level, speed, decay, at=0):
        data, rate = sample(name)
        s = t-at
        mix[:] += level*np.interp(s*rate*speed*pitch,np.arange(len(data)),data,left=0,right=0)*np.exp(-np.maximum(s,0)/decay)
    def mode(f,end,level,decay,at=0):
        s = np.maximum(t-at,0)
        mix[:] += level*np.sin(2*np.pi*pitch*(end*s+(f-end)*decay*.45*(1-np.exp(-s/(decay*.45)))))*np.exp(-s/decay)
    def air(high,level,peak,width):
        x = sig.sosfilt(sig.butter(2,[85,high*pitch],fs=R,btype="band",output="sos"),rng.normal(size=len(t)))
        mix[:] += level*x/x.std()*np.exp(-((t-peak)/width)**2)
    if key.startswith(("ready-","release-")):
        phase,w = key.split("-")
        name,f,speed,color = arms[w]
        ready = phase=="ready"
        strike(name,.54 if ready else .94,speed*(.72 if ready else 1),.09)
        air(color,.16,.075 if ready else .027,u(.025,.049))
        mode(f,f*(1.36 if ready else .42),.115,.062)
        if w in ("crossbow","bite","claw"):
            strike("metalClick" if w=="crossbow" else name,.54,speed*1.6,.042,u(.031,.066))
    elif key.startswith(("hit-","critical-")):
        phase,action,material = key.split("-")
        name,f,decay = surface[material]
        strike(name,1.05,u(.73,1.07),decay*1.7)
        for ratio,g in [(1,.33),(1.54,.16),(2.77,.085)]:
            mode(f*ratio*1.09,f*ratio,g,decay)
        heft,edge,grain = {"cut":(148,6300,"knifeSlice"),"pierce":(215,3400,"Bow"),
                           "crush":(88,970,"chop"),"arcane":(358,4900,glass)}[action]
        strike(grain,.68,1.18,.075)
        air(edge,.15,.005,.023)
        mode(heft*2,heft*.53,.39,.056)
        if material in ("stone","bone"):
            for _ in range(5): strike(name,u(.1,.33),u(1.3,2.5),.016,u(.019,.147))
        if phase=="critical":
            strike(steel,.57,1.35,.13,.012)
            mode(128,47,.48,.104,.01)
            air(8200,.19,.02,.023)
    else:
        name,f,end,d = effects[key]
        strike(name,.95,u(.56,1.1),d*1.4)
        mode(f,end,.23,d)
        mode(f*1.49,end*1.5,.13,d,.018)
        air(1250 if key in ("drain","evade","vanish") else 4100,.105,d,d*.87)
        if key in ("pull","root","breach","crumble","cloud"):
            for i in range(5): strike(name,.49/(1+i*.32),u(.54,1.76),d*.43,(i+1)*d*u(.36,.76))
    stereo = np.column_stack([mix+.115*np.pad(mix,(int(R*u(.013,.026)),0))[:len(t)] for _ in range(2)])
    stereo *= (np.clip((t-.005)/.002,0,1)*np.minimum(1,(duration-t)/.058)**2)[:,None]
    return stereo*.57/np.max(abs(stereo))

for key,duration in spec.items():
    for variant in "abc":
        stem = key+"-"+variant
        wav,mp3 = (dest/(stem+"."+ext) for ext in ("wav","mp3"))
        if mode=="generate":
            sf.write(wav,render(key,variant,duration),R,subtype="PCM_24")
            subprocess.run([get_ffmpeg_exe(),"-loglevel","error","-i",str(wav),"-b:a","160k",str(mp3)],check=True)
        x,_ = sf.read(mp3)
        peak = 20*np.log10(abs(sig.resample_poly(x,4,1,axis=0)).max())
        active = np.flatnonzero(abs(x).max(axis=1)>.001)
        if active[0]>.03*R or len(x)-active[-1]>.24*R or abs(x[[0,-1]]).max()>.01: raise ValueError((stem,active[0],len(x)-active[-1],x[0]))
        measure["mp3"][stem] = dict(duration=duration,bytes=mp3.stat().st_size,dBTP=round(float(peak),2),
            onset=round(float(active[0])/R,5),tail=round(float(len(x)-active[-1])/R,5))
        hashes[stem] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
if len(set(h["mp3"] for h in hashes.values()))!=len(hashes): raise ValueError("Duplicate")
for name,data in [("sources",hashes),("conferencia",measure)]:
    path=dest/(name+".json")
    if mode=="generate": path.write_text(json.dumps(data,indent=2)+"\n")
    else:
        expected=json.loads(path.read_text())
        if name=="conferencia": data["samples"]=expected["samples"]
        if expected!=data: raise ValueError(path)
