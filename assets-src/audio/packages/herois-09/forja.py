"""Astra · S09. Instrumentos e exportação da S04; partituras originais por manifestação."""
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

    def bells(notes, rate=1, gap=.068):
        hit(0,'glock_medium_G5',.61,rate,.35)
        for i,hz in enumerate(notes):
            ring(i*gap,hz,.52,.13)
            ring(i*gap+.009,hz*2.01,.14,.074)

    def metal(count, pitch, delay, direction):
        for i in range(count):
            at = i*delay
            hit(at,'metalClick' if i%2 else 'metalPot3',.84-i*.055,pitch+direction*i,.085)
            ring(at,1090*(pitch+direction*i),.26,.042)

    def mist(length, hz, slide):
        air(0,length,.65,True)
        for ratio in [1,1.018,1.49]:
            ring(.01,hz*ratio,.52,length*.43,slide)

    def heart(rate):
        for at,k in [(0,1),(.142,.58)]:
            hit(at,drum,k,rate,.124)
            ring(at,75*rate,k,.064,.72)

    if name in ('bloom','sprout','bearPulse','humanForm'):
        notes = dict(bloom=[294,440,587,880],sprout=[587,880],bearPulse=[147,220],humanForm=[880,587,440,294])[name]
        if name=='bearPulse': heart(1.2)
        for i,hz in enumerate(notes):
            at=i*(.08+dt*.5)
            hit(at,wood,.62,hz/260,.089)
            ring(at,hz,.65,.093,-.35)
            for j in range(5): air(at+j*.013,.054,.21,True)
        air(0,duration*.55,.32,True)
    elif name in ('bearForm','catForm','catLeap','bearStrike','rakeBite'):
        pitch = dict(bearForm=.52,catForm=1.32,catLeap=1.9,bearStrike=.74,rakeBite=1.16)[name]
        hit(0,'dropLeather',.76,pitch)
        mist(duration*.42,166*pitch,1.82)
        if name=='bearForm': hit(.17,drum,1,.77,.48)
        if name in ('bearStrike','rakeBite'):
            hit(.006,'chop',1,pitch)
            for j in range(3): hit(j*dt,'knifeSlice',.42,pitch+j*.17,.12)
        if name=='catForm': hit(.13,'creak2',.46,2.1)
    elif name=='prayer':
        bells([392,494,587,784,988],1,.084)
        mist(.28,392,-.17)
        hit(.29,'glock_medium_C6',.39,1.12,.53)
    elif name=='holyFlight': mist(.18,587,-.73); hit(0,'drawKnife2',.33,1.6)
    elif name=='holyTouch': bells([784,1175],1.5); hit(0,wood,.62,1.9)
    elif name in ('wardAura','guardianAura','smiteAura','wardGift','guardianGift','guardianGuard'):
        pitch,notes = dict(wardAura=(.66,[196,294,392]),guardianAura=(.96,[330,494,660,988]),
            smiteAura=(1.37,[587,880,1175]),wardGift=(.76,[147,294]),guardianGift=(1.14,[440,554,660]),
            guardianGuard=(1.28,[392,784]))[name]
        hit(0,'Anvil_Hit1_v2_Sum',.47,pitch,.32)
        bells(notes,pitch,.071)
        if name=='wardGift': metal(3,.68,.062,-.08)
    elif name in ('shieldCast','shieldTurn','shieldClang','smiteFire','smiteSpark'):
        pitch = dict(shieldCast=.82,shieldTurn=1.29,shieldClang=.67,smiteFire=1.48,smiteSpark=1.83)[name]
        hit(0,'Anvil_Hit1_v2_Sum',.81,pitch)
        ring(0,550*pitch,.5,.11,-.42)
        if name=='smiteFire':
            for i in range(11): air(i*.018,.067,.48)
        elif name=='shieldClang': metal(2,.75,dt,.38)
        else:
            for i in range(3): air(i*.071,.135,.46,True)
    elif name=='aegisHum':
        # Periodic pad, 1.6 s between the two splice points.
        t=np.arange(len(m.x))/R
        for i in range(2):
            for n in [157,236,315,473,946]:
                m.x[:,i]+=np.sin(2*np.pi*n*t/1.6+m.rng.uniform(0,1))*157/n
        hit(0,'glock_medium_G5',.6,.46,.076)
        m.x[:2205]*=np.linspace(0,1,2205)[:,None]
    elif name.startswith('aegis'):
        if name=='aegisBlock': metal(2,.74,dt,.54); bells([740,370],.71)
        elif name=='aegisEnd': mist(.31,147,2); hit(0,'glock_medium_C6',.43,.5,.48,True)
        else:
            hit(0,drum,.67,.83)
            mist(.23,196,-.58)
            for i in range(4 if name=='aegisHigh' else 2):
                hit(.055+i*.092,'glock_medium_C6',.54,.46+i*.14,.41)
    elif name=='chainsOut': hit(0,'creak2',.64,1.4); metal(7,.72,.052,.12); air(0,.29,.5)
    elif name=='chainsLock': hit(0,'Anvil_Hit1_v2_Sum',1,1.14); metal(2,1,dt,-.36)
    elif name=='chainsIn': metal(6,1.48,.05,-.16); air(0,.23,.6,True)
    elif name=='chainsTaunt': metal(2,.66,.057,.16); ring(0,163,.78,.12,1.3)
    elif name=='bloodHunt': heart(.98); hit(.04,'drawKnife2',.52,.64,.34,True)
    elif name=='bloodDash': hit(0,'knifeSlice',.63,1.52); air(0,.17,.83,True)
    elif name=='bloodClaw': hit(0,'chop'); hit(dt,'knifeSlice',.82,.7); ring(.01,118,.64,.065,2)
    elif name=='bloodPrize': heart(1.37); mist(.21,247,-.61)
    elif name=='lifeDraw':
        hit(0,'creak2',.48,.72)
        for i in range(8): ring(i*.046,460-i*49,.61,.051,1.27)
        air(0,.33,.73,True)
    elif name=='lifeBack': hit(.08,wood,.76,.69); mist(.13,104,-.58); air(0,.24,.41)
    elif name=='graveCut': hit(0,'knifeSlice',.9,.74); mist(.13,196,1.66)
    elif name=='graveRaise':
        hit(0,drum,.71,.66,.53)
        mist(.37,123,-.55)
        for i in range(8):
            at=.09+i*.081
            hit(at,wood,.76,1.16+i*.19,.08)
            hit(at+dt,'beltHandle1',.37,1.52,.05)
        ring(.48,369,.32,.16)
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
        if key.startswith('aegisHum'):
            stats[key].update(loopStart=.1,loopEnd=1.7,seam=float(abs(y[4410]-y[74969]).max()))
        hashes[key] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
for name,data in [('sources',hashes),('conferencia',dict(samples=samples,mp3=stats))]:
    (dest/(name+'.json')).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
