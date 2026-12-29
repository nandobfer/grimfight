"""Astra · S17/01. Motor estéreo e exportação da S12, bancos do piloto."""
import hashlib, io, json, os, subprocess, sys, zipfile
from functools import lru_cache
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal
from imageio_ffmpeg import get_ffmpeg_exe

R = 44100
dest = Path(sys.argv[1])
dest.mkdir()
raw = Path(os.environ['SFX_SOURCE']) / 'amostras'
banks = [zipfile.ZipFile(p) for p in [Path(os.environ['SFX_VSCO']), *sorted(raw.glob('*.zip'))]]
refs = json.loads((Path(__file__).parents[1]/'piloto-01/conferencia.json').read_text())['samples']
samples, hashes, stats = {}, {}, {}

def sha(x):
    return hashlib.sha256(x).hexdigest()

@lru_cache(None)
def sample(name):
    ref = samples[name] = refs[name]
    f = ref['file']
    data = next((b.read(f) for b in banks if f in b.namelist()), None) or (raw/f).read_bytes()
    assert sha(data) == ref['sha256']
    x, rate = sf.read(io.BytesIO(data), always_2d=True)
    x = signal.resample_poly(x.mean(axis=1), R, rate)
    return x[np.argmax(abs(x) > .035*abs(x).max()):]

