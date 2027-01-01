"""GRI-270: original procedural effects. No samples."""
import sys, json, hashlib, subprocess
from pathlib import Path
import numpy as np
from scipy import signal
from imageio_ffmpeg import get_ffmpeg_exe
import soundfile as sf
R=44100
dest=Path(sys.argv[1]);dest.mkdir()
stats, hashes, samples = {}, {}, {}
def sha(data):return hashlib.sha256(data).hexdigest()

def render(name,duration,v):
    rng=np.random.default_rng(int(sha(name.encode())[:8],16)+v)
    t=np.arange(round(R*duration))/R
    u=t/duration
    def noise(low,high):
        return signal.sosfilt(signal.butter(2,[low,high],fs=R,btype='bandpass',output='sos'),rng.standard_normal(len(t)))
    def ring(freq,decay,slide=0):
        return np.cos(2*np.pi*t*(freq+slide*u)*(.97+.031*v))*np.exp(-decay*u)
    fire=noise(600,7000)*(.11+np.maximum(0,noise(45,100)*10)**3)
    if name=='solarSwing':x=noise(120,1250)*np.sin(np.pi*(u+.06))**2+.12*ring(425,3,-135)+.04*fire
    elif name=='solarContact':x=(noise(900,8100)+ring(206,2,-70)+.34*ring(2020,3)+.22*fire)*np.exp(-4*u)
    elif name=='solarHeat':x=fire+.28*noise(250,670)+.035*ring(670,2)
    elif name=='solarWings':x=(.1+u**2)*(noise(80,3500)+.35*ring(400,0,255)+.1*ring(1523,0,60))
    elif name=='solarStrike':x=ring(138,6,-54)+.3*ring(574,8)+.19*ring(1485,7)+noise(70,6100)*np.exp(-18*u)
    elif name=='solarWave':x=.4*ring(528,4)+.18*ring(1475,3)+noise(110,1900)*np.exp(-3*u)+.2*ring(120,4,-35)
    elif name=='solarSeal':x=noise(90,440)+.15*fire+.028*ring(270,1)
    elif name=='solarAsh':x=(.25*fire+.07*ring(2432,1,-150)+noise(1300,4900))*np.exp(-3*u)
    else:raise ValueError(name)
    x=np.column_stack([x,.95*x+.08*np.roll(x,275)])
    x*=np.minimum(1,np.maximum(0,t[:,None]-.006)*300)*np.minimum(1,(1-u[:,None])*8)**2
    return x*min(.57/abs(x).max(),.078/np.sqrt((x*x).mean()))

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
