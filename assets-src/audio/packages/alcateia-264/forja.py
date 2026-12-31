"""Silvano: synthetic animal voices, staff and leaf noise. No external samples."""
import hashlib,json,subprocess,sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal
from imageio_ffmpeg import get_ffmpeg_exe
R=44100
dest=Path(sys.argv[1]);dest.mkdir()
samples,hashes,stats={},{},{}
def sha(data):return hashlib.sha256(data).hexdigest()
def render(name,duration,v):
    rng=np.random.default_rng(264+v+sum(map(ord,name)))
    t=np.arange(round(R*duration))/R
    out=np.zeros_like(t)
    def voice(start,length,base,bend,grit,volume):
        u=np.clip((t-start)/length,0,1)
        freq=base*(.96+.04*v)*(1+bend*u+.08*np.sin(5*u)+grit*.1*np.sin(191*u))
        phi=np.cumsum(freq)*2*np.pi/R
        out[:]+=volume*np.sin(np.pi*u)**.65*(np.sin(phi+grit*np.sin(2.1*phi))+.36*np.sin(2*phi)+.2*np.sin(3*phi))
    def air(start,length,f,gain):
        u=np.clip((t-start)/length,0,1)
        out[:]+=gain*signal.sosfilt(signal.butter(2,[f/2,f*2],fs=R,btype='bandpass',output='sos'),rng.normal(size=len(t)))*np.sin(np.pi*u)**2
    air(0,.046,2200,.6)
    if name.endswith('Call'):
        voice(0,.13,196,-.6,.3,1);air(.03,.53,1300,.6)
        if name=='bearCall':voice(.16,.92,105,-.48,1.4,.8);air(.15,.87,300,2)
        if name=='wolfCall':voice(.12,.99,367,.36,.13,.65)
        if name=='ravenCall':
            for a in [.15,.57]:voice(a,.34,549,-.39,1.9,.6);air(a,.34,1750,.6)
    elif name=='packGrief':
        voice(0,1.12,267,-.75,1.1,.65);air(.12,1,420,2);voice(.45,.66,92,.4,1,.8)
    elif name=='wingDive':
        for a in [0,.14,.24]:air(a,.21,930,1.4)
        voice(.05,.4,1320,-.85,.1,.18)
    elif name=='natureShot':air(0,.36,1450,1);voice(.01,.32,530,1.35,.2,.19)
    else:
        f={'natureHit':178,'talons':442,'packBite':134,'packClaw':80}[name]
        voice(0,duration*.8,f,-.62,1.2,.95);air(0,duration,780,1.25)
        for a in [0,.035,.064]:air(a,.07,6*f,.95)
    x=np.stack([out,np.roll(out,23+v)],axis=1)
    x[:150]*=np.linspace(0,1,150)[:,None]
    x[-2205:]*=np.linspace(1,0,2205)[:,None]**2
    return x*min(.66/abs(x).max(),.076/np.sqrt((x*x).mean()))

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
