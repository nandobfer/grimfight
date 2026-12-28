"""The Gathering, Astra. Compound meter; woodwinds answer the plucked strings."""
import os
os.chdir(os.environ["MUSIC_SOURCE"])
import orchestra as o
from score import Piece
p=Piece(24102)
p.add('Door',6,142,(.62,.76),'Dm9 Am/C BbM7 A7',
      'D2A,DFE C3.A,C D2.FED C#3.A,C#','lute',.42)
p.add('Circle',6,154,(.72,.91),'Dm C Bb F/A Gm Dm/F A7 Dm',
      'D2A,DFE D3.GE F2DBb,CD A3GF2 G2DBbAG F2EDA2 C#2EGFE D4.A,','cl',.48)
p.add('Lantern',6,163,(.8,.94),'F C/E Dm Am/C Bb Gm A7 A7',
      'A2Gc2A GE2.CE F2AD2F E3.AB Bb2AGFD G3.FD E2C#A2G E4..','fl',.44)
p.add('Names',6,135,(.66,.78),'BbM7 F/A Gm Am BbM7 C Dm9 Dm',
      'D3F2E C2A,CF2 Bb,3.DF E2DC3 D2FG2A G3EC2 F2EDA,2 D4..','vc',.5)
p.add('Maps',9,171,(.76,.92),'Gm Dm/F Eb Bb/D C Gm As A7',
      'G2DF2EBb2A A3.FED2F G2FEb3.Bb,G, Bb,3D2FBb3 c2AG2EC2E D3.GABb2D E2AD2EA2G C#3A,3.A,C#','ob',.44)
p.add('Company',6,155,(.92,.8),'Dm Bb Gm A7 Dm C Bb A7',
      'D2A,DFE D3FA2 G2DFED C#2A,2.A, D2FA2G E2GC2D F3.ED C#3..A,','hn',.42)
p.add('Threshold',6,142,(.73,.55),'Gm Dm/F Eb A7','Bb,2DF2G F3.A,D G,2Bb,Eb2D C#2A,3.','lute',.45)
sections={}
for b in p.perform():
    t,j=b.tag,b.j
    sections.setdefault(t,round(b.t*o.R))
    if t in ('Door','Threshold','Names'):
        b.pad('db - mist - -',.15)
        b.arp('hp',[0,2,4,3,None,2],.23,48,ring=3)
        if t=='Names':
            b.melody('.3A2G F3..A G2F.D2 C4.. .3D2F E2G.A2 A3.GE D4..'.split()[j],'solo',.25,0,-.38)
        elif j%2==0: b.note('cel',3,b.v[3],4,.095)
    else:
        b.note('cp',0,b.v[0],2,.31)
        b.note('bp',0,b.lo,2.7,.27)
        b.note('ap',3,b.v[1],1.9,.18)
        b.arp('lute',[0,2,3,4,2,None] if j%2 else [0,None,2,3,4,2],.16,49)
        if j%2: b.hit('hand',3,.11,-4,1)
        if t=='Circle':
            b.note('va',0,b.v[1],5.8,.14)
            if j in (1,3,5): b.note('hp',4,b.v[3],3,.22)
        if t=='Lantern':
            b.melody('F3.CD E2G.C2 D3.FG A4.. F2DA,2D Bb,2DG2F E2DC#2E A,3..C#'.split()[j],'bn',.29,-12)
            b.hit('sh',0,.065,0,1)
        if t=='Maps':
            b.note('vc',0,b.v[0],8,.18)
            b.arp('hp',[0,2,3,None,4,5,3,2,1],.21,48)
            b.hit('wood',6,.09,-2,.5,.4)
        if t=='Company':
            b.pad('- vc va - -',.19)
            b.melody('.3A2G F2ED3 D2G.A2 E3.GE F2Ad2c G3.EG Bb2AFED E3...'.split()[j],'fl',.27,12)
            b.hit('bd',0,.19,1,2)
o.finish('The Gathering','gathering',2.7,.31,5500)
