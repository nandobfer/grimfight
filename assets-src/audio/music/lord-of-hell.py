"""Astra · Lord of Hell. The gate call becomes a march in uneven steps."""
import json
import orchestra as o
from score import Piece

p=Piece(26102)
p.add('Summons',8,161,(.86,1),'Em F/E C B7',
      'E2FB,2.EF A3GF2EC G2E3CB,A, B,3D#F#2.2','tb',.59,-12)
p.add('Legions',7,164,(.83,1.07),'Em F Em B7 Am G F B7',
      'E2FB,2EG A2GF2EC B,EG2B2A F#3D#B,2. A,2CE2AG B2AG2DG F3CA,2C D#2B,F#3.','hn',.64)
p.add('Answer',7,172,(.96,.81),'C D Em G/B C Am F B7',
      'G2EGc2B A3F#D2A B2AG3E D3GB3 c2BG2EC E2AG3E F2AC2FE D#4.3','vn',.54)
p.add('Chains',8,151,(.69,.92),'Am F Dm Em C Am B7 B7',
      'A,3.C2ED F3EC2A,2 D2AF3ED E4B,3. G2CE3DG A3ED2C2 B,3D#F#2ED# B,4.4','vc',.59)
p.add('Decree',8,174,(.91,1.14),'Em F Em C D Am F B7 Em C Am B7',
      'E2FB,2EGB c3BA2GF G2EB3AG E3CG2EG A2DF#A2BG E3AC2BA F2AGF2EC D#3B,F#2AB B3GE2FB, C2EGc2BG A3GE2CA, B,2D#F#B3.','hn',.63)
p.add('Embers',6,122,(.57,.78),'C G Am Em F C B7 B7',
      'c3BG2 D3GB2 A3GE2 B,2E3. C2AF2E G3EC2 D#2F#B,3 .2B,2D#2','cl',.41)
p.add('Return',7,164,(1.03,.87),'Em F/E Am B7 C F Em/B B7',
      'E2FB,EG2 A3GF2E C2A,CE2A F#2ED#2B,2 G3EC2G A2GF2EC E3B,G2F D#3B,2.2','tb',.58,-12)
marks={}
for b in p.perform():
    marks.setdefault(b.tag,round(b.t*o.R))
    b.pad('db vc - mist -',.21)
    if b.tag=='Embers':
        b.arp('hp',[0,2,4,3,None,1],.18,49)
        b.note('voices',0,b.v[3],6,.19)
        continue
    for i in ([0,3,5] if b.n==7 else [0,3,6]):
        b.hit('bd' if i==0 else 'skin',i,.48 if not i else .25,-4,1.5)
        b.note('bs',i,b.lo,.89,.36)
    if b.tag!='Chains':
        b.arp('as',[0,1,2,0,3,2,1,2][:b.n],.24,51,ring=.82)
    if b.tag in ('Return','Decree'):
        b.melody(b.line,'vn',.31,12,-.35)
        b.note('tb',0,b.lo+12,3,.29)
    elif b.j%2: b.note('hn',3,b.v[1],3,.31,.29)
    if b.j==b.L-1: b.hit('roll',b.n-2,.2,-4,.75)
o.finish('Lord of Hell','lord',3.3,.29,3650)
(o.P/'lord.json').write_text(json.dumps(marks))
