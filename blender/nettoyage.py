# Outils et pièces démontables des guides d'entretien. Blender -b -P outils.py -- sortie.json groupe[,groupe…]
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import organes as O
from organes import *
R={}; pi=math.pi
def B(n,*L): R[n]=[(m,f,lo,hi,h,t) for m,f,lo,hi,h,t in L]
def tri(a): return 2*np.abs(a-np.floor(a+.5))   # 0..1
def cap(f,*g): return I(f,*g)
def plis(cx,sz,sy,pas,t=.0007,ax=0): # papier plissé, plis le long de l'autre axe
    def f(p):
        a=p[...,ax]/pas; y=(tri(a)-.5)*sy; s=sy/(pas/2); d=(np.abs(p[...,1]-y)-t*math.sqrt(1+s*s))/math.sqrt(1+s*s)
        return np.maximum(d,np.maximum(np.abs(p[...,0])-cx/2,np.abs(p[...,2])-sz/2))
    return f
def cannele(f,n,a,ax='y',R0=.024): # moletage
    i,j={'z':(0,1),'x':(1,2),'y':(2,0)}[ax]
    return lambda p:f(p)+a*np.cos(n*np.arctan2(p[...,j],p[...,i]))*np.clip((np.hypot(p[...,i],p[...,j])-.72*R0)/(.2*R0),0,1)
# ---------------- nettoyage du compartiment moteur : housses, pulvérisateur, brosse, lance
def housse(x0,x1,y0,y1,z0,z1,g=1.): # sac plastique posé sur une pièce, froncé vers le bas, ouvert dessous
    cx,cy,cz=(x0+x1)/2,(y0+y1)/2,(z0+z1)/2; w,h,d=x1-x0,y1-y0,z1-z0
    def f(p):
        t=np.clip((y1-p[...,1])/h,0,1); a=np.arctan2(p[...,2]-cz,p[...,0]-cx)
        r=.0032*g*(.25+t)*(np.sin(9*a+14*t+2*np.sin(3*a))+.6*np.sin(17*a-9*t))+.0022*g*np.sin(60*p[...,0]+25*p[...,2])*np.sin(48*p[...,2]-20*p[...,0]+1)
        q=np.stack([cx+(p[...,0]-cx)*(1+.05*t),p[...,1],cz+(p[...,2]-cz)*(1+.05*t)],-1)
        e=box(cx,cy,cz,w,h,d,.022)(q)+r; return np.maximum(e-.0016,y0+.012+.006*np.sin(7*a)-p[...,1])
    m=.022; return f,(x0-m,y0-.004,z0-m),(x1+m,y1+m*.6,z1+m)
for n,a in {'n_sacbat':(1.440,1.740,.655,.850,-.492,-.258),'n_sacfus':(1.375,1.728,.625,.785,-.676,-.497),'n_sacalt':(1.588,1.738,.505,.662,.318,.526),'n_sacair':(1.168,1.362,.665,.835,-.250,-.052),'n_sacecm':(1.200,1.430,.640,.838,-.524,-.386),'n_sacfub':(1.428,1.612,.690,.802,.522,.678)}.items():
    f,lo,hi=housse(*a); B(n,('translucide',f,lo,hi,.0024,4600))
B('n_pulve',('translucide',U(loft('y',[[0,0,0,.030,.040,4],[.004,0,0,.034,.044,4],[.110,0,0,.034,.044,4],[.140,0,0,.026,.032,3],[.160,0,0,.0135,.0135,2],[.176,0,0,.0135,.0135,2]]),k=.002),(-.038,-.002,-.048),(.038,.180,.048),.0014,3200),
 ('orange',U(cyl(0,.180,0,.0165,.020,'y',.0015),nerv(cyl(0,.180,0,.0168,.018,'y',.001),0,.004,.0006,.0006) if 0 else cyl(0,.191,0,.0125,.006,'y',.001),S(box(.006,.212,0,.074,.030,.0220,.0070),box(.040,.199,0,.030,.014,.03,.004)),box(-.028,.204,0,.018,.026,.0200,.0060),cyl(.047,.214,0,.0085,.012,'x',.0012),k=.0030),(-.042,.165,-.022),(.058,.232,.022),.0010,3400),
 ('dark',U(ext(chaik([(.012,.200),(.026,.202),(.030,.180),(.040,.160),(.034,.157),(.021,.176),(.014,.192)],2),-.0070,.0070,'z',.0016),cyl(.0545,.214,0,.0060,.005,'x',.0008)),(.006,.150,-.010),(.062,.224,.010),.0008,1600))
def soies(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; w=.021+.10*np.clip(.034-y,0,.034)*.12; u=np.maximum(np.abs(x)-.040-.08*np.clip(.034-y,0,1),np.abs(z)-.0135-.12*np.clip(.034-y,0,1))
    return np.maximum(u+.0009*np.cos(1500*x)*np.cos(1500*z)+.0010*np.sin(260*x)*np.sin(330*z),np.abs(y-.017)-.017-.0012*np.sin(410*x+200*z))
B('n_brosse',('blue',U(box(0,.043,0,.092,.018,.034,.0075),tube([(-.030,.046,0),(-.075,.060,0),(-.130,.078,0),(-.215,.092,0)],lambda t:.0115+.0035*np.sin(np.pi*np.clip(t*1.1-.1,0,1)),60),k=.010),(-.235,.028,-.022),(.052,.112,.022),.0013,3600),('white',soies,(-.052,-.004,-.026),(.052,.038,.026),.00085,5200))
B('n_lance',('dark',U(cyl(.030,.120,0,.0150,.070,'x',.0020),cyl(.070,.120,0,.0190,.018,'x',.0025),tube([(-.004,.118,0),(-.018,.090,0),(-.026,.050,0),(-.030,.010,0)],.0135,40),cyl(-.031,.002,0,.0155,.020,'y',.0020),k=.006),(-.050,-.012,-.022),(.084,.142,.022),.0011,3600),
 ('orange',U(ext(chaik([(.012,.106),(.024,.106),(.022,.080),(.012,.050),(.004,.050),(.010,.080)],2),-.0060,.0060,'z',.0014),rad(cyl(.0195,0,0,.0018,.014,'z'),1) if 0 else tor(.070,.120,0,.0190,.0026,'x')),(.000,.044,-.024),(.076,.144,.024),.0009,1800),
 ('steel',U(cyl(.0795,.120,0,.0120,.003,'x',.0005)),(.076,.106,-.014),(.083,.134,.014),.0008,500))
if __name__=='__main__':
    import bpy; av=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.read_factory_settings(use_empty=True); out={}
    for n in (av[1].split(',') if av[1]!='tout' else R):
        L=R[n]; tout=lambda p,L=L:min_(*[l[1](p) for l in L])
        for i,(m,f,lo,hi,h,t) in enumerate(L): out[f'{n}@{i}']=piece(f'{n}@{i}',f,lo,hi,h,int(t*.62),m,env=tout if len(L)<7 else f,ao=min(.03,.12*max(b-a for a,b in zip(lo,hi))))
    json.dump(out,open(av[0],'w')); sys.stdout.flush(); os._exit(0)
