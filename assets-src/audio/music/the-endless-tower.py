"""Astra • The Endless Tower — the oath in 3+3+2, a broken stair in seven."""
import orchestra as o
from score import Piece

p=Piece(25202)
p.add('gate',8,187,(.73,.94),'D5 Eb/D Dm A7',
      'D2.DA,2DF G3FEb2D2 A,2D3FE2 C#2E2A,3.','tb',.56)
p.add('iron',8,195,(.91,1.09),'Dm Bb Gm A7 Dm F/C Eb A7',
      'D3A,DF2A Bb2AF3D2 G3DFEb2D E2C#3.A,C# D2FAG2ED A3cAG2F G2Eb2Bb2AG E5C#2.','hn',.61)
p.add('stairs',7,205,(.98,1.13),'Gm F/A Bb C Gm Eb Dm A7',
      'G2DGBbAG A2CFAGF D2FBbAGF E3G2cG G2DBb2AG Eb2GBbAGF F2D2A,CD C#4.A,C#','va',.54)
p.add('height',8,184,(.75,1.05),'F Am/E Dm C Bb Gm Eb A7',
      'A4GAc2 e2cAG2A2 d3Ac2AG G3EC2DE F3AGF2D Bb2d3AGF G4Eb2FD C#2E3.A,2','vn',.55)
p.add('pit',8,176,(.64,.91),'D5 Dm/C BbM7 Gm Eb Bb/D Gm A7',
      '.2D3A,2D F3ED4 Bb,3DF2ED G4.FED Eb4GBb2A F3D2.CD Bb,3DG3F E4C#2A,2','vc',.59)
p.add('summit',8,202,(1,1.18),'Dm Bb F C Gm Bb Eb A7 Dm F/A Gm A7',
      'D3A,DF2A d3cBb2AG A2c3AGF G4E2CG Bb2Gd3cA F2BbAG2FD Eb2GBb3AG A3EC#2A,2 D2FA2d2c A3c2AGF G3DF2ED E3C#A,2.C#','hn',.63)
for b in p.perform():
    seven=b.n==7
    pit=b.tag=='pit'
    b.pad('db - va mist -' if pit else 'db vc - - at',.23)
    b.arp('cs',[0,2,0,3,1,2,3] if seven else [0,2,3,0,1,3,2,None],.31,43,ring=.78)
    if not pit:
        b.arp('vs',[3,1,2,4,3,2,1] if seven else [2,1,3,4,2,3,5,4],.21,58,ring=.71)
        for i in ([0,2,4] if seven else [0,3,6]):
            b.hit('bd',i,.45 if i==0 else .28,-3,1.3)
            b.note('bs',i,b.lo,1,.32)
        b.hit('sn',b.n-2,.17,-3,.7)
    elif b.j>=4: b.hit('troll',0,.22,-5,2)
    if b.tag=='summit':
        b.melody(b.line,'tp',.32,12 if b.j<4 else 0,.2)
        b.note('tb',0,b.v[0],5,.34)
    if b.j==b.L-1: b.hit('roll',b.n-2,.19,-2,.64)
    if b.j==0: b.hit('gong',0,.24,-4,4)
o.finish('The Endless Tower','tower',2.72,.29,5850)
