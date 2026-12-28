"""Export independent MP3 blocks with decoder handles on both edges."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf


def export(name, path, loop, folder):
    signal, rate = sf.read(path, dtype="float32", always_2d=True)
    if rate != 44100 or signal.shape[1] != 2 or not np.isfinite(signal).all():
        raise ValueError(path)
    folder.mkdir(parents=True, exist_ok=True)
    edges = sorted({0, loop, len(signal), *range(4*rate, len(signal), 8*rate)})
    # Keep the loop sample exact. Share the next span equally when the
    # regular cut would leave less than one opening block to fetch ahead.
    if loop:
        i = edges.index(loop)
        if i + 2 < len(edges) and edges[i+1] - loop < 4*rate:
            edges[i+1] = (loop + edges[i+2]) // 2
    chunks = []
    for index, (lo, hi) in enumerate(zip(edges, edges[1:])):
        dest = folder / f"{name}-{index:02}.mp3"
        # Decode and discard handles to avoid encoder transients at joins.
        pad = 11520
        audio = signal[np.arange(lo-pad, hi+pad) % len(signal)]
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-y",
                        "-f", "f32le", "-ar", str(rate), "-ac", "2", "-i", "-",
                        "-b:a", "192k", str(dest)], input=audio.astype("<f").tobytes(), check=True)
        decoded, sr = sf.read(dest, dtype="float32")
        if sr != rate or decoded.shape != audio.shape or not np.isfinite(decoded).all() or abs(decoded).max() >= 1:
            raise ValueError(dest)
        raw = dest.read_bytes()
        chunks.append(dict(file="music/"+dest.name, bytes=len(raw), hash=hashlib.sha256(raw).hexdigest(),
                           start=lo, frames=hi-lo, pad=pad))
    return dict(rate=rate, frames=len(signal), loop=loop, chunks=chunks,
                master=hashlib.sha256(path.read_bytes()).hexdigest())


if __name__ == "__main__":
    source, out = map(Path, sys.argv[1:])
    tracks = dict(grimfight=export("grimfight", source/"grimfight.wav", 864733, out),
                  gathering=export("gathering", source/"gathering.wav", 0, out))
    (out.parent/"blocks.json").write_text(json.dumps(tracks, indent=2)+"\n")
