"""Grim Fight S05 · Astra. Bancos CC0 e referências de integridade da V1."""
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
banks = [zipfile.ZipFile(p) for p in [Path(os.environ['SFX_VSCO']), *raw.glob('*.zip')]]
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

def render(k, d, loop, v):
    rng = np.random.default_rng(int(sha((k+str(v)).encode())[:12],16))
    pitch = [1,.935,1.08][v]
    n = round(d*R)
    x = np.zeros((n,2))
    t = np.arange(n)/R
    def add(y, gain, at=0, pan=0):
        i = round(at*R)
        y = y[:n-i]
        a = t[:len(y)]
        env = np.minimum(1,a/.001)*np.minimum(1,a[::-1]/.015)
        x[i:i+len(y)] += (gain*env*y/max(.0001,abs(y).max()))[:,None]*np.sqrt([1-pan,1+pan])
    def hit(name, gain, rate, at=0, reverse=False):
        s = sample(name)
        y = np.interp(np.arange(0,min(len(s),n*rate*pitch),rate*pitch),np.arange(len(s)),s)
        add(y[::-1] if reverse else y,gain,at,rng.uniform(-.24,.24))
    def tone(f, gain, decay, glide=0, at=0):
        phase = 2*np.pi*pitch*f*(t+glide*.045*(1-np.exp(-t/.045)))
        add(np.sin(phase)*np.exp(-t/decay),gain,at,rng.uniform(-.32,.32))
    def gust(lo,hi,g,shape):
        filt = signal.butter(2,[lo*pitch,hi*pitch],fs=R,btype='bandpass',output='sos')
        for p in [-.58,.58]:
            y = signal.sosfilt(filt,rng.normal(size=n))
            add(y*shape,g,0,p)
    glass = 'glass_breaking'
    drum = 'BDrumNewhit_v6_rr1_Sum'
    bell = 'glock_medium_G5'
    if loop:
        lo,hi,hz,rate = dict(shell=(2500,4600,1530,3),wind=(120,1700,255,1),
            veil=(680,3200,587,2),hold=(960,4200,1100,4),
            ready=(250,1700,370,5),wave=(85,920,146,2))[k]
        gust(lo,hi,1,.72+.27*np.sin(2*np.pi*rate*t/d))
        gust(lo*2,hi*1.8,.42,.65+.32*np.cos(2*np.pi*(rate+1)*t/d))
        for j,r in enumerate([1,1.503,2.014]):
            add(np.sin(2*np.pi*t*hz*r*pitch+np.sin(2*np.pi*t*rate/d))*(.65+.3*np.sin(2*np.pi*t/d+j)),
                (.043 if k=='wind' else .15)/(1+j),0,(j-1)*.5)
        for _ in range(round(d*9)):
            tone(hz*rng.uniform(2,4),.09,.032,.05,rng.uniform(.01,d-.06))
        # Circular overlap, then move the seam into the interior of the buffer.
        m = round(.07*R)
        w = np.linspace(0,np.pi/2,m)[:,None]
        x[:m] = x[-m:]*np.cos(w)+x[:m]*np.sin(w)
        x = signal.resample(np.roll(x[:-m],n//2,axis=0),n)
    elif k == 'jump':
        hit('metalClick',.56,1.9)
        gust(1300,9600,.92,np.exp(-26*t)*(1+np.sign(np.sin(700*t+45*np.sin(29*t)))))
        for i in range(5):
            tone(rng.uniform(470,1650),.48,.011,3.4,i*.013)
    elif k in ('shard','bow','lance','throw'):
        f,material,speed = dict(shard=(1470,glass,1.7),bow=(880,'Bow',1.3),
            lance=(410,'Bow',.79),throw=(227,'swish_3',.76))[k]
        hit(material,.86,speed)
        gust(f*.6,f*4,.7,np.exp(-6*t/d))
        tone(f,.42,d/5,1.25)
        if k=='lance':
            hit(glass,.74,1.35,.027)
            tone(95,.62,.12,2)
    elif k in ('cut','wide','steel','pierce','pillar','snow'):
        f,s,r = dict(cut=(176,'knifeSlice',.83),wide=(104,'swish_4',.59),
            steel=(650,'Anvil_Hit1_v3_Sum',.79),pierce=(930,'metalClick',1.4),
            pillar=(77,drum,.84),snow=(132,'footstep03',.68))[k]
        hit(s,1,r)
        gust(100,f*6,.65,np.exp(-7*t/d))
        tone(f,.5,d/6,-.74 if k=='pillar' else .95)
        if k!='snow':
            hit(glass,.68,r,.018)
            tone(f*4.23,.26,d/4,.04,.023)
        if k=='wide':
            hit('knifeSlice',.79,.7,.119)
        if k=='pillar':
            hit('gongscrape_pp',.52,1.65,.045,True)
    elif k in ('shield','guard','call','draw'):
        f,ratios = dict(shield=(392,[1,1.5,2,3,4]),guard=(196,[1,2,2.99]),
            call=(294,[2,1.5,1]),draw=(740,[1,1.12,1.5]))[k]
        hit(bell,.52,f/784)
        hit(glass,.32,1.32,0,k=='draw')
        for j,r in enumerate(ratios):
            tone(f*r,.53/(1+j*.36),d*.28,-.13,j*.036)
        gust(280,3800,.47,np.exp(-5*t/d))
    elif k in ('storm','pressure','thaw','drain'):
        f,r,g = dict(storm=(130,.68,.64),pressure=(62,1.35,1),thaw=(520,1.2,.35),drain=(215,.84,.48))[k]
        hit(drum if f<150 else 'swish_2',g,r,0,k=='drain')
        gust(f,2800 if k!='pressure' else 630,.73,np.exp(-4*t/d))
        tone(f,.54,d/4,-.82 if k=='drain' else 1.52)
        if k=='storm': hit(glass,.68,.87,.04)
        if k=='drain': tone(430,.22,.09,-.6,.06)
    else:
        raise ValueError(k)
    for lag,g in [(873,.12),(1622,.075),(2897,.041)]:
        x[lag:] += x[:-lag,::-1]*g
    fade = .006 if loop else .042
    x *= (np.clip((t-.005)/.003,0,1)*np.clip((t[::-1]-.003)/fade,0,1))[:,None]
    return x*min(.61/abs(x).max(),.074/np.sqrt(np.mean(x*x)))

for cue in json.loads(sys.argv[2]).values():
    for v,file in enumerate(cue['files']):
        key = Path(file).stem
        x = render(key[:-2],cue['duration'],cue['mode']=='persistent',v)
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
