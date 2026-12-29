"""Only the private take receives audio. Read the owner's archive in place."""
import hashlib
import json
import os
import shutil
from pathlib import Path
import numpy as np
import soundfile as sf
from orchestra import P, R, measure
from export import export

archive = Path(os.environ['MUSIC_V3'])
library = json.loads((archive/'library.json').read_text())
reuse = {
    'mages': ('Onde Dormem os Magos','v3-05-onde-dormem-os-magos',
              '9fc90bd92af7f5dc04a17ef795955192fb67e80482a0d705f7cd0b882e68a833',
              'cb304485d7f559eff759fb1197460cc020315a502b7e7838bab242bb3c394e20'),
    'depths': ('Onde a Luz Não Alcança','v3-09-onde-a-luz-nao-alcanca',
               'f5499559d7ddf5434045a33debb1992e3b3bdd6c6c84b588de69c88702a5bcef',
               'c466b7a44d50a3d50016fbce92e720e158ed2ceffee490e31ee8a3cb3ecb461e'),
    'dragon': ('A Ira do Dragão Ancião','07-a-ira-do-dragao-anciao',
              '8e0e5d372e21d3939813ff937e31a086f5d4702239a329c4617d70d3308de00c',
              '2cfc69fef1e5a9e79e80ff55170e0c38fce68aae5042569abd2d541394364ea2')
}

def produce(key):
    path = P/(key+'.wav')
    if key in reuse:
        title, name, digest, master = reuse[key]
        ref, = [r for r in library if r['titulo']==title and r['arquivo']==name+'.mp3']
        raw = (archive/'entrega'/ref['arquivo']).read_bytes()
        assert len(raw)==ref['bytes'] and hashlib.sha256(raw).hexdigest()==ref['sha256']==digest
        original = archive/'masters'/(name+'.wav')
        assert hashlib.sha256(original.read_bytes()).hexdigest()==master
        shutil.copyfile(original,path)
    track = export(key,path,0,P/'music')
    if key in reuse:
        track['source'] = {k:ref[k] for k in ('titulo','arquivo','bytes','sha256','duracaoMs')}
        track['markers'] = [0]
    else:
        track['markers'] = list(json.loads((P/(key+'.json')).read_text()).values())
    x = np.concatenate([sf.read(P/b['file'],dtype='float32')[0][b['pad']:-b['pad']] for b in track['chunks']])
    assert len(x)==track['frames'] and all(a.any() for a in np.array_split(x,len(x)//4410))
    check = P/(key+'-decoded.wav')
    sf.write(check,x,R,subtype='FLOAT')
    track['lufs'],track['range'],track['peak'] = measure(check)
    assert track['peak'] < 0
    joins = [float(abs(x[b['start']]-x[b['start']-1]).max()) for b in track['chunks']]
    print(key,len(x)/R,measure(check),joins[0],max(joins),sum(b['bytes'] for b in track['chunks']))
    return track

tracks = {k:produce(k) for k in ('throne','lord','angel',*reuse)}
(P/'S26Blocks.json').write_text(json.dumps(tracks,ensure_ascii=False,indent=2)+'\n')
