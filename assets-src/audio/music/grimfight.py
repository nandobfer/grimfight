"""Grimfight • Astra • D1, take 01. 4/4 with a 7/8 pursuit."""
import os
os.chdir(os.environ["MUSIC_SOURCE"])
import orchestra as o
from score import Piece
import numpy as np
from scipy import ndimage
import soundfile as sf

p = Piece(24101)
p.add('Iron',8,148,(.49,.78),
      'D5 Dm9 EbM7/D Dm BbM7 A7',
      '.4D3A, D4.2EF G3FEb3D A,5.3 .2FDCA,2 C#4.2A,Bb,','vc',.53)
p.add('Oath',8,177,(.85,1.04),
      'Dm BbM7 Gm9 A7 Dm/F C/E EbM7 A7',
      'D3A,DF2E D4.A,Bb,C G3DFEb2D C#2A,3.A,C# D2FA3GF E3CGE2D Bb,2DEb3GF E2DC#3A,2','hn',.65)
p.add('Banners',8,182,(.92,1.1),
      'Dm F/C Bb Gm Eb Bb/D As A7',
      'A3DAcd2 AGF3CA2 Bb3Fd2cA G2D2Bb3A GFEb2Bb3G F3DBb,D2F E2A2d3c# A5.EF','vn',.58)
p.add('Pursuit',7,202,(.86,1.12),
      'Gm Dm/F Eb D5 Gm/Bb C F A7',
      'G2DBG2A F2AD2EF G2EbDBb,2C D3.A,CD Bb2AGD2F EGC2G2A c2AF2GA E2C#A,3.','va',.58)
p.add('Ash',8,139,(.51,.69),
      'Dm9 F/C BbM7 Am Gm9 Dm/F EbM7 A7',
      '.2A3GF2 E2FAc3A D4.FED C3A,B,C2E D3GABb2A F2EDA3G G3FEb2DBb, C#5.EG','ob',.46)
p.add('Watch',8,164,(.61,1.02),
      'Gm Bb C A7','Bb,3DFG2D F3DBb3A G2CEG2cG A3EC#2A,C#','hn',.54)
p.add('Crown',8,184,(1.05,1.18),
      'Dm Bb Gm A7 Dm F/C Bb C Gm Eb As A7',
      'D3A,DF2E D3FA2BbA G2DFEb2DC C#2A,3.A,C# D2FA3dc A3FGAc2 d3cBb2AF G2EGc3A Bb2GDFG2A Bb3GEb2DF E2A2d2ec# A4.GFE','hn',.62)
p.add('Embers',8,152,(.9,.47),
      'Dm BbM7 Gm Dm/F EbM7 A7',
      'D4.A,DF E2D4.2 Bb,2DGA3G F4.2DA, G,3Bb,Eb2DC C#3A,2.3','vc',.57)

