"""Astra · No Way Back. A running 3+3+2 figure loses an eighth on the stairs."""
import json
import orchestra as o
from score import Piece

p = Piece(25301)
p.add('Flight',8,188,(.79,1.04),'Dm Dm/C BbM7 Gm Dm/A Eb A7 A7',
      'D2.A,DFED C2DE2.CA, Bb,2.DF2GA G3FD2.A, D2FA2GF2 Eb2G2BbAGF E3C#A,2BC# E2.C#2.A,2','vc',.61)
p.add('Torches',8,195,(.86,1.11),'Dm F/C Gm Bb A7 Dm/F Eb A7',
      'A2dcAGFE F3AC2.A G2BbAGD2F D2FD2.Bb,C C#2EA2GF2 D2FGA2dc Bb2GEb2.GA E3DC#2A,2','vn',.52)
p.add('Stairs',7,201,(1,.76),'Gm Eb Bb F/A Gm Dm Eb A7',
      'G2D.GABb G2Eb.BbAG F2DBb,2DF A3.GFE D2GABb2A F2ED2.F Eb3.GBbG E2C#A,3.','cl',.59)
p.add('Shelter',8,160,(.68,.87),'BbM7 F/A Gm Dm EbM7 Bb/D C A7',
      '.2F3GABb A4.G2F D3G2.FG A5.3 .2Bb3AGF D4.F2G E3G2EDC C#4.2A,C#','ob',.48)
p.add('Pursuers',8,181,(.7,1.04),'Dm C Bb Gm Eb Dm/A A7 A7',
      'D3.A,2DF E2C.G,2CE F3.D2Bb,D G2D.Bb,2DG Eb2G2Bb2AG F3A2.GF E2DE2C#2A, C#2EA2GFE','bn',.61)
p.add('Crossing',7,198,(.96,1.08),'Dm Bb C F Gm Eb A7 A7',
      'D2A,DF2E D2FBb2AG E2CG2FE F2Acd2c Bb3AGFD Eb2GBb2GE A2EC#2DE C#2A,2.C#E','va',.65)
p.add('Break',8,196,(1,1.14),'Dm Gm Bb A7 Dm F C Gm Bb Dm/A Eb A7',
      'D3A,DF2E G3DFG2A Bb2AGF2DF E3C#A,2C#E A3dcA2G F2ACF2GA G2EcG3F D2GBbA2GD F3DBb,2DF A3FD2EF Eb2GBb2AGF E3DC#2A,2','hn',.56)
p.add('Footprints',8,171,(.89,.63),'Dm Bb Gm F/A Eb Dm/A A7 A7',
      'D4.2FA Bb3AG2.F G3FD3. C4.2DC Bb,3G,2.Bb,C D3.A,2DF E2.C#A,3. .4A,2C#2','cl',.48)
markers = {}
for b in p.perform():
    t,j=b.tag,b.j
    markers.setdefault(t,round(b.t*o.R))
    quiet=t in ('Shelter','Footprints')
    b.pad('db - va mist -' if quiet else 'db vc - at -',.18 if quiet else .22)
    if quiet:
        b.arp('hp',[0,2,None,4,3,1,None,2],.24,49,ring=3)
        if j%2: b.note('solo',2,b.v[2],5,.22,.31)
        if j<6: b.hit('skin',3,.13,-6,1)
        continue
    seven=b.n==7
    accents=(0,2,4) if seven else (0,3,6)
    for i,q in enumerate([0,2,0,3,1,2,3] if seven else [0,2,None,3,2,1,0,2]):
        if q is not None:
            b.note('cs',i,b.c(q,43),.8,.31 if i in accents else .17,-.22)
    for i in accents:
        b.hit('skin',i,.22,-4+i,1,.23)
        if i==0 or t=='Break': b.hit('bd',i,.43 if not i else .22,-3,1.5)
    if t in ('Torches','Crossing','Break'):
        b.arp('vs',[2,1,3,2,4,3,2,1][:b.n],.19,58,ring=.78)
        if j%2: b.note('hn',0,b.v[1],4,.26,.32)
    if t=='Break':
        b.melody(b.line,'vn',.32,12,-.4)
        if j>=6: b.note('tb',0,b.v[0],3,.27)
    if t=='Flight' and j%2: b.melody('.4A2GF','cl',.29,0,.32)
    if j==b.L-1: b.hit('roll',b.n-2,.16,-2,.63)
o.finish('No Way Back','flight',2.42,.26,5420)
(o.P/'flight.json').write_text(json.dumps(markers))