drum, bell, steel = 'BDrumNewhit_v6_rr1_Sum','glock_medium_G5','Anvil_Hit1_v3_Sum'
def render(k,d,v):
    rng = np.random.default_rng(int(sha((k+str(v)).encode())[:12],16))
    pitch,spacing,air = [(1,1,.6),(.93,.83,.77),(1.06,1.14,.49)][v]
    n = round(d*R)
    x = np.zeros((n,2))
    t = np.arange(n)/R
    def add(y,gain,at=0,pan=0):
        i = round(at*R)
        y = y[:n-i]
        a = t[:len(y)]
        env = np.minimum(1,a/.002)*np.minimum(1,a[::-1]/.015)
        x[i:i+len(y)] += (gain*env*y/max(.0001,abs(y).max()))[:,None]*np.sqrt([1-pan,1+pan])
    def hit(name, gain, rate, at=0):
        s = sample(name)
        y = np.interp(np.arange(0,min(len(s),n*rate*pitch),rate*pitch),np.arange(len(s)),s)
        add(y[:n]*np.exp(-t[:len(y)]*3/d),gain,at,rng.uniform(-.24,.24))
    def tone(f, gain, decay, glide=0, at=0):
        phase = 2*np.pi*pitch*f*(t+glide*.045*(1-np.exp(-t/.045)))
        add(np.sin(phase)*np.exp(-t/decay),gain,at,rng.uniform(-.32,.32))
    def gust(lo,hi,shape):
        filt = signal.butter(2,[lo*pitch,hi*pitch],fs=R,btype='bandpass',output='sos')
        for p in [-.58,.58]:
            add(signal.sosfilt(filt,rng.normal(size=n))*shape,air,0,p)
    def steps(count):
        for j in range(count):
            at = j*.205*spacing
            hit('footstep0'+str((v+j*2)%8), .84**j, .91-.08*j, at)
            tone(123-13*j,.48,.07,1.2,at)
    def glass(at):
        for i,f in enumerate([1180,1940,2870]):
            tone(f,.43/(1+i),.067,0,at)
    def liquid(count):
        for j in range(count):
            tone(rng.uniform(470,780),.53,.03,-.78,.067+j*.053*spacing)
    if k=='bridgeStep':
        steps(1)
        hit('LogDrumLo_MedM_v3_rr1_Sum',.59,.85,.014)
        tone(216,.3,.084,0,.051)
    elif k=='doorOpen':
        hit('metalLatch',.8,1.18)
        hit('doorOpen_1',1,.87,.048)
        hit('creak2',.46,.75,.099*spacing)
        tone(105,.45,.09,1,.23)
    elif k=='gateOpen':
        hit(steel,.7,.49)
        hit('gongscrape_pp',.83,1.9,.04)
        gust(48,660,t*np.exp(-6*t))
        for j in range(5):
            hit('metalLatch',.49,.71,.12*j*spacing)
        hit(drum,.94,.82,.69)
    elif k=='treasureOpen':
        hit('BellTree_Stroke2_v1_Sum',.67,1.47)
        for j,f in enumerate([587,880,1174,1760]):
            tone(f,.48,.14,-.04,.069*j*spacing)
    elif k=='fallGold':
        hit('handleCoins2',1,.94)
        for j in range(8+v):
            tone(rng.uniform(1370,3550),.54,.032,.01,rng.uniform(.01,.29))
    elif k in ('fallCommon','fallRare','fallRelic'):
        hit('dropLeather',1,.88)
        tone(138,.63,.046,1.43)
        if k=='fallCommon':
            hit('beltHandle1',.5,1.43,.04)
        else:
            hit(steel,.72,.95,.024)
            hit(bell,.42,1.2,.081)
            if k=='fallRelic':
                gust(210,1840,t*np.exp(-11*t))
                tone(392,.47,.14,.7,.096)
    elif k=='fallFlask':
        hit('dropLeather',.6,1.4)
        glass(0)
        glass(.096*spacing)
        liquid(3)
    elif k=='takeFlask':
        hit('beltHandle2',.76,1.36)
        glass(.052)
        liquid(2)
    elif k in ('takeCommon','takeRare','takeRelic'):
        hit('beltHandle1',.92,1.35)
        hit('metalClick',.72,1.3,.056*spacing)
        if k!='takeCommon':
            hit(bell,.69,.94,.019)
            tone(1174,.53,.115,-.12,.092)
        if k=='takeRelic':
            tone(1568,.52,.16,0,.176)
            hit('BellTree_Stroke2_v1_Sum',.41,1.97,.109)
    elif k=='drinkPotion':
        hit('metalClick',.53,.74)
        tone(410,.94,.025,-.85)
        liquid(6)
        tone(392,.47,.14,-.17,.32)
        tone(587,.37,.11,0,.391)
    elif k=='recruitAlly':
        hit('beltHandle2',1,.88)
        hit(steel,.46,.76,.075)
        for j,f in enumerate([196,294,392]):
            at=.09+j*.151*spacing
            tone(f,.79,.19,.04,at)
            tone(2*f,.33,.12,0,at)
    elif k=='descend':
        steps(4)
        gust(67,815,t*np.exp(-4*t))
        tone(98,.54,.26,.84,.56)
    else:
        raise KeyError(k)
    for lag,g in [(873,.12),(1622,.075),(2897,.041)]:
        x[lag:] += x[:-lag,::-1]*g
    x *= (np.clip((t-.003)/.003,0,1)*np.clip((t[::-1]-.004)/.042,0,1))[:,None]
    return x*min(.49/abs(signal.resample_poly(x,4,1,axis=0)).max(),.074/np.sqrt(np.mean(x*x)))

for cue in json.loads(sys.argv[2]).values():
    for v,file in enumerate(cue['files']):
        key = Path(file).stem
        x = render(key[:-2],cue['duration'],v)
        wav,mp3 = [dest/(key+'.'+ext) for ext in ('wav','mp3')]
        sf.write(wav,x,R,subtype='PCM_24')
        subprocess.run([get_ffmpeg_exe(),'-loglevel','error','-i',str(wav),'-b:a','160k',str(mp3)],check=True)
        y,rate = sf.read(mp3)
        peak = 20*np.log10(abs(signal.resample_poly(y,4,1,axis=0)).max())
        active = np.flatnonzero(abs(y).max(axis=1)>.001)
        seam = abs(y[0]-y[-1]).max()
        assert rate==R and y.shape==x.shape and peak < -1 and seam < .01 and active[0]<R*.025, (key,peak,seam,active[0])
        stats[key] = dict(duration=len(y)/R,dBTP=round(float(peak),2),bytes=mp3.stat().st_size,
                          seam=float(seam),lead=int(active[0]),tail=int(len(y)-1-active[-1]))
        hashes[key] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
for name,data in [('sources',hashes),('conferencia',dict(samples=samples,mp3=stats))]:
    (dest/(name+'.json')).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
