"""Legião dos Caídos · impactos compostos offline."""
import hashlib, io, json, os, subprocess, sys, zipfile
from pathlib import Path
from functools import cache
import numpy as np
import soundfile as sf
from scipy import signal
from imageio_ffmpeg import get_ffmpeg_exe

R = 44100
out = Path(sys.argv[1])
out.mkdir()
raw = Path(os.environ['SFX_SOURCE'])/'amostras'
banks = [zipfile.ZipFile(p) for p in [Path(os.environ['SFX_VSCO']), *raw.glob('*.zip')]]
refs = json.loads((Path(__file__).parents[1]/'piloto-01/conferencia.json').read_text())['samples']
samples, hashes, stats = {}, {}, {}

def sha(data):
    return hashlib.sha256(data).hexdigest()

@cache
def src(name):
    ref = refs[name]
    path = ref['file']
    data = next((b.read(path) for b in banks if path in b.namelist()), None) or (raw/path).read_bytes()
    assert sha(data) == ref['sha256']
    samples[name] = dict(ref, license='CC0-1.0', author=(
        'Versilian Studios / Sam Gossner' if name in (bell, drum, gong) else
        'artisticdude' if name.startswith('swish') else 'Kenney'))
    x, rate = sf.read(io.BytesIO(data), always_2d=True)
    y = signal.resample_poly(x.mean(axis=1), R, rate)
    return y[np.argmax(abs(y) > .035*abs(y).max()):]

bell, drum, gong = 'glock_medium_G5', 'BDrumNewhit_v6_rr1_Sum', 'gongscrape_pp'

def render(k, d, v):
    rng = np.random.default_rng(int(sha((k+str(v)).encode())[:12],16))
    pitch = [1,.946,1.06][v]
    breath = ['swish_2','swish_4','swish_3'][v]
    n = round(d*R)
    t = np.arange(n)/R
    x = np.zeros((n,2))
    def add(y,g,at=0):
        i = round(at*R)
        y = y[:n-i]
        a = t[:len(y)]
        p = rng.uniform(-.4,.4)
        env = np.minimum(1,a/.002)*np.minimum(1,a[::-1]/.025)
        x[i:i+len(y)] += (env*g*y/max(abs(y).max(),.0001))[:,None]*np.sqrt([1-p,1+p])
    def hit(name,g,speed=1,at=0,reverse=False):
        a = src(name)
        y = np.interp(np.arange(0,len(a),speed*pitch),np.arange(len(a)),a)[:n-round(at*R)]
        add(y[::-1] if reverse else y,g,at)
    def note(f,g,decay,at=0,bend=0):
        phase = 2*np.pi*f*pitch*(t+bend*.07*(1-np.exp(-t/.07)))
        add(np.sin(phase+.17*np.sin(31*t))*np.exp(-t/decay),g,at)
    def air(lo,hi,g,env):
        sos = signal.butter(3,[lo,hi],fs=R,btype='bandpass',output='sos')
        add(signal.sosfilt(sos,rng.normal(size=n))*env,g)
    if k in ('legionOrder','legionSteel'):
        mass = k=='legionOrder'
        hit(drum,.9,.88)
        for i in range(36 if mass else 1):
            delay = rng.uniform(0,.065) if i else 0
            hit('metalClick',.58,rng.uniform(.48,1.4),delay)
            note(rng.uniform(390,1200),.16,.075,delay,-.08)
        hit('knifeSlice',.7,1.3)
    elif k in ('legionRise','legionFade'):
        fade = k=='legionFade'
        hit(gong,.56,.74,0,not fade)
        air(330,4500,.4,np.exp(-6*t))
        for i in range(9): note(rng.uniform(680,2500),.12,.09,i*.021,.6 if fade else -.48)
    elif k=='legionThrust':
        for i in range(5): hit(breath,.64,1.7+i*.17,i*.009)
        hit('knifeSlice',.55,1.7,.04)
    elif k=='legionCrush':
        hit(drum,1,.65)
        hit('metalClick',.75,.49)
        air(65,2200,1,np.exp(-13*t))
    else:
        for i in range(3 if k=='legionMarch' else 2):
            hit('footstep03',1,.69,i*.13)
            hit('metalClick',.48,.86,i*.13+.019)
        hit(breath,.67,.7)
    x *= (np.clip(t/.003,0,1)*np.clip(t[::-1]/.04,0,1))[:,None]
    return x*min(.63/abs(x).max(),.084/np.sqrt(np.mean(x*x)))

for k,cue in json.loads(sys.argv[2]).items():
    for v,file in enumerate(cue['files']):
        key = Path(file).stem
        x = render(k,cue['duration'],v)
        wav,mp3 = [out/(key+'.'+ext) for ext in ('wav','mp3')]
        sf.write(wav,x,R,subtype='PCM_24')
        subprocess.run([get_ffmpeg_exe(),'-loglevel','error','-i',str(wav),'-b:a','160k',str(mp3)],check=True)
        y,rate = sf.read(mp3)
        peak = 20*np.log10(abs(signal.resample_poly(y,4,1,axis=0)).max())
        active = np.flatnonzero(abs(y).max(axis=1)>.001)
        assert rate==R and y.shape==x.shape and peak < -1 and active[0]<R*.025
        stats[key] = dict(duration=len(y)/R,dBTP=round(float(peak),2),bytes=mp3.stat().st_size,
                          edge=float(abs(y[[0,-1]]).max()),lead=int(active[0]),tail=int(len(y)-1-active[-1]))
        if 'loopMargin' in cue:
            m = round(cue['loopMargin']*R)
            stats[key].update(loopStart=m/R,loopEnd=(len(y)-m)/R,seam=float(abs(y[m]-y[-m-1]).max()))
        hashes[key] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
for name,data in [('sources',hashes),('conferencia',dict(samples=samples,mp3=stats))]:
    (out/(name+'.json')).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
