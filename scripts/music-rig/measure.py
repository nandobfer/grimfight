"""Conferência offline da matriz e das cópias de escuta do Music Rig."""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly


def inspect(folder):
    take = json.loads((folder / "take.json").read_text())
    start = take["sections"]["Oath"]
    end = take["frames"]
    if not 0 < start < end:
        raise ValueError("Loop fora da matriz")
    measurements = {}
    for name in ("grimfight.wav", "tema.mp3", "emenda.mp3"):
        path = folder / name
        digest, (lufs, lra, peak), frames = take["files"][name]
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError(f"Hash divergente: {name}")
        with sf.SoundFile(path) as audio:
            expected = {"grimfight.wav": end, "tema.mp3": end + 12 * 44100,
                        "emenda.mp3": 22 * 44100}[name]
            if (audio.channels, audio.samplerate, len(audio)) != (2, 44100, expected) or frames != expected:
                raise ValueError(f"Formato ou duração divergente: {name}")
            maximum = 0
            for block in audio.blocks(blocksize=44100, overlap=64, dtype="float32"):
                if not np.isfinite(block).all() or not block.any():
                    raise ValueError(f"Sinal inválido: {name}")
                maximum = max(maximum, float(np.abs(resample_poly(block, 4, 1, axis=0)).max()))
            if maximum >= 1 or peak >= 0:
                raise ValueError(f"Pico sem margem: {name}")
            if name == "grimfight.wav":
                audio.seek(end - 44100)
                tail = audio.read()
                audio.seek(start)
                head = audio.read(44100)
                jump = np.max(np.abs(tail[-1] - head[0]))
                local = np.abs(np.diff(np.vstack((tail, head)), axis=0))
                if jump > np.quantile(local, .999):
                    raise ValueError("Descontinuidade atípica no retorno")
            measurements[name] = dict(bytes=path.stat().st_size, frames=frames,
                                      peak4x=float(20*np.log10(maximum)), LUFS=lufs, LRA=lra)
    return measurements


if __name__ == "__main__":
    print(json.dumps(inspect(Path(sys.argv[1])), indent=2))
