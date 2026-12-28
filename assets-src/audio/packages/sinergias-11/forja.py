"""S11 · Astra — ferro, fôlego e almas. O catálogo fornece a duração."""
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
    if k.startswith('synergy'):
        line = dict(On=[294,440],Up=[392,523,784],Down=[440,294],Off=[294,147],
                    Swap=[330,220,440,554])[k[7:]]
        hit('metalClick',.9,1.2 if line[-1]>300 else .72)
        for i,f in enumerate(line):
            at = i*[.092,.081,.103][v]
            hit(bell,.42,f/784,at)
            note(f,.52,.139,at)
            note(f*[2,3,1.5][v],.18,.091,at+.018)
        if k=='synergyOff': hit('footstep03',.6,.66,.11)
    elif k=='feralThreat':
        env = (.56+.31*np.sin(2*np.pi*t/1.2)+.11*np.sin(2*np.pi*t/.4))
        air(72,335,1,env)
        air(370,970,.33,env[::-1])
        hit(breath,.4,.29,.19)
        for i in range(4): note(62+v*3,.28,.12,.06+i*.59,.54)
        # Crossfade the final guard into the first 100ms of the audible cycle.
        m = R//10
        w = np.linspace(0,np.pi/2,m)[:,None]
        x[m:2*m] = x[-m:]*np.cos(w)+x[m:2*m]*np.sin(w)
        x[:m] = x[-2*m:-m]
        x[-m:] = x[m:2*m]
    elif k in ('feralEnter','feralExit','sniperEscape'):
        attack = k=='feralEnter'
        dodge = k=='sniperEscape'
        hit(breath,1,1.33 if dodge else .54)
        air(810 if dodge else 85,6200 if dodge else 690,.86,np.exp(-7*t))
        if dodge: hit('footstep03',.55,1.4,.076)
        else:
            hit(drum,.85 if attack else .23,.76)
            note(81 if attack else 135,.64,.115,0,1.8 if attack else -.53)
    elif k.startswith('death'):
        count = {'deathMark':2,'deathSummon':5,'deathRebirth':3}[k]
        for i in range(count):
            hit('footstep03' if i%2 else 'metalClick',.8,rng.uniform(.52,1.6),i*(.042+v*.006))
        hit(gong,.45,.84)
        note(167,.41,.17,0,-.42)
        if k=='deathRebirth':
            air(180,2350,1,t*np.exp(-6*t))
            hit(breath,.53,.92,0,True)
            hit(drum,1,.85,.17)
            note(88,.86,.25,.17,1.3)
    elif k in ('holyMend','clericSouls','sorcererEcho'):
        holy = k=='holyMend'
        echo = k=='sorcererEcho'
        hit(bell if holy else gong,.5,1.07 if holy else .67)
        hit(breath,.37,.8,0,not holy)
        for i,r in enumerate([1,1.5,2,2.5] if holy else [1,1.012,1.5,2.01]):
            note((523 if holy else 349 if echo else 220)*r,.52/(1+i*.28),
                 .066 if echo else .24,i*(.069 if echo else .031),-.07 if holy else -.59)
        air(690,3100,.45,t*np.exp(-9*t))
    else:
        assert k=='incendiaryIgnite'
        hit('knifeSlice',.72,1.53)
        air(290,5400,1,np.exp(-14*t))
        for i in range(12+v): note(rng.uniform(900,3900),.21,.004,rng.uniform(.01,.26),1)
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
