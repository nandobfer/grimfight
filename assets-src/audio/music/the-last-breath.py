"""Astra • The Last Breath — a falling answer to the oath."""
import orchestra as o
from score import Piece

p=Piece(25204)
p.add('fall',6,138,(.95,.64),'Dm9 A7/C# Dm',
      'A2.FED E2C#2A,2 D4.2','vc',.61)
p.add('ashes',6,111,(.67,.36),'BbM7 Gm6 Dm/F EbM7 A7 D5',
      '.2F3D Bb,3D2E F2ED2A, G,2Bb,3D C#4A,2 D3.3','bn',.49)
for b in p.perform():
    b.pad('db - va mist -',.23)
    if b.tag=='fall':
        b.note('hn',1,b.v[1],4,.21)
        if not b.j: b.hit('gong',0,.19,-8,4)
    else: b.arp('hp',[3,2,None,0],.19,46,ring=3)
o.finish('The Last Breath','breath',4.4,.4,3500)
