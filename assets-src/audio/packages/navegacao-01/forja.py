"""Grim Fight / S19 — fechos, pergaminho e sinetes. Render offline."""
import io, os, sys, json, zipfile, subprocess, hashlib
from pathlib import Path
from functools import lru_cache
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
from imageio_ffmpeg import get_ffmpeg_exe

rate = 44100
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=False)
root = Path(os.environ["SFX_SOURCE"]) / "amostras"
banks = [zipfile.ZipFile(root/"RPGsounds_Kenney.zip"), zipfile.ZipFile(root/"battle_sound_effects_0.zip"),
         zipfile.ZipFile(os.environ["SFX_VSCO"])]
references = json.loads((Path(__file__).parent.parent/"piloto-01/conferencia.json").read_text())["samples"]
samples, hashes, metrics = {}, {}, {}
sha = lambda b: hashlib.sha256(b).hexdigest()

@lru_cache(None)
def sample(name):
    ref = references[name]
    index, raw = next((i, b.read(ref["file"])) for i,b in enumerate(banks) if ref["file"] in b.namelist())
    if sha(raw) != ref["sha256"]:
        raise ValueError(name)
    samples[name] = dict(ref, license="CC0-1.0", author=["Kenney","artisticdude","Versilian Studios"][index])
    x, hz = sf.read(io.BytesIO(raw), always_2d=True)
    x = resample_poly(x.mean(axis=1), rate, hz)
    return x[np.argmax(abs(x) > .04*max(abs(x))):]

wood, iron = "LogDrumLo_MedM_v3_rr1_Sum", "Anvil_Hit1_v2_Sum"
# Material, length, playback ratio, cutoff, resonances (onset ms, Hz, strength), air, peak dB.
recipes = {
    "botao": (wood,.10,1.6,3300,[(0,390,.65),(18,825,.2)],.09,-13),
    "opcao": ("metalClick",.13,1.3,5300,[(0,740,.5),(14,1240,.28)],.06,-13),
    "modo": (iron,.24,.62,3700,[(0,176,.9),(26,524,.5),(34,1080,.18)],.28,-10),
    "arena": ("metalLatch",.29,.7,3100,[(0,118,1),(9,212,.55),(65,385,.63)],.33,-9),
    "heroi": ("beltHandle1",.22,.9,5100,[(0,240,.6),(42,880,.44),(45,1780,.17)],.15,-10),
    "abrir": ("swish_2",.20,1.45,5700,[(0,334,.23),(54,470,.15)],.48,-13),
    "fechar": ("bookClose",.16,1.15,2400,[(0,285,.45),(25,158,.39)],.23,-12),
    "voltar": ("beltHandle2",.19,.94,3000,[(0,630,.45),(41,392,.58)],.22,-11),
    "confirmar": ("metalClick",.25,.93,5600,[(0,505,.63),(64,758,.83),(66,1530,.2)],.09,-9),
    "cancelar": ("metalLatch",.20,1.25,2300,[(0,420,.61),(50,210,.78)],.17,-10),
    "convite": ("bookClose",.30,1.4,4500,[(0,352,.48),(53,1056,.65),(55,1600,.26)],.25,-8),
    "entrar": (wood,.35,.85,3700,[(0,192,.8),(62,384,.55),(110,576,.6)],.28,-9),
    "sair": ("dropLeather",.26,1.1,2500,[(0,480,.6),(72,240,.57)],.32,-11),
    "pronto": (iron,.22,1.13,4900,[(0,565,.85),(19,1130,.32),(33,850,.45)],.07,-9),
    "aviso": ("metalClick",.28,.78,4800,[(0,825,.71),(6,860,.31),(82,825,.44)],.13,-8),
    "recusa": ("bookClose",.27,.84,1950,[(0,261,.88),(0,279,.53),(91,190,1),(91,207,.56)],.21,-8),
}

def render(name, variant, recipe):
    material,d,speed,cutoff,rings,air,peak = recipe
    rng = np.random.default_rng(int(sha((name+variant).encode())[:12],16))
    ratio = rng.uniform(.938,1.062)
    t = np.arange(round(rate*d))/rate
    x = sample(material)
    tap = np.interp(t*rate*speed*ratio, np.arange(len(x)), x, right=0)
    noise = rng.normal(size=len(t))
    def filter_band(y, low):
        z = sosfilt(butter(2,[low,cutoff],fs=rate,btype="bandpass",output="sos"),y)
        return z/max(abs(z))
    body = filter_band(tap,85)*np.exp(-2*t/d)
    breath = filter_band(noise,500)*air*np.exp(-5*t/d)
    stereo = np.column_stack([body+breath,body+np.roll(breath,11)])
    for ms,hz,gain in rings:
        u = np.maximum(0,t-ms*.001*ratio)
        env = (1-np.exp(-u*2400))*np.exp(-6*u/d)
        hit = np.sin(2*np.pi*hz*ratio*(u+.0007*(1-np.exp(-u*150))))
        stereo += (hit*env*gain)[:,None]*rng.uniform(.94,1.06,2)
    stereo *= (np.clip((t-.002)/.002,0,1)*np.minimum(1,(t[-1]-t)/.016)**2)[:,None]
    stereo *= 10**(peak/20)/np.max(abs(stereo))
    stem = name+"-"+variant
    wav, mp3 = [out/(stem+"."+ext) for ext in ("wav","mp3")]
    sf.write(wav,stereo,rate,subtype="PCM_24")
    subprocess.run([get_ffmpeg_exe(),"-v","error","-i",wav,"-b:a","160k","-map_metadata","-1",mp3],check=True)
    decoded,_ = sf.read(mp3)
    hashes[stem] = dict(wav=sha(wav.read_bytes()),mp3=sha(mp3.read_bytes()))
    metrics[stem] = dict(duration=d,bytes=mp3.stat().st_size,material=material,
                         dBTP=round(20*np.log10(np.max(abs(resample_poly(decoded,4,1,axis=0)))),3),
                         edge=round(np.max(abs(decoded[[0,-1]])),6))

for name, recipe in recipes.items():
    for variant in "abc":
        render(name,variant,recipe)
for file,data in [("sources",hashes),("conferencia",dict(samples=samples,mp3=metrics))]:
    (out/(file+".json")).write_text(json.dumps(data,indent=2)+"\n")
