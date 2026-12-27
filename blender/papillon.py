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
# ---------------- boîtier papillon motorisé (z = sens de l'air, entrée côté -z ; carter d'engrenages côté -x), volet, dépôt, pinceau
PC=[(-1,-1),(1,-1),(1,1),(-1,1)]
corps=S(U(cyl(0,0,-.006,.0335,.052,'z',.001),cyl(0,0,-.0290,.0355,.0050,'z',.0020),at(ext(RR(-.045,.045,-.045,.045,.012),0,.010,'z',.0012),0,0,.025),*[cyl(a*.0360,b*.0360,.0215,.0085,.0250,'z',.001) for a,b in PC],
  cyl(-.0420,-.0330,.0020,.0205,.0500,'z',.0040),box(-.0420,0,0,.0240,.0840,.0440,.0060),cyl(.0400,0,0,.0090,.0160,'x',.0015),
  *[box(.0,.0335*s,.004,.004,.010,.036,.001) for s in(-1,1)],cyl(.0180,.0390,.0040,.0062,.0200,'y',.001),k=.0045),
  cyl(0,0,0,.0262,.2,'z',.0001),cyl(0,0,-.0310,.0285,.0060,'z',.002),*[cyl(a*.0360,b*.0360,.02,.0034,.08,'z') for a,b in PC])
B('v_papillon',('alu',corps,(-.070,-.062,-.040),(.056,.058,.042),.0010,9500),
 ('dark',U(S(U(box(-.0600,-.004,0,.0150,.0900,.0480,.0070),box(-.0672,-.004,0,.0050,.0740,.0360,.0040),k=.0015),*[box(-.0702,-.004+.0105*i,0,.0030,.0040,.0300,.0010) for i in range(-3,4)]),
   S(U(box(-.0600,.0420,-.0150,.0170,.0220,.0260,.0024),k=.001),box(-.0600,.0420,-.0290,.0126,.0170,.0300,.0014)),box(-.0600,.0540,-.0200,.0060,.0022,.0120,.0006)),(-.076,-.054,-.032),(-.048,.060,.028),.0008,6200),
 ('steel',U(*[hexa(a*.0360,b*.0360,.0060,.0052,.0050,'z') for a,b in PC],*[cyl(a*.0360,b*.0360,.0088,.0074,.0014,'z',.0003) for a,b in PC],
   *[box(-.0560,y,z,.0220,.0060,.0022,.0006) for y in(-.030,.018) for z in(-.0252,.0252)],cyl(.0180,.0520,.0040,.0044,.0120,'y',.0008),cyl(.0180,.0570,.0040,.0052,.0022,'y',.0008)),(-.070,-.046,-.028),(.046,.060,.028),.0008,3600),
 ('brass',U(*[box(-.0640+.0032*(i%3),.0385+.0062*(i//3),-.0210,.0010,.0010,.0120,.0002) for i in range(6)]),(-.067,.035,-.029),(-.054,.048,-.013),.0005,900))
B('v_volet',('brass',S(cyl(0,0,0,.0259,.0018,'z',.0004),cyl(0,0,0,.0010,.0001,'z')),(-.028,-.028,-.003),(.028,.028,.003),.0007,2200),
 ('steel',U(S(cyl(0,0,0,.0040,.0540,'x',.0004),box(0,0,-.0036,.0500,.0100,.0036,.0002)),*[S(cyl(s*.0100,0,-.0026,.0036,.0024,'z',.0008),box(s*.0100,0,-.0040,.0060,.0009,.0016,.0001),box(s*.0100,0,-.0040,.0009,.0060,.0016,.0001)) for s in(-1,1)]),(-.030,-.006,-.007),(.030,.006,.006),.0005,2200))
def bruit(p,q=1): x,y,z=p[...,0],p[...,1],p[...,2]; a=np.arctan2(y,x); return .5*np.sin(7*a+300*z)+.3*np.sin(17*a-500*z+1)+.2*np.sin(31*a+2)
B('v_crasse',('dark',lambda p:np.maximum(np.maximum(np.abs(np.hypot(p[...,0],p[...,1])-.0262)-(.0006+.00035*bruit(p)),np.abs(p[...,2]+.0030)-(.0075+.0022*bruit(p))),-1),(-.029,-.029,-.015),(.029,.029,.009),.0006,5200))
B('v_crassev',('dark',lambda p:np.maximum(np.maximum(np.abs(p[...,2]+.0010)-.0005,np.hypot(p[...,0],p[...,1])-.0258),(.0195+.0016*bruit(p))-np.hypot(p[...,0],p[...,1])),(-.028,-.028,-.003),(.028,.028,.001),.0005,2600))
def poils(p):
    y=p[...,1]; r=.0068+.0016*np.clip((.024-y)/.024,0,1)-.004*np.clip((.006-y)/.006,0,1)**2; a=np.arctan2(p[...,2],p[...,0]); R=np.hypot(p[...,0],p[...,2])
    return np.maximum(R-r-.0005*np.cos(16*a)-.0003*np.cos(29*a+1),np.abs(y-.0135)-.0135)
B('v_pinceau',('orange',rev([(0,.040),(.0062,.040),(.0070,.052),(.0052,.075),(.0066,.110),(.0060,.150),(.0040,.168),(0,.170)],0,0,0,'y',.0006),(-.009,.036,-.009),(.009,.172,.009),.0009,2600),
 ('steel',S(U(cyl(0,.0330,0,.0074,.0190,'y',.0006),*[tor(0,y,0,.0074,.0006,'y') for y in(.028,.031,.039)])),(-.010,.022,-.010),(.010,.044,.010),.0006,1500),
 ('white',poils,(-.010,-.002,-.010),(.010,.028,.010),.0005,3600))
if __name__=='__main__':
    import bpy; av=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.read_factory_settings(use_empty=True); out={}
    for n in (av[1].split(',') if av[1]!='tout' else R):
        L=R[n]; tout=lambda p,L=L:min_(*[l[1](p) for l in L])
        for i,(m,f,lo,hi,h,t) in enumerate(L): out[f'{n}@{i}']=piece(f'{n}@{i}',f,lo,hi,h,int(t*.62),m,env=tout if len(L)<7 else f,ao=min(.03,.12*max(b-a for a,b in zip(lo,hi))))
    json.dump(out,open(av[0],'w')); sys.stdout.flush(); os._exit(0)
