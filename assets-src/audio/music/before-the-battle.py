"""Astra • Before the Battle — three watches in six, interrupted by a four-beat march."""
import orchestra as o
from score import Piece

p = Piece(25201)
p.add('lamp',6,124,(.48,.72),'Dm9 Dm/C BbM7 A7 Gm9 A7',
      '.2DA,2D F3ED2 .AC3A, C#3E2. G3ABbG E4.2','vc',.44)
p.add('maps',6,136,(.66,.93),'Dm9 F/C BbM7 Gm6 Dm/F C/E EbM7 A7',
      'D2.FED A3G2E F2DBb,3 .GABb2D A3.GF E2CDEG G3FEbD C#4.A,','cl',.48)
p.add('window',6,132,(.88,.55),'BbM7 F/A Gm7 Dm/F EbM7 Bb/D Gm A7',
      'F3.Ac A2GF3 D2.GABb A4ED G2BbAGF F3D2. Bb,3DGF E3.3','solo',.46)
p.add('ranks',8,157,(.57,.98),'D5 Dm Bb F/A Gm7 C Dm A7',
      'D3A,2.DF A4.FED F2DBb,3CD C3A,2.FG Bb3AG2D2 E4CG2. F2A3GFE E2C#3.A,2','hn',.42)
p.add('dawn',6,144,(.87,.68),'F C/E Dm9 BbM7 Gm7 F/A EbM7 A7',
      'A2GAc2 G3EC2 D3AF2 D4.Bb, G2ABbAG A3.FA Bb2GEb2D C#2E3.','ob',.43)
p.add('wick',6,121,(.67,.48),'Dm BbM7 Gm9 A7',
      'F3ED2 .2DBb,3 G,2Bb,D2E C#3.3','vc',.4)
for b in p.perform():
    march = b.tag == 'ranks'
    b.pad('db - va mist -' if not march else 'db vc - - at',.18)
    b.arp('hp',[0,2,3,5,4,2] if b.j%2 else [0,None,2,4,3,None],.25,ring=2.8)
    if march:
        b.arp('cp',[0,2,None,3,0,None,1,2],.26,42)
        b.hit('skin',6,.11,-6,.6)
    elif b.tag in ('maps','window','dawn'):
        b.note('bp',3,b.lo,2,.18)
        if b.j%2: b.note('cel',4,b.v[3],3,.12)
        if b.tag=='dawn': b.note('vn',1,b.v[2],4,.18)
o.finish('Before the Battle','before',3.8,.36,4250)
