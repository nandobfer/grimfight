"""Export only the five owner's V3 masters into a new private take."""
import hashlib
import json
import os
from pathlib import Path
import numpy as np
import soundfile as sf
from export import export
from loudness import measure

P = Path(os.environ["MUSIC_SOURCE"])
R = 44100

archive = Path(os.environ["MUSIC_V3"])
library = json.loads((archive/"library.json").read_text())
sources = {
    "sepulchre": ("O Sepulcro dos Reis", "v3-10-o-sepulcro-dos-reis", "5c9ff8374c2fd73012b8fd7631d625f29a34adc7fb51bf42c7bb3dd72446a987", "20099968ec4b761821e4ec1b61625e68f1760e73a58e17ac909643f924b1c37a"),
    "condemned": ("A Catedral dos Condenados", "v3-23-a-catedral-dos-condenados", "222e1b8ac7b6b9f188d61f91a365663af63699247ac5e912f98f5d4a1d7569f9", "3820450aedeecb1a87cdbc0009731c60566bc82318e997b05dbe76cd49aa29d7"),
    "nightLord": ("O Senhor da Noite", "v3-24-o-senhor-da-noite", "f7a2495645ab2d431f2008c3021f8577bd3f65bdc0911b7f48b7c4fcc0c2db34", "ade55c8ffc7d9de9cff376271bb19061a561256d2dedbf1a8d9e82bff0ef1752"),
    "drowned": ("O Cântico dos Afogados", "v3-39-o-cantico-dos-afogados", "121e9e838155038436290bc0cfda8aa7b102803733615fad998cd65a677a0da4", "0085ddc4fb19b7e22e69e9df3af75a309933208839f20610166362a340b3a928"),
    "awakening": ("Aquilo que Desperta", "05-aquilo-que-desperta", "a4ec7d6d5c19a7e56f92e5dfb550a7bb27743080e2b263a2835243f150e72fef", "be7514b5fbfc2706bcbd4e6df8c09e37e1f6e0e22b970f429b989b7642b07f95"),
}

def produce(key, title, stem, digest, master):
    ref, = [t for t in library if t["titulo"] == title and t["arquivo"] == stem+".mp3"]
    raw = (archive/"entrega"/ref["arquivo"]).read_bytes()
    path = archive/"masters"/(stem+".wav")
    if (len(raw) != ref["bytes"] or hashlib.sha256(raw).hexdigest() != digest or
            digest != ref["sha256"] or hashlib.sha256(path.read_bytes()).hexdigest() != master or
            abs(sf.info(path).duration*1000-ref["duracaoMs"]) > 1):
        raise ValueError(title)
    track = export(key, path, 0, P/"music")
    track["source"] = {k:ref[k] for k in ("arquivo","titulo","sha256","bytes","duracaoMs")}
    track["markers"] = [0]
    x = np.empty((track["frames"],2), dtype="float32")
    for b in track["chunks"]:
        data, rate = sf.read(P/b["file"], dtype="float32")
        x[b["start"]:b["start"]+b["frames"]] = data[b["pad"]:-b["pad"]]
    check = P/(key+"-decoded.wav")
    sf.write(check,x,R,subtype="FLOAT")
    track["lufs"],track["range"],track["peak"] = measure(check)
    joins = [float(abs(x[b["start"]]-x[b["start"]-1]).max()) for b in track["chunks"]]
    if track["peak"] >= 0 or any(not a.any() for a in np.array_split(x,len(x)//4410)):
        raise ValueError(key)
    print(key,len(track["chunks"]),len(x)/R,track["lufs"],track["range"],track["peak"],joins[0],max(joins),flush=True)
    return track

tracks = {key:produce(key,*source) for key,source in sources.items()}
(P/"S25Blocks.json").write_text(json.dumps(tracks,indent=2,ensure_ascii=False)+"\n")
