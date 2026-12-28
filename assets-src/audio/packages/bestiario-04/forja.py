"""Astra · bestiário 04. Entrada: catálogo do runtime e bancos CC0 conferidos na V1."""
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
    m = Layer(duration, int(sha((name+str(v)).encode())[:8], 16), v)
    hit, ring, air = m.hit, m.ring, m.air
    wood = 'LogDrumLo_MedM_v3_rr1_Sum'
    drum = 'BDrumNewhit_v6_rr1_Sum'
    dt = m.rng.uniform(.028,.048)

    def bone(at, rate=1):
        hit(at,wood,.86,rate*1.8,.079)
        hit(at+dt,'metalClick',.28,rate*1.25,.04)
        ring(at,710*rate,.25,.018,.17)

    def plate(at):
        hit(at,'Anvil_Hit1_v2_Sum',.67,.68,.29)
        hit(at+dt,'metalPot3',.55,.71,.17)

    def fluid(at, up, count, base):
        for i in range(count):
            f = i/max(1,count-1)
            t = at+f*(duration-at)*.72
            hz = base*(1+2*(f if up else 1-f))*m.rng.uniform(.9,1.1)
            ring(t,hz,.74,.028,-.71 if up else .92)
            air(t,.034,.19)

    def flame(at, length, low):
        air(at,length,.97)
        ring(at,low,.72,length*.23,1.5)
        for t in m.rng.uniform(0,length*.7,13):
            air(at+t,.018,.15)

    def ice(at, pitch):
        hit(at,'glock_medium_C6',.57,pitch,.32)
        for i in range(5):
            ring(at+i*dt*.61,m.rng.uniform(1900,4800)*pitch,.27,.063)

    def soul(at, hz, rise):
        for ratio in (1,1.024,1.498):
            ring(at,hz*ratio,.39,.124,-.62 if rise else 1.4)
        air(at,.22,.4,rise)

    if name.startswith('step'):
        hit(0,'footstep0'+str(v),.64,.68 if name in ('stepPlate','stepFlesh') else 1.15,.17)
        if name=='stepBone': bone(.012)
        elif name=='stepWood': bone(.01,1.43); hit(.03,'beltHandle1',.53)
        elif name=='stepPlate': plate(.01)
        elif name=='stepShade': hit(.02,'dropLeather',.43,1.52,.1)
        elif name=='stepIce': ice(.02,1.3)
        elif name=='stepFlesh': hit(.04,'dropLeather',.8,.6); air(.06,.25,.49)
        elif name=='stepGel': fluid(.01,True,4,108)
        elif name=='stepAsh': flame(.02,.23,56)
        else: raise ValueError(name)
    elif name=='boneSlam':
        hit(0,drum,1); bone(.012,.77); bone(.12,1.22)
    elif name=='plateWard':
        plate(0); soul(.04,410,True); ring(.15,820,.44,.16)
    elif name in ('boneBow','piercingShot'):
        heavy = name=='piercingShot'
        hit(0,wood,.66,2.1); air(.01,.31 if heavy else .16,.88)
        ring(.006,147 if heavy else 256,.73,.055,1.9)
        if heavy: ring(.045,1600,.28,.064,.77)
    elif name=='piercingHit':
        hit(0,'chop'); bone(.018,1.64); ring(.01,104,.75,.06)
    elif name=='shadeDash':
        hit(0,'drawKnife2',.54,1.64,.14); air(0,.15,1,True)
    elif name=='shadeHit':
        hit(0,'knifeSlice',1,.8); ring(.03,2260,.22,.083); air(0,.18,.6)
    elif name=='darkBolt':
        hit(0,wood,.53,.78); soul(0,189,False)
    elif name=='raiseBones':
        soul(0,207,True)
        for i in range(5): bone(.14+.091*i, .64+i*.19)
    elif name=='soulLink':
        hit(0,'creak2',.41,1.23); soul(0,337,True)
    elif name=='soulSip':
        hit(0,'beltHandle1',.35); air(0,.17,.83,True); ring(.04,177,.69,.06,-.78)
    elif name=='soulReturn':
        hit(0,'glock_medium_G5',.43,.63); soul(.02,493,True)
    elif name=='emberBolt':
        hit(0,'chop',.54,1.5); flame(0,.36,174)
    elif name=='pumpkinFuse':
        hit(0,wood,1,.76); flame(.07,.49,238); air(.16,.45,.5,True)
    elif name=='pumpkinBlast':
        hit(0,drum,1,.71,.62); flame(0,.76,70); bone(.16,.81)
    elif name=='iceCast':
        ice(0,1.12); air(0,.25,.7)
    elif name=='snowWarning':
        ice(0,.74); air(0,.77,.85,True); ice(.43,1.16)
    elif name=='snowBlast':
        hit(0,drum,.82); air(0,.75,1)
        for i in range(4): ice(i*.11,1.28-.18*i)
    elif name=='rotBite':
        hit(0,'chop',1,.71); fluid(.024,False,9,152)
    elif name.startswith('gel') or name=='fallGel':
        up,count,hz = dict(gelStrike=(True,4,195),gelHit=(False,5,173),
            gelCrit=(False,8,276),gelBloom=(True,8,89),gelSplit=(True,13,186),
            fallGel=(False,16,68))[name]
        hit(0,'dropLeather',.59,.83,.18)
        fluid(.006,up,count,hz)
        if name=='gelSplit':
            air(.14,.23,.85); fluid(.28,True,6,329)
        if name=='fallGel': air(.18,.53,.74); ring(.23,63,.66,.12,1.8)
        if name=='gelCrit': hit(0,'chop',.82)
    elif name in ('hellBolt','hellVolley','ashHit','fallAsh'):
        hz = dict(hellBolt=91,hellVolley=142,ashHit=124,fallAsh=48)[name]
        hit(0,'chop' if name=='ashHit' else drum,.72,hz/102,.23)
        flame(0,duration*.93,hz)
        if name=='fallAsh': soul(.16,119,False)
    elif name=='fallPlate':
        plate(0); bone(.15); plate(.31); hit(.42,drum,.54)
    elif name=='fallSpirit':
        bone(0); soul(.04,245,False); bone(.22,.86); bone(.41,.64)
    elif name=='fallFlesh':
        hit(0,'dropLeather',1,.58,.47); hit(.16,drum,.7,.88); fluid(.12,False,7,76)
    else: raise ValueError(name)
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
        active = np.flatnonzero(abs(y).max(axis=1)>.001)
        stats[key] = dict(duration=len(y)/R,dBTP=round(float(peak),2),bytes=mp3.stat().st_size,
                          onsetMs=round(float(active[0])*1000/R,2),tailMs=round(float(len(y)-1-active[-1])*1000/R,2))
        hashes[key] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
for name,data in [('sources',hashes),('conferencia',dict(samples=samples,mp3=stats))]:
    (dest/(name+'.json')).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
