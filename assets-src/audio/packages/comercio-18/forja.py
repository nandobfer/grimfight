"""Astra · comércio. Entrada: catálogo do runtime e bancos CC0 conferidos na V1."""
import hashlib, io, json, os, subprocess, sys, zipfile
from pathlib import Path
from functools import lru_cache
import numpy as np
import soundfile as sf
from scipy import signal
from imageio_ffmpeg import get_ffmpeg_exe

root = Path(__file__).parent
dest = Path(sys.argv[1])
dest.mkdir()
refs = json.loads((root.parent/'piloto-01/conferencia.json').read_text())['samples']
banks = [zipfile.ZipFile(Path(os.environ['SFX_SOURCE'])/'amostras/RPGsounds_Kenney.zip'),
         zipfile.ZipFile(os.environ['SFX_VSCO'])]
samples, hashes, stats = {}, {}, {}
R = 44100

def sha(data):
    return hashlib.sha256(data).hexdigest()

@lru_cache(None)
def sample(key):
    ref = samples[key] = refs[key]
    raw = next(b.read(ref['file']) for b in banks if ref['file'] in b.namelist())
    assert sha(raw) == ref['sha256']
    x, rate = sf.read(io.BytesIO(raw), always_2d=True)
    x = signal.resample_poly(x.mean(axis=1), R, rate)
    return x[np.argmax(abs(x) > .04*abs(x).max()):]

class Layer:
    def __init__(self, seconds, seed, v):
        self.x = np.zeros((round(seconds*R), 2))
        self.rng = np.random.default_rng(seed)
        self.pitch = [1, .93, 1.065][v]

    def add(self, at, y, gain, pan=0):
        i = round(R*(at+.005))
        y = y[:len(self.x)-i]
        t = np.arange(len(y))/R
        edge = np.minimum(1,t/.001)*np.minimum(1,t[::-1]/.024)
        y = y*edge*gain/max(.001,abs(y).max())
        self.x[i:i+len(y)] += y[:,None]*np.sqrt([1-pan,1+pan])

    def hit(self, at, key, gain=1, rate=1, length=.22, reverse=False):
        x = sample(key)
        y = np.interp(np.arange(0,min(len(x)-1,length*R*rate*self.pitch),rate*self.pitch),np.arange(len(x)),x)
        self.add(at,y[::-1] if reverse else y,gain,self.rng.uniform(-.22,.22))

    def ring(self, at, hz, gain, decay=.08, glide=0):
        t = np.arange(round(R*decay*6))/R
        phase = 2*np.pi*hz*self.pitch*(t+glide*.04*(1-np.exp(-25*t)))
        self.add(at,np.sin(phase)*np.exp(-t/decay),gain,self.rng.uniform(-.32,.32))

    def air(self, at, length, gain, rise=False):
        t = np.arange(round(length*R))/R
        y = signal.sosfilt(signal.butter(2,[180,4100],fs=R,btype='bandpass',output='sos'),self.rng.normal(size=len(t)))
        y *= np.exp(-5*t/length)
        self.add(at,y[::-1] if rise else y,gain)

