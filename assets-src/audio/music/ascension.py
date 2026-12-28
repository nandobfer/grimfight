"""Astra • Ascension — open fifth, then the raised third."""
import orchestra as o
from score import Piece

p=Piece(25203)
p.add('rise',6,196,(1.04,.92),'D5 G/D D',
      'D2A,DF#A B2Ad3 d4.2','hn',.64)
p.add('gold',6,174,(.86,.47),'Bm G A7 D',
      'F#2AB2d B3AG2 E2AC#2E D4.2','solo',.49)
for b in p.perform():
    b.pad('db vc va vn mist',.26)
    b.arp('hp',[0,2,3,4,5,6],.29,ring=2.6)
    if b.tag=='rise':
        b.melody(b.line,'tp',.33)
        b.hit('bd',0,.38,-2,1.1)
        if b.j==2: b.hit('cr',0,.16,0,2)
    else: b.note('cel',0,b.v[3],4,.16)
o.finish('Ascension','ascent',3,.31,6100)
