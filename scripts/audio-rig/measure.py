import os, sys, json, hashlib, zipfile
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

root = Path(os.environ["SFX_SOURCE"])
strict = "--strict" in sys.argv[3:]
refs = json.loads((Path(sys.argv[1]) / "conferencia.json").read_text())
samples = root / "amostras"
banks = [zipfile.ZipFile(p) for p in [Path(os.environ["SFX_VSCO"]), *samples.glob("*.zip")]]
for entry in refs["samples"].values():
    if strict and (entry.get("license") != "CC0-1.0" or not entry.get("author")):
        raise ValueError("Missing CC0 provenance")
    name = entry["file"]
    data = next((b.read(name) for b in banks if name in b.namelist()), None)
    if hashlib.sha256(data or (samples / name).read_bytes()).hexdigest() != entry["sha256"]:
        raise ValueError(name)
files = sorted(Path(sys.argv[2]).glob("*.mp3"))
# The pilot also measured two listening reels outside the runtime inventory.
expected = set(json.loads((Path(sys.argv[1]) / "sources.json").read_text()))
if expected != {file.stem for file in files} or not expected.issubset(refs["mp3"]):
    raise ValueError("MP3 inventory")
for file in files:
    ref = refs["mp3"][file.stem]
    x, rate = sf.read(file)
    if "loopStart" in ref:
        a,b = (round(rate*ref[k]) for k in ("loopStart","loopEnd"))
        seam = abs(x[a]-x[b-1]).max()
        if abs(seam-ref["seam"])>.000001 or seam>np.percentile(abs(np.diff(x[a:b],axis=0)),99.99):
            raise ValueError(("loop seam", file, seam))
    master = file.with_suffix(".wav")
    y, hz = sf.read(master)
    if hz != rate or sf.info(master).subtype != "PCM_24" or y.shape != x.shape or abs(y[[0,-1]]).max() >= .0001:
        raise ValueError(master)
    if abs(x[[0,-1]]).max() > .01:
        if strict:
            raise ValueError(file)
        print("MP3 edge (original preserved):", file.name, abs(x[[0,-1]]).max())
    if Path(sys.argv[1]).name == "progressao-20":
        active = np.flatnonzero(abs(x).max(axis=1) > .001)
        if not active.size or active[0] > .03*rate or len(x)-active[-1] > .3*rate:
            raise ValueError(f"Excess silence: {file}")
    peak = 20*np.log10(abs(resample_poly(x,4,1,axis=0)).max())
    if (rate != 44100 or x.shape != (round(rate*ref["duration"]), 2) or
        not np.isfinite(x).all() or np.std(x) < .001 or
        peak > -.95 or abs(peak-ref["dBTP"]) > .02):
        raise ValueError((file,peak))
