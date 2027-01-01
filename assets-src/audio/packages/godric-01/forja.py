"""Grim Fight / Astra, CC0-1.0. Original modal bell and synthetic vowel, no samples."""
import hashlib, json, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from imageio_ffmpeg import get_ffmpeg_exe

out = Path(sys.argv[1])
out.mkdir()
cue = json.loads(sys.argv[2])["divineFervor"]
rate = 44100
t = np.arange(round(cue["duration"] * rate)) / rate
hashes, measurements = {}, {}
for file, fundamental in zip(cue["files"], [119, 113, 126], strict=True):
    name = Path(file).stem
    phase = 2*np.pi*fundamental*t
    bell = sum(gain*np.exp(-decay*t)*np.sin(ratio*phase)
               for ratio, gain, decay in [(1,.62,3),(2,1,3.8),(2.39,.39,5),
                                          (3.02,.24,6),(4.14,.31,7),(6.73,.2,14),(13.7,.11,50)])
    stereo = []
    for side in [-1,1]:
        voice = sum(np.sin(k*(phase*(2+side*.009)+.08*np.sin(31*t)))
                    * (.38*np.exp(-((k*2*fundamental-630)/225)**2)
                       + .16*np.exp(-((k*2*fundamental-1150)/210)**2))
                    for k in range(1,9))
        stereo.append(bell+voice*(1-np.exp(-8*t))**4*np.exp(-2.6*np.maximum(0,t-.32)))
    x = np.array(stereo).T * (np.minimum(1,t/.002)*np.minimum(1,t[::-1]/.22))[:,None]
    wav, mp3 = (out/f"{name}.{ext}" for ext in ["wav","mp3"])
    sf.write(wav, x*.76/abs(x).max(), rate, subtype="PCM_24")
    subprocess.run([get_ffmpeg_exe(),"-loglevel","error","-i",wav,"-b:a","192k",mp3],check=True)
    hashes[name] = {p.suffix[1:]:hashlib.sha256(p.read_bytes()).hexdigest() for p in [wav,mp3]}
    y, _ = sf.read(mp3)
    measurements[name] = dict(duration=cue["duration"], fundamental=fundamental,
        dBTP=20*np.log10(abs(resample_poly(y,4,1,axis=0)).max()), edge=abs(y[[0,-1]]).max())
for key, data in [("sources",hashes),("conferencia",dict(author="Grim Fight / Astra",license="CC0-1.0",
                   synthesis="forja.py",samples={},mp3=measurements))]:
    (out/f"{key}.json").write_text(json.dumps(data,indent=2)+"\n")
