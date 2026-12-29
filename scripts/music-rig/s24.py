"""Read the owner's library in place. Only write inside the new private take."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import numpy as np
import soundfile as sf
from orchestra import P, R, measure
from export import export

archive = Path(os.environ['MUSIC_V3'])
library = json.loads((archive/'library.json').read_text())
sources = {
    'grove': ('O Bosque dos Eternos', 'v3-03-o-bosque-dos-eternos',
              '9bdfe980854327ef12deeae1362b73ee820590bcc41f7573365a3c91c3e85fa3',
              '9c008e29a3c4063002e4ce2de3b65281f93dbc4046bcdb420b2232ea3fd52edb'),
    'snow': ('Pegadas na Neve', 'v3-27-pegadas-na-neve',
             '93069a55689a68ee175686f98ff0eb2d9395dd832e2452377810edd23a8e1b6c',
             '8aba58c298a041a8d4ee68fefd28026b56c2c5206c146676dbfc936f468b9f04'),
    'frostMarch': ('A Marcha do Rei das Geadas', 'v3-29-a-marcha-do-rei-das-geadas',
                   'daa0a3b9ee95ce7fb886f4f015c170fe028b8151063b30a1c46f7efbc2c60d4e',
                   '2493390a104d1a64327f6b30e7879236992838fce140a9833566ba63134e4afa'),
}

def render(key):
    master = P/f'{key}.wav'
    if key in sources:
        title, stem, digest, wav = sources[key]
        ref, = [r for r in library if r['titulo']==title and r['arquivo']==stem+'.mp3']
        data = (archive/'entrega'/ref['arquivo']).read_bytes()
        if len(data)!=ref['bytes'] or hashlib.sha256(data).hexdigest()!=digest or ref['sha256']!=digest:
            raise ValueError(stem)
        shutil.copyfile(archive/'masters'/(stem+'.wav'), master)
        if hashlib.sha256(master.read_bytes()).hexdigest()!=wav:
            raise ValueError(master)
    track = export(key, master, 0, P/'music')
    if key in sources:
        track['source'] = {k:ref[k] for k in ('arquivo','sha256','bytes','titulo')}
        track['markers'] = [0]
    else:
        track['markers'] = list(json.loads((P/'wrath.json').read_text()).values())
    parts = []
    for block in track['chunks']:
        audio, rate = sf.read(P/block['file'], dtype='float32')
        parts.append(audio[block['pad']:-block['pad']])
    x = np.concatenate(parts)
    assert len(x)==track['frames'] and all(a.any() for a in np.array_split(x,len(x)//4410))
    check = P/f'{key}-decoded.wav'
    sf.write(check,x,R,subtype='FLOAT')
    track['lufs'],track['range'],track['peak'] = measure(check)
    assert track['peak'] < 0
    joins = [float(abs(x[b['start']]-x[b['start']-1]).max()) for b in track['chunks']]
    print(key,len(x)/R,len(parts),measure(check),joins[0],max(joins),sum(b['bytes'] for b in track['chunks']))
    return track

tracks = {key:render(key) for key in (*sources,'wrath')}
(P/'ThemeBlocks.json').write_text(json.dumps(tracks,indent=2,ensure_ascii=False)+'\n')
