"""S23: write only to the exclusive take directory created by rig.ts."""
import hashlib
import json
import os
from pathlib import Path
import numpy as np
import soundfile as sf
from export import export
from orchestra import P, R, measure

archive = Path(os.environ['MUSIC_V3'])
name = 'v3-11-passos-na-escuridao'
ref = next(t for t in json.loads((archive/'library.json').read_text())
           if t['titulo']=='Passos na Escuridão' and t['arquivo']==name+'.mp3')
raw = (archive/'entrega'/ref['arquivo']).read_bytes()
assert len(raw)==ref['bytes'] and hashlib.sha256(raw).hexdigest()==ref['sha256']=='7c1f7b2d3f0216011a4a9419a9a1c1ea19f836ce3b72b6653093c9cd3b64e13c'
tracks = {}
for key in ('flight','king','steps'):
    path = archive/'masters'/(name+'.wav') if key=='steps' else P/(key+'.wav')
    if key=='steps':
        assert hashlib.sha256(path.read_bytes()).hexdigest()=='cc931dd852a3c15d03812aca924229ab1af6c8a15a00affbb35cf3266b27cb94'
    track = tracks[key] = export(key,path,0,P/'music')
    track['markers'] = [0] if key=='steps' else list(json.loads((P/(key+'.json')).read_text()).values())
    if key=='steps':
        track['source'] = {k:ref[k] for k in ('arquivo','sha256','bytes','titulo')}
    parts = []
    for block in track['chunks']:
        audio,rate = sf.read(P/block['file'],dtype='float32')
        parts.append(audio[block['pad']:-block['pad']])
    x=np.concatenate(parts)
    assert len(x)==track['frames'] and all(a.any() for a in np.array_split(x,len(x)//4410))
    check=P/(key+'-decoded.wav')
    sf.write(check,x,R,subtype='FLOAT')
    track['lufs'],track['range'],track['peak']=measure(check)
    assert track['peak'] < 0
    joins=[float(abs(x[b['start']]-x[b['start']-1]).max()) for b in track['chunks']]
    print(key,len(x)/R,measure(check),joins[0],max(joins),sum(b['bytes'] for b in track['chunks']))
(P/'AdventureBlocks.json').write_text(json.dumps(tracks,indent=2,ensure_ascii=False)+'\n')