sections={}
for b in p.perform():
    j,t=b.j,b.tag
    sections.setdefault(t,round(b.t*o.R))
    if t=='Iron':
        b.pad('db - mist - at',.24)
        if j in (0,2,5): b.hit('gong',0,.24,-5,6)
        if j in (0,3): b.hit('anvil',4,.10,-8,3,.42)
        if j>2: b.arp('hp',[0,2,3,4],.21)
        if j==5: b.hit('roll',4,.17,-3,1.6)
    if t in ('Oath','Banners','Crown'):
        crown=t=='Crown'
        b.pad('db vc va - -',.26)
        if crown:
            b.melody(b.line,'vn',.44,12 if j<5 else 0,-.38)
            b.note('tb',0,b.v[0],3,.3)
            b.note('voices',0,b.v[2],8,.19)
            if j in (0,4,8,10): b.hit('cr',0,.24,-2)
            if j>=5: b.melody(b.line,'tp',.28,0,.25)
        if t=='Banners':
            b.melody('F2ED3.A, A,2C2F3E D4.F2D Bb,3A,G,2.D Eb4.GFEb D3F2.A,D A,2DE3D2 C#4.2A,C#'.split()[j],'hn',.39)
        if t=='Oath':
            b.melody('.4A3G F3ED4 .2BbA2GD2 E4.4 A3GF2ED G4.E2G Bb3GEb2D2 C#4E3.'.split()[j],'vn',.31)
        for i,q in enumerate(([0,2,3,0,2,3,1,2] if j%2==0 else [0,None,2,3,4,2,0,2])):
            if q is not None:
                b.note('cs',i,b.c(q,44),.86,.32 if i in (0,3,6) else .17)
                if crown or j>=4: b.note('vs',i,b.c(q,56),.74,.15)
        for i in ([0,3,6,7.5] if j%4==3 else [0,3,6] if crown else [0,5]):
            b.hit('bd',i,.53 if i==0 else .32,-3 if i==0 else 1,1.7)
        if j%2: b.hit('skin',6,.21,-5,1)
        if j in (3,7,11): b.hit('roll',6.5,.17,0,.52)
    if t=='Pursuit':
        b.pad('db - - at -',.22)
        for i in (0,2,4):
            b.note('bs',i,b.lo,1.3,.36)
            b.hit('skin',i,.27,-6,1)
        b.arp('vs',[2,1,3,2,4,3,2],.29,59,ring=.85)
        if j%2==0: b.melody(b.line,'hs',.39,-12,.18)
        if j>=4: b.melody(b.line,'vn',.39,12)
        b.hit('bd',0,.43,-1,2)
        if j==7: b.hit('gong',4,.32,-4,5)
    if t in ('Ash','Watch'):
        b.pad('- vc - mist -',.17)
        b.arp('hp',[0,2,4,3,None,1,2,3] if j%2 else [0,2,3,4,5,None,4,2],.27,48,ring=3)
        if t=='Ash':
            b.melody('. .4c3A F3AG2ED E5.3 .4G2FD A3GF4 Eb4G3F E5.3'.split()[j],'solo',.28,0,-.35)
            if j in (0,4): b.note('cel',2,b.v[3],6,.1)
        else:
            b.note('vt',0,b.v[3],8,.12+j*.045)
            b.note('db',0,b.lo,7,.25)
            for i in range(j+1): b.hit('bd',i*2,.26,-4,1.6)
            if j==3: b.hit('roll',3,.25,-4,1.8)
    if t=='Embers':
        b.pad('db - va mist -',.21)
        b.arp('hp',[0,None,2,4],.15,48,ring=3)
        if j==0: b.hit('gong',0,.28,-6,5)
        if j<4: b.melody('A4F2ED F5.3 G3ABb2AG A5.3'.split()[j],'vn',.28)
        if j==4: b.hit('anvil',4,.085,-8,3,.42)

R=o.R
x=o.music+o.perc
x+=o.room(o.music+.35*o.perc,3.25,4980)*o.rms(o.music)*.34
x=o.flt(x,32,'highpass')
x-=.12*o.flt(x,[240,420],'bandpass')
bins=len(x)//441
env=np.sqrt(ndimage.gaussian_filter1d(np.mean(x[:bins*441].reshape(bins,-1)**2,axis=1),70))
x*=np.clip(np.median(env)/np.maximum(.001,np.interp(np.arange(len(x))/441,np.arange(bins),env)),.55,1.9)[:,None]**.42
x=np.tanh(x/(7.6*o.rms(x)))
start=sections['Oath']
n=R
f=np.linspace(0,1,n)[:,None]
x[-n:]=x[-n:]*np.cos(f*np.pi/2)+x[start-n:start]*np.sin(f*np.pi/2)
x[:R//8]*=np.linspace(0,1,R//8)[:,None]
wav='grimfight.wav'
sf.write(wav,x,R,subtype='PCM_24')
x*=min(.77/abs(x).max(),10**((-18.5-o.measure(wav)[0])/20))
sf.write(wav,x,R,subtype='PCM_24')
