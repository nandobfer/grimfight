"""Private S22 take. Verify the delivery independently of the WAV used to encode."""
import os
import hashlib
import json
from pathlib import Path
import numpy as np
import soundfile as sf
from orchestra import P, R, measure
from export import export

archive = Path(os.environ['MUSIC_V3'])
library = json.loads((archive/'library.json').read_text())
sources = {
    'steel': ('Aço e Sangue', 'v3-12-aco-e-sangue', 9096610,
              'a8fcbc9997e404a9e2fae27b68fc4b9ed481bf59b9ff3e0b27526cd356b4bfad',
              '4ac9319f62e8e32c1e7a97e4695a585f7e689e8aaaca44135619b5f87955a277'),
    'lastStand': ('Até o Último Homem', 'v3-13-ate-o-ultimo-homem', 9064852,
                  '58df14a6ab2205c69444b3223ec61f600b697cf7bfc458e9e5be008bec13cb2d',
                  '88606f81f3fc1f3c64f7d49b973a26f3ef1e4b8e95c7bf8f0dd32f305d0768a9')
}
paths = {key: P/(key+'.wav') for key in ('before','tower','ascent','breath')}
for key,(title,name,size,digest,wav) in sources.items():
    entry, = [e for e in library if e['titulo']==title]
    if (entry['arquivo'],entry['bytes'],entry['sha256']) != (name+'.mp3',size,digest):
        raise ValueError(title)
    raw = (archive/'entrega'/entry['arquivo']).read_bytes()
    paths[key] = archive/'masters'/(name+'.wav')
    if len(raw)!=size or hashlib.sha256(raw).hexdigest()!=digest or hashlib.sha256(paths[key].read_bytes()).hexdigest()!=wav:
        raise ValueError(name)

tracks = {}
for key,path in paths.items():
    track = export(key,path,0,P/'music')
    signal = np.empty((track['frames'],2),'f')
    joins = []
    for block in track['chunks']:
        x,sr = sf.read(P/block['file'],dtype='float32')
        lo,n,pad = block['start'],block['frames'],block['pad']
        signal[lo:lo+n] = x[pad:pad+n]
        joins.append(lo)
    proof = P/(key+'-decoded.wav')
    sf.write(proof,signal,R,subtype='FLOAT')
    lufs,_,peak = measure(proof)
    silence = sum(abs(signal[i:i+4410]).max()<1e-5 for i in range(0,len(signal)-4409,4410))
    jumps = abs(signal[joins]-signal[np.array(joins)-1])
    if peak>=0 or not np.isfinite(signal).all(): raise ValueError(key)
    track.update(lufs=lufs,peak=peak)
    tracks[key]=track
    print(key,round(len(signal)/R,3),len(joins),sum(b['bytes'] for b in track['chunks']),
          lufs,peak,float(jumps[1:].max()),float(jumps[0].max()),int(silence),flush=True)
(P/'tower.json').write_text(json.dumps(tracks,indent=2)+'\n')
