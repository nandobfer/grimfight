"""Grim Fight S12 · Astra. Matérias CC0 da V1, renderização estéreo da S05."""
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
# Recording, speed, resonant body, pitch bend, upper partials, air cutoff.
scores = dict(
    lichbane=('knifeSlice',.81,233,2.1,[2.03,3.6],2900),
    goldcollector=(steel,1.28,137,3,[4.1,7.8],6200),
    prowlersclaw=('swish_3',1.32,188,-.8,[],3100),
    clawArrival=('knifeSlice',1.14,108,1.8,[5.3],4500),
    talismanofascension=('gongscrape_pp',2,147,-.64,[1.5,2,3,4,6],1500),
    unendingdespair=('glass_breaking',.48,76,1.4,[1.45,3.12],940),
    manazane=(bell,.72,294,-.78,[2,3,4.02],2700),
    innervatinglocket=('metalClick',.72,349,-.14,[1.5,2],1400),
    witsend=('swish_2',1.55,247,1.2,[2.7],1900),
    dawncore=(bell,1.22,466,.18,[1.5,2.5],3300),
    bloodthirster=(drum,1.36,110,-.53,[1.2,2.35],1180),
    sterak=(steel,.56,98,1.6,[2.09,3.49],1600),
    nightedge=('swish_4',.81,177,1.62,[3.02],5600),
    titanresolve=(drum,.86,82,-.38,[2,3.05],840),
    crownguard=(bell,.88,392,-.23,[1.5,2.5],2200),
    protectorsvow=(steel,.84,196,-.29,[2,3,4],1800),
    steadfastheart=('metalClick',.89,153,.67,[3.11],1650),
    bramblevest=('knifeSlice',1.56,277,1.5,[4.4],5300),
    ionicspark=('metalClick',1.94,740,3.56,[.49,.29],8200),
    nashor=('Bow',1.77,329,1.18,[2.88],2600),
    voidstaff=('swish_2',1.48,146,-.84,[3],1250),
    redbuff=('fire',1.53,113,1.7,[3.1],4300),
    morello=('fire',.85,311,-.51,[1.38],6500),
    sunfire=('fire-1_0',1.03,84,2,[4],1870),
    hextechgunblade=('swish_3',1.37,277,-.73,[2,3],2490),
    dragonclaw=('Bow',.79,166,-.19,[1.5],960),
    spiritvisage=(bell,.56,440,-.26,[1.5],1350),
    thiefsgloves=('metalClick',1.15,587,.37,[1.5,.75],3800),
    item=(bell,1,330,.15,[1.5,2,3],2100),
    anvil=(steel,.94,220,.22,[2,3,5],3000),
    colossus=(drum,.72,87,-.63,[1.5,2,3],790))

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
    if k=='titanichydra':
        hit('swish_4',1,.69)
        hit('knifeSlice',.86,.71,.021)
        hit(steel,.71,.46,.036*spacing)
        tone(79,.8,.084,2.65)
        tone(342,.24,.13,.08,.024)
        gust(85,1320,np.exp(-10*t))
    elif k=='ludenstempest':
        tone(136,.8,.14,-.87)
        hit('glass_breaking',.73,1.26,.044*spacing)
        gust(510,5900,t*np.exp(-24*t))
        for i in range(9):
            tone(rng.choice([523,784,1046,1568]),.34,.088,.24,.04+i*.021*spacing)
    elif k=='bonushealth':
        hit(bell,.67,.66)
        for j,r in enumerate([1,1.5,2,2.5,3]):
            tone(262*r,.54,.21,-.05,.067*j*spacing)
        for at in [.01,.161*spacing]:
            tone(92,.53,.062,1,at)
        gust(270,1500,t*np.exp(-9*t))
    else:
        material,speed,f,bend,ratios,hi = scores[k]
        hit(material,.9,speed)
        tone(f,.58,d*.24,bend)
        gust(90,hi,np.exp(-6*t/d))
        for i,r in enumerate(ratios):
            tone(f*r,.33/(1+i*.3),d*.23,bend*.12,(i+1)*d*.081*spacing)
        if material.startswith('fire') or k=='ionicspark':
            for i in range(12):
                tone(rng.uniform(620,3150),.28,.005,1.8,rng.uniform(.01,.19))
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
