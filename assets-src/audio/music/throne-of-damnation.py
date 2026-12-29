"""Astra · Throne of Damnation. A low procession interrupted by a solitary reed."""
import json
import orchestra as o
from score import Piece

p = Piece(26101)
p.add('Iron gate', 8, 103, (.52,.76), 'Em F/E Em B7',
      'E3.F2B,2 C4.B,3 E5.GF D#4.4','vc',.53)
p.add('Basalt', 8, 109, (.69,.93), 'Em F/E Em G/D C Am F B7',
      'E3FB,3. C3B,A,2B,2 E4G2FE B3AG2D2 E3GC3. A,2CE3DC F3AG2FE D#5.B,2','hn',.48)
p.add('Smoke', 6, 96, (.68,.49), 'Am Em/G F C/E Dm Am/C F B7',
      '.2CE3 G3FE2 A2GF2E G4.C F3EDA E2CB,A,2 C3A,F,2 B,4.2','cl',.42)
p.add('Tribute', 8, 114, (.66,.94), 'Em C/E Am/E B7 Em/D C F B7',
      'B,2EF3EB, G,4.C2D E2A3GFE D#3B,F#4 G4FE2D E3CB,2G,2 A,2CF3EC B,5.3','va',.54)
p.add('Under glass', 6, 99, (.58,.75), 'C G/B Am Em F Dm B7 B7',
      'G4.E D2B,2DG A3GE2 B3AG2 F2CA,3 D3EF2 F#2ED#2B, B,3.3','ob',.34)
p.add('Empty crown', 8, 107, (.89,.51), 'Em F/E Em B7 C Am F/E Em',
      'E2FB,2EG2 A3GF2C2 B,3EG3B F#4.D#3 E3CG3E C2A,CE2A,2 F4.E2C E5.3','vc',.56)

marks={}
for b in p.perform():
    marks.setdefault(b.tag,round(b.t*o.R))
    b.pad('db - mist - -',.25)
    b.note('voices',1,b.v[2],b.n-1,.105,.45)
    if b.n==6:
        b.arp('hp',[0,None,3,2,None,4],.15,45,ring=3)
        if b.j%2: b.note('vt',2,b.v[3],4,.09,-.4)
    else:
        b.note('tb',0,b.v[0],5,.18,.22)
        if b.j%2==0: b.hit('bd',0,.43,-8,3)
        if b.tag in ('Basalt','Tribute'):
            b.arp('cp',[0,None,2,1],.24,47)
            b.hit('skin',5,.14,-6,1)
        if b.j==0: b.hit('gong',0,.12,-7,6)
o.finish('Throne of Damnation','throne',4.5,.39,3180)
(o.P/'throne.json').write_text(json.dumps(marks))
