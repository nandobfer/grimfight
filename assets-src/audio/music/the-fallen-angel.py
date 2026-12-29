"""Astra · The Fallen Angel. Descending sixth, suspended judgement, ascent."""
import json
import orchestra as o
from score import Piece

p=Piece(26103)
p.add('Halo',6,113,(.59,.82),'FM7 C/E Dm BbM7 Gm As A7 Dm',
      'c3E2F G4.E A3FD2 F3ED2 Bb3GA2 E2AD2E C#3A,2C# D4.2','vn',.46,12)
p.add('Descent',6,138,(.79,1),'Dm F/C Bb Gm Dm/A C Bb A7',
      'd2FA3 c2EG3 F3DBb,2 D2GBb2A A3FD2 E2Gc2B Bb2AF2D C#4.2','ob',.52)
p.add('Scales',8,155,(.85,1.08),'Dm C Bb A7 Gm Dm/F Eb A7',
      'A2DF3ED G3EC2EG Bb3AF2ED E2C#A,2.C#E D3GBb2AG F3DA2GF Eb2GBb3AG E4C#3.','hn',.57)
p.add('Mercy',6,109,(.62,.48),'BbM7 F/A Gm Dm FM7 C/E Gm As',
      'F3DBb,2 C3FA2 G3FD2 A4.F E2FA3 G3EC2 D3Bb,A,2 D4.2','va',.49)
p.add('Wings',6,145,(.72,.99),'Dm Bb Gm C FM7 Gm Bb A7',
      'A2d2cA Bb2FD3 G2BbA2G E2Gc3 A3GF2 D2GA2Bb d2FBb2A E3C#A,2','fl',.47)
p.add('Verdict',8,162,(.93,1.1),'Dm F/C Bb A7 Gm C F A7 Dm Gm Bb A7',
      'd3FA2GF c3EG2AF Bb3DF2ED E4C#2A,2 D3GBb2AG E2Gc3BG A3FC2EF G2EC#3A,2 D2FA3dc Bb2GD2FGA F3DBb,2DF E3C#A,3.','vn',.54)
p.add('Feather',6,118,(.8,.49),'Dm Bb F/A Gm Dm C Bb C',
      'd3FA2 Bb3AF2 C2FA2G D3Bb,G,2 A,2DF2A G3EC2 F2DBb,3 E4.2','cl',.44)
marks={}
for b in p.perform():
    marks.setdefault(b.tag,round(b.t*o.R))
    b.pad('db vc - voices -',.19)
    b.arp('hp',[0,2,4,5,3,2] if b.j%2 else [0,1,3,4,5,3],.21,51,ring=3)
    if b.j%2==0: b.note('cel',0,b.v[3]+12,3,.14,.42)
    if b.n==8:
        b.hit('bd',0,.44,-3,2)
        b.hit('skin',5,.23,2,1)
        b.arp('cs',[0,2,0,1,3,1,2,1],.24,45,ring=.87)
        b.melody(b.line,'hn' if b.tag=='Verdict' else 'vn',.34,0,.28)
        b.note('tb',0,b.v[0],4,.25)
    elif b.tag in ('Wings','Descent'):
        b.arp('as',[0,2,3,1,2,4],.2,53,ring=.84)
        b.note('hn',3,b.v[1],3,.25)
    else:
        b.note('mist',0,b.v[1],6,.16)
        b.note('vt',1,b.v[3],5,.11,-.4)
o.finish('The Fallen Angel','angel',4.8,.41,4780)
(o.P/'angel.json').write_text(json.dumps(marks))
