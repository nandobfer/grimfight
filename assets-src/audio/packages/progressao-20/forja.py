"""Grim Fight · S20. Reuse the V1 sampler, stereo room and encoder."""
from pathlib import Path
from importlib.util import spec_from_file_location, module_from_spec
import hashlib
import json
import numpy as np

spec = spec_from_file_location("pilot", Path(__file__).parents[1] / "piloto-01/forja.py")
rig = module_from_spec(spec)
spec.loader.exec_module(rig)
drum = "BDrumNewhit_v6_rr1_Sum"
anvil = "Anvil_Hit1_v3_Sum"
tree = "BellTree_Stroke2_v1_Sum"


def render(i, variant, duration):
    rig.rng = np.random.default_rng(240000 + i*100 + variant)
    rig.u = rig.rng.uniform
    m = rig.Mix(duration)
    r = [1, .934, 1.066][variant]
    p = [.15, -.21, .09][variant]
    delay = [.105, .132, .087][variant]
    if i == 0:  # leather drawn tight, two mallets and a striking edge
        m.wav(0, "beltHandle1", .51, r, .24, p)
        m.wav(0, drum, .88, 1.4*r, .45)
        m.boom(.005, .55, 196, 72, .29)
        m.wav(delay, anvil, .44, .84*r, .36, -p, 470, 7200, tail=.19)
        m.wav(delay, "LogDrumLo_MedM_v3_rr1_Sum", .64, r, .31)
        m.rush(.01, .19, .35, .45, p)
    elif i == 1:  # expanding glass
        m.wav(0, "glock_medium_G5", .46, .81*r, .63, p, tail=.29)
        m.wav(delay, tree, .23, 1.62*r, .73, -p, tail=.36)
        t = rig.axis(.43)
        m.hit(.004, rig.osc(315*r*np.exp(2.9*t))*np.sin(np.pi*t/.43)**2, .26)
        m.ring(delay+.08, .43, 1260*r, .72, -p, .016)
        m.shards(delay+.11, 7+variant, .25, .07, 2060)
    elif i == 2:  # clasp opening
        m.wav(0, "metalLatch", .63, 1.38*r, .18, p)
        m.wav(delay, "metalClick", .38, r, .16, -p)
        m.wind(.03, .36, .31, 630, 6500, .028, .07)
        m.shards(delay, 11+variant, .19, .14, 1380)
        m.ring(delay, .22, 815*r, .32, p)
    elif i == 3:  # inharmonic bronze above a sliding stone
        m.wav(0, anvil, .39, .42*r, .74, p, hi=2800, tail=.46)
        for j, ratio in enumerate([1, 2.01, 2.68, 3.96, 5.43]):
            m.ring(.004, .46/(1+j*.58), 219*r*ratio, 1.26-j*.12, (-1)**j*p)
        m.wind(delay, .85, .32, 84, 650, .06, .19, rough=.64)
    elif i == 4:  # rising brass flare
        m.wav(0, drum, .71, 1.72*r, .44)
        m.wav(delay, anvil, .34, 1.24*r, .59, p, tail=.28)
        t = rig.axis(.66)
        f = 247*r*(1-.34*np.exp(-13*t))
        brass = sum(rig.osc(f*j)/j**.87 for j in range(1, 8))
        m.hit(.01, brass*np.exp(-4*t), .65, -p, a=delay, d=.21)
        m.wav(delay+.07, tree, .27, 1.21*r, .75, p, tail=.38)
    elif i == 5:
        m.wav(0, "metalPot3", .62, .47*r, .41, p, hi=3100, tail=.23)
        m.boom(0, .61, 235*r, 73, .42, .11)
        m.wav(delay, "dropLeather", .59, .76*r, .41, -p)
        m.ring(.014, .22, 347*r, .56, p, -.4)
    else:
        m.wav(0, drum, .75, .92*r, .85)
        m.wav(.008, "metal_hit2", .47, .53*r, .64, -p, hi=4150)
        m.wav(delay, "gongscrape_pp", .36, .69*r, 1.48, p, tail=.68)
        m.boom(.008, .77, 159, 49, .91)
        m.wind(.05, 1.51, .37, 90, 1900, .09, .38)
        for j in range(3):
            m.ring(delay+j*.032, .23, (164+3*j)*r, 1.38, (j-1)*.31, -.66, .12)
    x = rig.fade(rig.filt(rig.hall(m.x, duration, .24), 35, 15400), .002, .105)
    return .81*np.tanh(x*rig.amp(-16)/rig.power(x, .085)/.81)


hashes = {}
for i, (slug, duration) in enumerate([
    ("inicio", .73), ("nivel", 1.05), ("premio", .64), ("andar", 1.36),
    ("vitoria", 1.09), ("derrota", .79), ("fim", 1.86)
]):
    for v, letter in enumerate("abc"):
        key = f"{slug}-{letter}"
        x = render(i, v, duration)
        files = [rig.wav(key, x), rig.save(key, x, rig.M, key)]
        hashes[key] = {f.suffix[1:]: hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
for name, data in [("sources", hashes), ("conferencia", dict(samples=rig.used, mp3=rig.stats))]:
    (rig.M.parent / (name+".json")).write_text(json.dumps(data, indent=2, sort_keys=True)+"\n")