def render(name, duration, v):
    m = Layer(duration,int(sha((name+str(v)).encode())[:8],16),v)
    hit, ring = m.hit, m.ring
    step = 'footstep0'+str(v)
    wood = 'LogDrumLo_MedM_v3_rr1_Sum'
    delay = m.rng.uniform(.058,.083)
    if name in ('board','bench','buy'):
        hit(0,'metalLatch',.78,1.24,.13)
        hit(.027,'handleCoins2',1,1.04,.27)
        ring(.033,1960,.19)
        ring(delay,2624,.17)
        if name == 'board':
            hit(.16,step,1.2,.82)
            ring(.16,81,.53,.065,1.9)
        elif name == 'bench':
            hit(.145,wood,1.2,1.2)
            hit(.19,'dropLeather',.74)
        else:
            hit(.136,'beltHandle1',.85)
    elif name == 'sell':
        hit(0,'beltHandle2',.7,.86)
        hit(delay,'handleCoins',1,1.22,.36)
        for j,hz in enumerate([3920,2624,1960]):
            ring(delay+j*.045,hz,.21)
    elif name in ('bell','merchant'):
        bell = name == 'bell'
        hit(0,'metalClick' if bell else wood,.84)
        hit(.014,'Triangle3-HitM_v1_rr1_Sum',.65,.64 if bell else .96,.46)
        for ratio in [1,2.13,3.04,4.76]:
            ring(.014,(610 if bell else 915)*ratio,.44/ratio,.145)
        if not bell:
            hit(.115,'bookClose',.6)
    elif name == 'deploy':
        m.air(0,.17,.6,True)
        hit(.025,step,.65)
        hit(.16,'footstep04',1,.76)
        ring(.16,92,.48,.072,1.2)
    elif name == 'reserve':
        hit(0,'dropLeather',1,.83)
        hit(delay,wood,.82,1.4)
        ring(delay,144,.25,.05)
    elif name in ('forge','fusion'):
        forge = name == 'forge'
        m.air(0,.105,.8,True)
        hit(0,'metalClick' if forge else 'glock_medium_G5',.7,1.34,.16,not forge)
        hit(.088,'Anvil_Hit1_v3_Sum' if forge else 'BDrumNewhit_v6_rr1_Sum',1.3,1,.56)
        ring(.088,107 if forge else 64,.64,.11,1.7)
        for j,hz in enumerate([1170,2730,3190] if forge else [294,440,588,882,1176]):
            ring(.09+j*(.012 if forge else .046),hz,.34/(1+j*.31),.15,-.08)
        if not forge:
            hit(.18,'BellTree_Stroke2_v1_Sum',.5,1.5,.72)
    elif name in ('equip','remove'):
        lock = name == 'equip'
        hit(0,'beltHandle1' if lock else 'metalLatch',.93,1.4)
        hit(delay,'metalClick' if lock else 'beltHandle2',1,.95)
        ring(delay,760 if lock else 369,.18,.036,.3)
    elif name == 'deny':
        for at,f in [(0,214),(delay,147)]:
            hit(at,wood,.77,f/168,.09)
            ring(at,f,.65,.031,.12)
    elif name.startswith(('shop','inn')):
        opening = name.endswith('in')
        hit(0,'metalLatch' if name.startswith('shop') else wood,.87)
        hit(.033,'doorOpen_1' if name.startswith('shop') else 'creak2',.65,1.56,.29,not opening)
        hit(.173,'beltHandle2' if opening else 'bookClose',.87)
        ring(.173,254 if opening else 132,.28,.043)
    else:
        direction, kind = name.split('-')
        up = direction == 'up'
        key, hz = dict(metal=('metalClick',1660),wood=(wood,275),glass=('glock_medium_C6',3120),
                       magic=('BellTree_Stroke2_v1_Sum',850),leather=('dropLeather',132),hero=(step,103))[kind]
        m.air(0,.102,.49,up)
        hit(.018 if up else 0,key,1,1.32 if up else .87,.15,up)
        ring(.024,hz,.29,.033,-.19 if up else .16)
        if kind == 'hero':
            hit(delay,'beltHandle1',.56,1.3,.11)
    x = m.x
    for lag,gain in [(841,.09),(1541,.05),(2477,.035)]:
        x[lag:] += x[:-lag,::-1]*gain
    x[-2205:] *= np.linspace(1,0,2205)[:,None]**2
    return x*min(.66/abs(x).max(),.066/np.sqrt((x*x).mean()))

for cue in json.loads(sys.argv[2]).values():
    for v,file in enumerate(cue['files']):
        key = Path(file).stem
        x = render(key[:-2],cue['duration'],v)
        wav,mp3 = [dest/(key+'.'+ext) for ext in ('wav','mp3')]
        sf.write(wav,x,R,subtype='PCM_24')
        subprocess.run([get_ffmpeg_exe(),'-loglevel','error','-i',str(wav),'-b:a','160k',str(mp3)],check=True)
        y,rate = sf.read(mp3)
        peak = 20*np.log10(abs(signal.resample_poly(y,4,1,axis=0)).max())
        assert rate == R and y.shape == x.shape and peak < -1 and abs(y[[0,-1]]).max() < .01, (key,peak,y[[0,-1]])
        assert abs(y[:2205]).max() > .01 and np.std(y) > .001 and abs(np.diff(y,axis=0)).max() < .95
        stats[key] = dict(duration=len(y)/R,dBTP=round(float(peak),2),bytes=mp3.stat().st_size)
        hashes[key] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
for name,data in [('sources',hashes),('conferencia',dict(samples=samples,mp3=stats))]:
    (dest/(name+'.json')).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
