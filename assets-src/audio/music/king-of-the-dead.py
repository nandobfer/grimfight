"""Astra · King of the Dead. Procession in D, a triple-time court and a broken coronation."""
import json
import orchestra as o
from score import Piece

p=Piece(25302)
p.add('Seal',8,111,(.74,.96),'D5 Eb/D Dm A7',
      'D4.A,2D Eb3.D2Bb, A,3DF2ED C#5.3','tb',.63,-12)
p.add('Procession',8,128,(.83,1.07),'Dm Eb Bb A7 Dm/F Gm Eb/D Dm',
      'D3.A,2DF Eb3DG2FEb D4.Bb,DF E3DC#2A,2 F3.A2dc Bb3AG2FD Eb2GBb2AGF D5.3','hn',.65)
p.add('Crypt',8,131,(.96,.78),'Gm Dm/F Eb Bb/D Cm Gm/Bb A7 A7',
      'G3DBb,2DG F3ED2.A, Bb,2DEb3GF D3.Bb,2DF C3EbG2FEb D4.G,2A, C#3DE2GA E4.4','vc',.58)
p.add('Court',6,119,(.67,.89),'Dm Am/C Bb F/A Gm Dm/F Eb A7',
      'A3GF2 E2CA,2E F3DBb,2 C2FA3 Bb2AG2D F3ED2 Eb2GBb2G E3C#2.','ob',.47)
p.add('Ossuary',6,134,(.82,1.02),'Dm Eb Dm A7 Bb Gm Eb A7',
      'D2A,DFE Eb2Bb,DEbG F2DEFD C#2A,2DE F2BbAGF G2DBb,2D Eb3GBbG E3C#A,2','va',.62)
p.add('Crown',8,140,(1,1.13),'Dm Bb Gm A7 Dm F Eb Dm Gm Bb Eb A7',
      'D3A,DF2E D3FBb2AG G3DBb,2DF E3C#A,2DE F2Adc2AG A3GF2.C Eb2GBb3AG F4D3. G3BbA2GD F2DFBb2AG Eb3DG2FEb E4C#2A,2','hn',.61)
p.add('Ashes',8,110,(.63,.84),'Dm Dm/C Bb Gm Eb Bb/D A7 A7',
      '.2A3GFD E4.2DE F3DBb,3. G3FD4 Eb4.Bb,DEb D3.F3D C#4E3D C#5.3','cl',.49)
p.add('Edict',8,132,(.97,1.1),'Dm Eb/D Dm C Bb Gm A7 A7',
      'D3.A,DF2 G3FEb2D2 A3GF2ED E4.CEG Bb3AG2FD G2DBb,2DFG E3DC#2DE A3GE2C#2','tb',.52,-12)
p.add('Dust',8,115,(.91,.61),'Dm Bb Eb A7',
      'D4.A,DF Bb,4.D2F Eb3DBb,3. A,4.4','vc',.59)
markers={}
for b in p.perform():
    j,t=b.j,b.tag
    markers.setdefault(t,round(b.t*o.R))
    thin=t in ('Ashes','Court','Dust')
    b.pad('db - mist at -' if thin else 'db vc va - -',.21 if thin else .25)
    b.note('voices',.2,b.v[2],b.n,.14 if thin else .21,.28)
    if thin:
        b.arp('hp',[0,None,2,4,None,3],.17,46,ring=3.4)
        if not j%2: b.note('vt',2,b.v[3],b.n-2,.12,-.41)
        if t=='Court': b.note('bp',0,b.lo,1,.31)
        continue
    b.hit('bd',0,.55,-6,2.2)
    if t=='Seal':
        b.note('mist',2,b.v[1],6,.26)
        if j==0: b.hit('gong',0,.21,-9,6)
        continue
    for i in ([0,3,5] if b.n==6 else [0,3,4,7]):
        b.note('bs',i,b.lo,1,.31)
        if i: b.hit('skin',i,.21,-7,1)
    if t in ('Crown','Edict','Ossuary'):
        b.arp('as',[0,2,1,3,2,1,3,2][:b.n],.21,50,ring=.83)
        b.melody(b.line,'vn',.34,12 if t!='Edict' else 0,-.35)
        b.hit('bd',4,.35,-3,1.7)
        if t=='Edict': b.melody(b.line,'hn',.42)
        if t=='Crown': b.note('tb',0,b.v[0],4,.32)
    elif j%2:
        b.note('bn',1,b.v[0],5,.32,.31)
    if j==b.L-1: b.hit('roll',b.n-2,.16,-3,.84)
o.finish('King of the Dead','king',4.1,.38,3760)
(o.P/'king.json').write_text(json.dumps(markers))
