import orchestra as o
from orchestra import play,uniform,math,pc,re
def near(m,p):return m+12*round((p-m)/12)
ext={'':[0,4,7],'m':[0,3,7],'7':[0,4,7,10],'m7':[0,3,7,10],'M7':[0,4,7,11],'9':[0,4,7,14],'m9':[0,3,7,14],'s':[0,5,7],'2':[0,2,7],'o':[0,3,6,9],'+':[0,4,8],'6':[0,4,7,9],'5':[0,7,12],'m6':[0,3,7,9]}
def pitch(s):
    return pc(s[0].upper()+s[1:])+60+12*(s[0].islower()+s.count("'")-s.count(','))
def tokens(line):
    notes=re.findall(r"([A-Ga-g.][#b]?[',]*)(\d*)",line)
    assert ''.join(n+d for n,d in notes)==line,line
    return [(pitch(n) if n!='.' else None,int(d or 1)) for n,d in notes]
class Bar:
    def __init__(b,t,sec,n,name,j,L,tag,level,prev):
        b.t,b.sec,b.n,b.j,b.L,b.tag,b.level=t,sec,n,j,L,tag,level
        ch,_,bass=name.partition('/')
        root,color=re.fullmatch('([A-G][b#]?)(.*)',ch).groups()
        b.r=pc(root);b.lo=near(pc(bass or root),35);b.steps=ext[color]
        b.pool=sorted(set(b.r+i+12*q for i in b.steps for q in range(1,8)))
        b.v=[]
        for i,center in enumerate([50,58,65,73]):
            last=prev.v[i] if prev else center
            opts=[p for p in b.pool if abs(p-center)<=8 and (i==0 or p>b.v[-1]+2)]
            b.v.append(min(opts,key=lambda p:abs(p-last)*.66+abs(p-center)*.44+3.4*(p%12 in [x%12 for x in b.v[:2]])+1.2*(p%12==b.lo%12)))
    def c(b,index,anchor=48):
        return near(b.r,anchor)+b.steps[index%len(b.steps)]+12*(index//len(b.steps))
    def at(b,p):return b.t+b.sec*p/b.n
    def note(b,k,p,m,d,g,pan=None):
        if m is None:return
        play(k,b.at(p),m,d*b.sec/b.n,g*b.level,pan)
    def hit(b,k,p,g,shift=0,secs=4,pan=None):
        play(k,b.at(p),shift,secs,g*b.level,pan)
    def pad(b,ks,g,span=1,offset=0):
        for k,m,a in zip(ks.split(),[b.lo]+b.v,[1,.9,.84,.75,.57]):
            if k!='-':b.note(k,offset,m,b.n*span,g*a)
    def arp(b,k,pat,g,anchor=48,span=None,start=0,ring=1.9):
        for i,q in enumerate(pat):
            if q is None:continue
            p=start+(span or b.n)*i/len(pat)
            b.note(k,p,b.c(q,anchor),min(ring,b.n-p+.48),g*(1 if i==0 else .73+.13*math.cos(i*1.67)))
    def melody(b,line,k,g,shift=0,pan=None,art=.985):
        a=tokens(line);total=sum(w for m,w in a);p=0
        for i,(m,w) in enumerate(a):
            d=b.n*w/total
            if m is not None:
                key=k
                if d*b.sec/b.n<.319:
                    key={'vn':'vs','va':'as','vc':'cs','hn':'hs','fl':'fs','cl':'ks','ob':'os','bn':'ns','tp':'ps','tb':'ts'}.get(k,k)
                amp=g*(1+.09*math.sin(math.pi*p/b.n)-.08*(i==len(a)-1 and i>0))
                b.note(key,p,m+shift,max(d*art,1.7 if k in ('hp','pno','cel','gl','lute') else 0),amp,pan)
            p+=d
class Piece:
    def __init__(s,seed):
        s.bars=[];s.time=0;s.seed=seed;o.random.seed(seed)
    def add(s,tag,n,bpm,level,harmony,melody='',lead='',gain=.47,shift=0):
        chords=harmony.split();lines=melody.split() if melody else ['.']*len(chords)
        assert len(chords)==len(lines),(tag,len(chords),len(lines))
        for j,(name,line) in enumerate(zip(chords,lines)):
            L=len(chords);u=j/(L-1)
            sec=n*60/bpm*(1+.014*math.sin(j*1.5)+.036*(j==L-1)+uniform(-.007,.007))
            level0=level if isinstance(level,(int,float)) else level[0]+(level[1]-level[0])*u
            b=Bar(s.time,sec,n,name,j,L,tag,level0*(.974+.049*math.sin(j*.85)),s.bars[-1] if s.bars else None)
            b.line,b.lead,b.gain,b.shift=line,lead,gain,shift
            s.time+=sec;s.bars.append(b)
    def perform(s):
        print(len(s.bars),'bars',round(s.time,2),'seconds')
        o.init(s.seed,s.time)
        for b in s.bars:
            if b.lead:b.melody(b.line,b.lead,b.gain,b.shift,-.075)
            yield b
