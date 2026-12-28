"""Astra · S10. Camadas de percussão, ar, ressonadores e órbitas periódicas."""
import hashlib, io, json, os, subprocess, sys, zipfile
from functools import cache
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal
from imageio_ffmpeg import get_ffmpeg_exe

R = 44100
out = Path(sys.argv[1])
out.mkdir()
refs = json.loads((Path(__file__).parents[1]/'piloto-01/conferencia.json').read_text())['samples']
banks = [zipfile.ZipFile(Path(os.environ['SFX_SOURCE'])/'amostras/RPGsounds_Kenney.zip'),
         zipfile.ZipFile(os.environ['SFX_VSCO'])]
samples, stats, hashes = {}, {}, {}
wood, bell, drum = 'LogDrumLo_MedM_v3_rr1_Sum', 'glock_medium_C6', 'BDrumNewhit_v6_rr1_Sum'

def sha(data):
    return hashlib.sha256(data).hexdigest()

@cache
def sample(name):
    s = samples[name] = refs[name]
    data = next(b.read(s['file']) for b in banks if s['file'] in b.namelist())
    assert sha(data)==s['sha256']
    s.update(author='Kenney' if s['file'].startswith('OGG/') else 'Versilian Studios',license='CC0-1.0')
    y,r = sf.read(io.BytesIO(data), always_2d=True)
    y = signal.resample_poly(y.mean(axis=1),R,r)
    return y[np.argmax(abs(y)>.04*abs(y).max()):]

def compose(k, cue, v):
    rng = np.random.default_rng(int(sha((k+str(v)).encode())[:12],16))
    n = round(R*cue['duration'])
    x = np.zeros((n,2))
    pitch = [1,.957,1.052][v]
    dt = rng.uniform(.027,.042)
    def mix(at,y,g):
        i = round(R*(at+.016))
        y = y[:n-i]
        t = np.arange(len(y))/R
        pan = rng.uniform(-.29,.29)
        env = np.minimum(1,t/.002)*np.minimum(1,t[::-1]/.025)
        x[i:i+len(y)] += (g*y*env/max(.001,abs(y).max()))[:,None]*np.sqrt([1-pan,1+pan])
    def hit(at,name,g,rate=1,length=.26):
        a = sample(name)
        y = np.interp(np.arange(0,len(a)-1,abs(rate)*pitch)[:round(R*length)],np.arange(len(a)),a)
        mix(at,y if rate>0 else y[::-1],g)
    def note(at,hz,g,decay=.08,bend=0):
        t = np.arange(round(6*decay*R))/R
        mix(at,np.sin(2*np.pi*hz*pitch*(t+.047*bend*(1-np.exp(-t/.047))))*np.exp(-t/decay),g)
    def air(at,d,g,cut=3300,rise=False):
        t = np.arange(round(d*R))/R
        y = signal.sosfilt(signal.butter(2,[110,cut],fs=R,btype='bandpass',output='sos'),rng.normal(size=t.size))*np.exp(-4*t/d)
        mix(at,y[::-1] if rise else y,g)
    def stars(base,seq,pace):
        for i,r in enumerate(seq):
            hit(i*pace,bell,.46/(1+i*.22),base*r,.34)
            note(i*pace,1046*base*r*1.007,.18,.087)

    if cue['mode']=='persistent':
        # Overlap equal-power tails, then add guard samples for the MP3 decoder.
        hz,cut,count = dict(flowBeam=(146,1800,12),massPull=(83,540,6),massHole=(54,940,9))[k]
        t = np.arange(n)/R
        for j,r in enumerate([1,1.014,1.5,2.01,3.005]):
            phase = hz*r*pitch*(t+.0017*np.sin((5+j)*t))
            mix(0,np.sin(2*np.pi*phase)*(.75+.2*np.cos(t*(4+j))),.43/(1+j*.4))
        for at in np.linspace(0,cue['duration']-.28,count):
            air(at,.27,.22,cut,True)
            hit(at,bell if k=='flowBeam' else drum,.16,rng.uniform(-1.1,-.54),.21)
        a = R//10
        w = np.linspace(0,np.pi/2,2*a)[:,None]
        cross = x[-2*a:]*np.cos(w)+x[:2*a]*np.sin(w)
        body = np.concatenate([cross[a:],x[2*a:-2*a],cross[:a]])
        x = np.concatenate([body[-a:],body,body[:a]])
        x[:882] *= np.linspace(0,1,882)[:,None]
    elif k.startswith('die'):
        face = int(k[-1])
        for i,at in enumerate([0,dt,dt*1.8,.118,.165]):
            hit(at,wood,.7 if i<4 else 1.1,rng.uniform(1.65,2.48),.052)
            hit(at+.006,'metalClick',.27,1.4,.036)
        for j,r in enumerate([1,1.125,1.2,1.5,1.8,2][:face]):
            note(.166+j*.041,325*r,.48,.033)
        if face==6:
            hit(.17,'Anvil_Hit1_v2_Sum',.58,1.3)
            hit(.31,bell,.61,1.5,.46)
    elif k.startswith('loot'):
        rank = ['lootPart','lootFull','lootRelic'].index(k)
        hit(0,'beltHandle1',.66); hit(dt,'metalPot3',.55,1.5)
        stars(.52,[1,1.5,2,3][:rank+2],.093)
        if rank: note(.21,392,.35,.17)
        if rank==2: hit(.24,drum,.6,.85,.6); note(.29,392,.42,.19)
    elif k.startswith('psi'):
        hit(0,dict(psiThrow='knifeSlice',psiCut='chop',psiShield='drawKnife2')[k],.87,1.31)
        f = dict(psiThrow=940,psiCut=573,psiShield=1175)[k]
        for r in [1,1.032,2.47]:
            note(dt,f*r,.28,.075,-.67 if k!='psiCut' else .74)
        if k=='psiShield': stars(.88,[1,1.5],.092)
        else: air(0,.19,.6,5400,k=='psiThrow')
    elif k.startswith('sky'):
        base,seq = dict(skyArcher=(.75,[1,1.5]),skyDragon=(.38,[2,1.5,1]),skyCup=(.63,[1,1.2,1.5]),
                        skyCharge=(1.2,[1,1.25]),skyShot=(1,[1.5,1]),skyHit=(.84,[1,2,2.42]),
                        skyWard=(.31,[1,2]),skyWave=(.5,[1,1.5,2,2.4]))[k]
        stars(base,seq,.126 if k=='skyWave' else dt)
        if k in ('skyWard','skyHit','skyDragon'): hit(0,wood,.79,base*1.45); note(.01,134,.44)
        else: air(0,cue['duration']*.66,.55,3900,k=='skyCharge')
    elif k.startswith('mass'):
        f = dict(massArrow=193,massHit=112,massMark=350,massStart=99,massFlight=122,massCollapse=53,massBreak=213)[k]
        rise = k in ('massStart','massMark')
        hit(0,wood if f>140 else drum,.83,-1.3 if rise else .84,.4)
        note(0,f,.94,cue['duration']*.19,-.8 if rise else 2.2)
        air(0,cue['duration']*.76,.72,1350,rise)
        if k=='massCollapse': hit(.047,'metalPot3',.43,.35,.62); note(.06,88,.83,.22,1)
        if k=='massBreak': stars(.41,[2,1.5,1],dt)
    elif k.startswith('flow'):
        f = dict(flowStart=146,flowPulse=293,flowCut=110)[k]
        hit(0,'glock_medium_G5',.5,f/560)
        air(0,.22,.52,2100,k=='flowStart')
        for r in (1,1.5,2.01): note(dt,f*r,.46,.076,-.66 if k=='flowStart' else .94)
    else:
        hit(0,wood,.34,1.5)
        if k in ('fateWater','fateDrill','fateChain','fateIgnite'): stars(.56,[1,1.2],dt)
        if k in ('fateWater','fateDrop','fateOrb','fateSplash'):
            count = dict(fateWater=11,fateDrop=4,fateOrb=6,fateSplash=18)[k]
            for i in range(count):
                note(i*.027,rng.uniform(260,730),.58,.024,-.76)
                air(i*.027,.063,.25)
        elif k in ('fateDrill','fateStone'):
            if k=='fateDrill': air(.16,.64,.61,780)
            for i in range(13 if k=='fateDrill' else 3):
                hit(i*dt,'chop',.65,rng.uniform(.55,1.2),.076)
                note(i*dt,103,.43,.029,1.2)
        elif k=='fateChain':
            air(.12,.69,.64,4500)
            for i in range(7): air(i*dt,.11,.86,8300); note(i*dt,760,.4,.028,2)
            hit(.04,'Anvil_Hit1_v2_Sum',.58,.68)
        elif k=='fateIgnite': air(0,.4,.7,3100,True); note(.02,420,.46,.14,-.89)
        elif k=='fateBlast':
            hit(0,drum,1,.62,.84); air(0,1,.91,2700); note(0,68,.92,.23,3.4)
            for i in range(13): hit(.04+i*.048,'chop',.19,rng.uniform(.65,1.7),.065)
        else: raise ValueError(k)
    x[-1764:] *= np.linspace(1,0,1764)[:,None]**2
    return x*min(.63/abs(x).max(),.067/np.sqrt((x*x).mean()))

for key,cue in json.loads(sys.argv[2]).items():
    for v,file in enumerate(cue['files']):
        name = Path(file).stem
        x = compose(key,cue,v)
        wav,mp3 = [out/(name+'.'+ext) for ext in ('wav','mp3')]
        sf.write(wav,x,R,subtype='PCM_24')
        subprocess.run([get_ffmpeg_exe(),'-loglevel','error','-i',str(wav),'-b:a','160k',str(mp3)],check=True)
        y,rate = sf.read(mp3)
        peak = 20*np.log10(abs(signal.resample_poly(y,4,1,axis=0)).max())
        active = np.flatnonzero(abs(y).max(axis=1)>.001)
        assert rate==R and x.shape==y.shape and peak<-1 and abs(y[[0,-1]]).max()<.01, (name,peak,y[[0,-1]])
        assert active[0]<.03*R and len(y)-active[-1]<.3*R, (name,active[0],len(y)-active[-1])
        stats[name] = dict(duration=len(y)/R,dBTP=round(float(peak),2),bytes=mp3.stat().st_size,
                           onsetMs=round(float(active[0])*1000/R,2),tailMs=round(float(len(y)-active[-1])*1000/R,2))
        if cue['mode']=='persistent':
            stats[name].update(loopStart=.1,loopEnd=len(y)/R-.1,seam=float(abs(y[R//10]-y[-R//10-1]).max()))
        hashes[name] = {p.suffix[1:]:sha(p.read_bytes()) for p in (wav,mp3)}
for name,data in [('sources',hashes),('conferencia',dict(samples=samples,mp3=stats))]:
    (out/(name+'.json')).write_text(json.dumps(data,indent=2,sort_keys=True)+'\n')
