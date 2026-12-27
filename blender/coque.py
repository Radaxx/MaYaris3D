# Caisse complète : volume (forme.py), découpes et reliefs gravés, puis allègement dans Blender.
import sys,json,time; sys.path.insert(0,'.')
import numpy as np, forme
from forme import F,grad,project,ss
t0=time.time(); A=lambda p:np.array(p,float)
def chaikin(p,n,closed=True):
    for _ in range(n):
        q=np.roll(p,-1,0) if closed else p[1:]; a=p if closed else p[:-1]; r=np.stack([.75*a+.25*q,.25*a+.75*q],1).reshape(-1,p.shape[1]); p=r if closed else np.concatenate([p[:1],r,p[-1:]])
    return p
def frame(d): d=A(d)/np.linalg.norm(d); r=np.cross([0,1,0],d) if abs(d[1])<.9 else A([0,0,1]); r/=np.linalg.norm(r); return r,np.cross(d,r),d
def sdf(poly,p):
    b=np.roll(poly,-1,0)-poly; D=np.full(len(p),9.); G=np.zeros((len(p),2)); ins=np.zeros(len(p),bool)
    for a,e in zip(poly,b):
        w=p-a; t=np.clip((w@e)/max(e@e,1e-12),0,1); v=w-t[:,None]*e; h=np.hypot(*v.T); k=h<D; D=np.where(k,h,D); G[k]=v[k]/np.maximum(h[k],1e-9)[:,None]; c=(a[1]>p[:,1])!=(a[1]+e[1]>p[:,1])
        with np.errstate(divide='ignore',invalid='ignore'): ins^=c&(p[:,0]<e[0]*(p[:,1]-a[1])/e[1]+a[0])
    return np.where(ins,-D,D),G
class M: pass
def affine(V,T,L=.021):
    for _ in range(5):
        E=np.stack([T,np.roll(T,-1,1)],-1); cr=np.linalg.norm(V[E[...,0]]-V[E[...,1]],axis=2)>L
        if not cr.any(): break
        u,inv=np.unique(np.sort(E[cr],1),axis=0,return_inverse=True); I=np.full(cr.shape,-1); I[cr]=inv.ravel()+len(V); M_=(V[u[:,0]]+V[u[:,1]])/2; pl0=(np.abs(V[u[:,0],2])<1e-9)&(np.abs(V[u[:,1],2])<1e-9); M_=forme.project(M_); M_[pl0,2]=0; V=np.concatenate([V,M_]); c=cr.sum(1); out=[T[c==0]]
        q=c==3; t,x=T[q],I[q]; out+=[np.stack([t[:,0],x[:,0],x[:,2]],1),np.stack([x[:,0],t[:,1],x[:,1]],1),np.stack([x[:,2],x[:,1],t[:,2]],1),x]
        for j in range(3):
            q=(c==1)&cr[:,j]; t=T[q]; x=I[q,j]; A_,B_,C_=t[:,j],t[:,(j+1)%3],t[:,(j+2)%3]; out+=[np.stack([A_,x,C_],1),np.stack([x,B_,C_],1)]
            q=(c==2)&~cr[:,j]; t=T[q]; A_,B_,C_=t[:,j],t[:,(j+1)%3],t[:,(j+2)%3]; x=I[q,(j+1)%3]; y=I[q,(j+2)%3]; out+=[np.stack([x,C_,y],1),np.stack([A_,B_,x],1),np.stack([A_,x,y],1)]
        T=np.concatenate(out)
    return V,T
m=M(); m.V,m.T=affine(*forme.base(.0145)); print('base',len(m.V),len(m.T)); m.D=np.zeros(len(m.V)); m.L=np.zeros(len(m.T),int); m.N=grad(m.V); m.K=np.zeros(len(m.V),bool)
def split(s,eps=5e-4):
    s=np.where(np.abs(s)<eps,0,s); m.K=m.K|(s==0); T=m.T; g=np.sign(s)[T]; E=np.stack([T,np.roll(T,-1,1)],-1); cr=(g*np.roll(g,-1,1))<0
    if not cr.any(): return s
    e=np.sort(E[cr],1); u,inv=np.unique(e,axis=0,return_inverse=True); inv=inv.ravel(); a,b=u.T; k=s[a]/(s[a]-s[b]); n0=len(m.V)
    m.V=np.concatenate([m.V,m.V[a]+(m.V[b]-m.V[a])*k[:,None]]); m.D=np.concatenate([m.D,m.D[a]+(m.D[b]-m.D[a])*k]); nn=m.N[a]+(m.N[b]-m.N[a])*k[:,None]; m.N=np.concatenate([m.N,nn/np.linalg.norm(nn,axis=1,keepdims=True)]); s=np.concatenate([s,np.zeros(len(u))]); m.K=np.concatenate([m.K,np.ones(len(u),bool)])
    I=np.full(cr.shape,-1); I[cr]=inv+n0; c=cr.sum(1); keep=c==0; out=[T[keep]]; lab=[m.L[keep]]
    for j in range(3):
        q=(c==1)&cr[:,j]; t=T[q]; x=I[q,j]; A_,B_,C_=t[:,j],t[:,(j+1)%3],t[:,(j+2)%3]; out+=[np.stack([A_,x,C_],1),np.stack([x,B_,C_],1)]; lab+=[m.L[q]]*2
        q=(c==2)&~cr[:,j]; t=T[q]; A_,B_,C_=t[:,j],t[:,(j+1)%3],t[:,(j+2)%3]; x=I[q,(j+1)%3]; y=I[q,(j+2)%3]; out+=[np.stack([x,C_,y],1),np.stack([A_,B_,x],1),np.stack([A_,x,y],1)]; lab+=[m.L[q]]*3
    m.T=np.concatenate(out); m.L=np.concatenate(lab); return s
def field(poly,d,mask=None): # distance signée à la surface d'un tracé vu selon d
    r,u,d=frame(d); P=np.stack([m.V@r,m.V@u],1); lo,hi=poly.min(0)-.12,poly.max(0)+.12; f=m.N@d; q=((P>lo)&(P<hi)).all(1)&(f>.04); s=np.full(len(P),.12)
    w=np.where(q)[0]; D,G=sdf(poly,P[w]); g=np.einsum('ij,ij->i',G[:,:1]*r+G[:,1:]*u,m.N[w]); s[w]=np.clip(D/np.maximum(np.sqrt(np.clip(1-g*g,0,1)),.3),-.12,.12)
    if mask is not None: s=np.maximum(s,mask(m.V))
    return s
DIR=[]
def pl(pts,d,n=2,off=0): r,u,_=frame(d); p=A(pts); q=chaikin(np.stack([p@r,p@u],1),n); DIR.append((q,d)); return q
sxy=lambda p:[(x,y,0) for x,y in p]; szy=lambda p:[(0,y,z) for z,y in p]; sxz=lambda p:[(x,0,z) for x,z in p]
SD,FR,RR,UP=(0,0,-1),(1,0,0),(-1,0,0),(0,1,0)
def inside(s): return s[m.T].max(1)<=0
def drop(q): m.T=m.T[~q]; m.L=m.L[~q]
LB=['paint','capot','glass','black','trim','joint','phare','feu','feub','reflet','verre']; ID={k:i for i,k in enumerate(LB)}
INK=[]
def region(poly,*a,**k):
    if a[0] is None or isinstance(a[0],str): a=([d for q,d in DIR if q is poly][0],)+a
    return region_(poly,*a,**k)
def region_(poly,d,label,depth=0,wall=.006,mask=None,only=None,ink=True,edge=None,soft=False):
    s=split(field(poly,d,mask))
    if depth:
        for k in ((-wall*.33,-wall*.66,-wall) if soft else (-wall,)): split(np.concatenate([field(poly,d,mask)])-k)
        s=field(poly,d,mask); m.D=m.D-depth*(ss(0,wall,-s) if soft else np.clip((-s-6e-4)/(wall-1.2e-3),0,1))
    s=field(poly,d,mask); s=np.where(np.abs(s)<6e-4,0,s); q=inside(s)
    if only is not None: q&=np.isin(m.L,[ID[k] for k in only])
    if label: m.L[q]=ID[label]
    if ink: INK.append((poly,d,mask))
    return s
def gaps(L,w=.0027,wall=.0017,dep=.007):
    g=None
    for poly,d,mask in L: split(field(poly,d,mask))
    G=lambda: np.min([np.abs(field(p,d)) if mk is None else np.maximum(np.abs(field(p,d)),mk(m.V)) for p,d,mk in L],0)
    split(G()-w,3e-4); split(G()-w-wall,3e-4); g=G(); m.D=m.D-dep*np.clip((w+wall-5e-4-g)/(wall-8e-4),0,1); q=(g[m.T]<=w+4e-4).all(1); m.L[q]=ID['joint']; INK.extend(L)
# --- découpe du bas et des passages de roue
yb=forme.C1([(-2,.24),(-1.75,.235),(-1.6,.232),(-.94,.282),(-.52,.252),(-.05,.233),(.53,.208),(.97,.206),(1.5,.17),(1.85,.162),(2.2,.165)])
s=split(yb(m.V[:,0])-m.V[:,1]); drop(inside(-s))
for c in(forme.XFW,forme.XRW):
    f=lambda:np.where(m.V[:,2]<-.3,np.hypot(m.V[:,0]-c,m.V[:,1]-forme.YW)-forme.RW,1.); s=split(f()); drop(inside(s))
    s=split(f()-.012); m.D+=0
# --- creux souples de tôle : joue de bouclier, bas de portes, poignées
region(pl([(1.80,.50,-.65),(1.87,.45,-.62),(1.93,.39,-.57),(1.935,.335,-.565),(1.89,.295,-.60),(1.80,.272,-.65),(1.705,.268,-.70),(1.695,.33,-.705),(1.745,.45,-.68)],(.62,0,-.78)),(.62,0,-.78),None,.020,.055,ink=False,soft=True)
ell=lambda x,y,a,b,t=0,n=28:[(x+a*np.cos(k)*np.cos(t)-b*np.sin(k)*np.sin(t),y+a*np.cos(k)*np.sin(t)+b*np.sin(k)*np.cos(t)) for k in np.linspace(0,2*np.pi,n,endpoint=False)]
HAND=[(-.012,.908,.092,.040,.05),(-.955,.978,.095,.040,.05)]
for x,y,a,b,t in HAND: region(pl(sxy(ell(x,y,a,b,-t)),SD,0),SD,None,.013,.03,ink=False,soft=True)
# --- vitrages
DLO=[(1.138,.945),(1.10,.970),(1.03,1.0),(.937,1.042),(.749,1.154),(.56,1.272),(.40,1.345),(.254,1.392),(.036,1.429),(-.145,1.443),(-.344,1.434),(-.627,1.417),(-.858,1.390),(-1.02,1.369),(-1.05,1.355),(-1.04,1.30),(-1.012,1.194),(-.975,1.105),(-.955,1.083),(-.915,1.074),(-.687,1.060),(-.316,1.037),(-.096,1.022),(.3,.985),(.626,.952),(.75,.937),(.92,.924),(1.035,.921),(1.115,.926)]
region(pl(sxy(DLO),SD),'black',.004,.004)
for g in ([(.655,.985),(.529,.993),(.2,1.018),(-.082,1.042),(-.106,1.186),(-.138,1.347),(-.142,1.424),(.001,1.412),(.239,1.375),(.40,1.327),(.56,1.255),(.605,1.21),(.64,1.07)],[(.705,1.008),(.80,1.03),(.812,1.05),(.74,1.142),(.65,1.212),(.638,1.20),(.675,1.09)],[(-.326,1.060),(-.605,1.076),(-.88,1.092),(-.935,1.112),(-.985,1.21),(-1.02,1.325),(-1.005,1.348),(-.868,1.372),(-.6,1.403),(-.335,1.420),(-.325,1.29)]): region(pl(sxy(g),SD),'glass',ink=False)
WS=[(.418,-.501),(.436,-.27),(.44,0),(.436,.27),(.418,.501),(.677,.557),(.930,.606),(1.17,.640),(1.178,.62),(1.178,0),(1.178,-.62),(1.17,-.640),(.930,-.606),(.677,-.557)]
wm=pl(sxz(WS),UP); region(wm,UP,'black',.002,.0025)
s=split(field(wm,UP)+.026); m.L[inside(s)&(m.L==ID['black'])]=ID['glass']
s=split(np.maximum(field(wm,UP),1.115-m.V[:,0])); m.L[inside(s)&(m.L==ID['glass'])]=ID['black']
cw=pl(sxz([(1.168,-.625),(1.168,.625),(1.212,.62),(1.212,-.62)]),UP,1); region(cw,UP,'trim',.010,.004,ink=False)
RG=[(0,1.386),(-.267,1.386),(-.46,1.381),(-.523,1.369),(-.555,1.345),(-.607,1.248),(-.630,1.166),(-.633,1.115),(-.618,1.088),(-.58,1.077),(-.398,1.064),(-.168,1.054)]
sym=lambda p:p+[(-z,y) for z,y in p[::-1]]
rg=pl(szy(sym(RG)),RR); region(rg,RR,'black',.003,.003); s=split(field(rg,RR)+.032); m.L[inside(s)&(m.L==ID['black'])]=ID['glass']
# --- phares, feux
HD=(.62,.30,-.72); PH=[(1.836,.790,-.383),(1.723,.830,-.459),(1.598,.883,-.555),(1.505,.917,-.625),(1.471,.915,-.666),(1.443,.898,-.708),(1.446,.880,-.723),(1.490,.845,-.736),(1.591,.779,-.736),(1.674,.723,-.712),(1.728,.690,-.688),(1.756,.682,-.670),(1.785,.690,-.642),(1.832,.696,-.585),(1.926,.694,-.470),(1.991,.690,-.405),(1.995,.699,-.393),(1.933,.737,-.387),(1.871,.772,-.381)]
ph=pl(PH,HD); V0=len(m.V); region(ph,HD,'phare',.024,.007); region(pl([(1.968,.706,-.411),(1.872,.760,-.392),(1.755,.795,-.496),(1.650,.826,-.628),(1.672,.785,-.678),(1.702,.740,-.695),(1.752,.698,-.672),(1.826,.710,-.578)],HD,1),HD,'reflet',.012,.006,ink=False)
RD=(-.80,0,-.60); FE=[(-1.388,1.015,-.739),(-1.406,1.021,-.730),(-1.545,1.024,-.688),(-1.638,1.021,-.582),(-1.691,1.015,-.419),(-1.726,1.006,-.286),(-1.739,.988,-.290),(-1.729,.940,-.311),(-1.719,.926,-.358),(-1.702,.917,-.464),(-1.687,.898,-.522),(-1.680,.876,-.543),(-1.672,.833,-.578),(-1.659,.808,-.627),(-1.645,.804,-.653),(-1.606,.826,-.702),(-1.564,.854,-.724),(-1.513,.912,-.750),(-1.446,.968,-.759)]
fe=pl(FE,RD); region(fe,RD,'feu',-.010,.008)
for q in ([(-1.432,.998,-.748),(-1.56,1.003,-.68),(-1.655,1.0,-.585),(-1.676,.942,-.592),(-1.60,.925,-.71),(-1.523,.921,-.747)],[(-1.684,1.0,-.52),(-1.72,.991,-.345),(-1.722,.95,-.37),(-1.697,.948,-.52)]): region(pl(q,RD,1),RD,'feub',.0025,.004,ink=False)
# --- face avant
GR=[(0,.634),(-.175,.652),(-.296,.671),(-.370,.582),(-.451,.480),(-.535,.345),(-.592,.165),(-.547,.185),(-.530,.237),(-.483,.296),(-.453,.306),(-.268,.297),(-.07,.291)]
region(pl(szy(sym(GR)),FR,1),FR,'trim',.040,.012)
SC=(.62,0,-.78); region(pl([(1.790,.584,-.657),(1.776,.578,-.667),(1.747,.491,-.682),(1.712,.374,-.700),(1.690,.285,-.704),(1.707,.270,-.696),(1.76,.290,-.675),(1.768,.393,-.675),(1.778,.486,-.668)],SC,1),SC,'black',.006,.004)
region(pl([(1.775,.446,-.671),(1.826,.435,-.644),(1.840,.407,-.637),(1.828,.356,-.645),(1.793,.313,-.663),(1.745,.29,-.68),(1.75,.36,-.68)],SC,1),SC,'trim',.022,.006)
# --- arrière : écope, jupe noire
region(pl([(-1.712,.483,-.691),(-1.726,.480,-.667),(-1.768,.430,-.547),(-1.768,.415,-.545),(-1.758,.402,-.575),(-1.708,.376,-.684),(-1.694,.376,-.705)],RD,1),RD,'trim',.016,.005)
yj=forme.C1([(0,.374),(.09,.374),(.219,.363),(.477,.336),(.656,.319),(.773,.291),(.9,.26)]); s=split(np.where(m.V[:,0]<-1.45,m.V[:,1]-yj(-m.V[:,2]),1.)); m.L[inside(s)&(m.L==0)]=ID['trim']; w=(m.V[:,0]<-1.45); m.D=m.D-.008*np.where(w,np.clip((yj(-m.V[:,2])-m.V[:,1])/.006,0,1),0)
s=split(np.where(m.V[:,0]<-1.45,yj(-m.V[:,2])-.06-m.V[:,1],-1.)); drop(s[m.T].min(1)>=0)
# --- joints de tôle
FD=[(-.16,1.473),(.068,1.462),(.286,1.428),(.42,1.378),(.57,1.303),(.757,1.185),(.88,1.105),(.94,1.05),(.95,.98),(.932,.928),(.94,.865),(.966,.76),(.950,.613),(.936,.467),(.922,.36),(.895,.318),(.815,.297),(.264,.322),(-.175,.343),(-.155,.40),(-.152,.481),(-.154,.589),(-.163,.724),(-.180,.855),(-.177,.939),(-.164,1.027),(-.195,1.094),(-.262,1.338),(-.258,1.463)]
RDr=[(-.309,1.468),(-.564,1.452),(-.826,1.425),(-1.04,1.397),(-1.10,1.376),(-1.124,1.339),(-1.135,1.281),(-1.150,1.164),(-1.165,1.067),(-1.177,.993),(-1.186,.935),(-1.18,.880),(-1.119,.77),(-1.004,.661),(-.939,.591),(-.893,.475),(-.855,.394),(-.828,.367),(-.785,.360),(-.479,.350)]
HO=[(1.205,-.632),(1.319,-.630),(1.45,-.624),(1.51,-.604),(1.594,-.546),(1.719,-.450),(1.834,-.373),(1.912,-.289),(1.978,-.183),(2.008,-.09)]
hd=pl(sxz(HO+[(x,-z) for x,z in HO[::-1]]),UP,2); s=split(field(hd,UP)); m.L[inside(s)&(m.L==0)]=ID['capot']
TG=[(0,.672),(-.149,.666),(-.294,.656),(-.40,.657),(-.468,.668),(-.495,.70),(-.515,.774),(-.536,.875),(-.60,.95),(-.648,1.026),(-.643,1.09),(-.641,1.166),(-.617,1.25),(-.566,1.349),(-.53,1.378),(-.44,1.40)]
gaps([(pl(sxy(FD),SD),SD,None),(pl(sxy(RDr+FD[18:]),SD),SD,None),(hd,UP,None),(pl(szy(sym(TG)),RR),RR,None),
 (pl(sxy([(1.70,.84),(1.634,.769),(1.556,.692),(1.435,.599),(1.36,.55),(1.36,.1),(2.3,.1),(2.3,.84)]),SD,1),SD,lambda v:v[:,0]-1.628),
 (pl(sxy([(-1.70,.95),(-1.60,.872),(-1.569,.850),(-1.485,.779),(-1.426,.716),(-1.33,.62),(-1.33,.1),(-2.2,.1),(-2.2,.95)]),SD,1),SD,lambda v:-1.562-v[:,0]),
 (pl(sxz([(-1.205,-.475),(-1.205,.475),(-1.5,.475),(-1.5,-.475)]),UP,1),UP,lambda v:-1.24-v[:,0])])
print('gravé',len(m.V),len(m.T),round(time.time()-t0,1))
# --- symétrie, trappe à carburant (côté gauche seulement)
u=np.unique(m.T); r=np.full(len(m.V),-1); r[u]=np.arange(len(u)); m.V,m.D,m.N,m.K,m.T=m.V[u],m.D[u],m.N[u],m.K[u],r[m.T]; n=len(u); z0=np.abs(m.V[:,2])<1e-6; m.N[z0,2]=0; m.N/=np.linalg.norm(m.N,axis=1,keepdims=True)
r=np.where(z0,np.arange(n),n+np.cumsum(~z0)-1); m.V=np.concatenate([m.V,m.V[~z0]*[1,1,-1]]); m.N=np.concatenate([m.N,m.N[~z0]*[1,1,-1]]); m.D=np.concatenate([m.D,m.D[~z0]]); m.K=np.concatenate([m.K,m.K[~z0]]); m.T=np.concatenate([m.T,r[m.T][:,::-1]]); m.L=np.concatenate([m.L,m.L])
q=np.isin(m.L,[ID['phare'],ID['reflet']]); u,iv=np.unique(m.T[q],return_inverse=True); n=len(m.V); m.V=np.concatenate([m.V,m.V[u]]); m.N=np.concatenate([m.N,m.N[u]]); m.D=np.concatenate([m.D,np.full(len(u),.0008)]); m.K=np.concatenate([m.K,np.zeros(len(u),bool)]); m.T=np.concatenate([m.T,iv.reshape(-1,3)+n]); m.L=np.concatenate([m.L,np.full(q.sum(),ID['verre'])])
gaps([(pl(sxy(ell(-1.375,.870,.064,.066)),SD,0),SD,None)])
P=m.V+m.N*m.D[:,None]
fn=np.cross(P[m.T[:,1]]-P[m.T[:,0]],P[m.T[:,2]]-P[m.T[:,0]]); N=np.stack([np.bincount(m.T.ravel(),np.repeat(fn[:,k],3),len(P)) for k in range(3)],1); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); rg_=np.ptp(m.D[m.T],axis=1)<2e-4; fl=np.zeros(len(P),bool); fl[m.T[rg_].ravel()]=True; N[fl]=m.N[fl]
np.savez('coque.npz',P=P,N=N,T=m.T,L=m.L,D=m.D,V=m.V)
# tracés pour la vue transparente
ink=[]; inkc=-1
for poly,d,mk in INK:
    r,u,dd=frame(d); q=np.concatenate([poly,poly[:1]]); o=q[:,:1]*r+q[:,1:]*u+dd*2.4; t=np.zeros(len(o))
    for _ in range(90): t=t+np.clip(F(o-dd*t[:,None])*.7,0,.2)
    x=o-dd*t[:,None]; near=np.array([np.min(((P-p)**2).sum(1)) for p in x])<.014**2; x=x[near&(np.abs(F(x))<.004)&((mk(x)<0) if mk is not None else True)]
    x=x+grad(x)*.0015 if len(x) else x
    if len(x)>3: ink.append(x.round(4).tolist()); inkc=(len(ink)-1) if poly is hd else inkc
json.dump(ink,open('ink.json','w'))

import bpy,base64,struct
from mathutils.bvhtree import BVHTree
from mathutils import Vector
TARGET=int(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else 145000
bpy.ops.wm.read_factory_settings(use_empty=True)
me=bpy.data.meshes.new('caisse'); me.from_pydata(P.tolist(),[],m.T.tolist()); [me.materials.append(bpy.data.materials.new(k)) for k in LB]; me.polygons.foreach_set('material_index',m.L.astype(np.int32)); me.update()
ob=bpy.data.objects.new('caisse',me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
mn=np.full(len(P),99); mx=np.full(len(P),-1); np.minimum.at(mn,m.T.ravel(),np.repeat(m.L,3)); np.maximum.at(mx,m.T.ravel(),np.repeat(m.L,3)); bord=(mn!=mx)|m.K; print('aretes',bord.sum())
E_=np.sort(np.concatenate([m.T[:,[0,1]],m.T[:,[1,2]],m.T[:,[2,0]]]),1); u,c=np.unique(E_,axis=0,return_counts=True); bord[u[c==1].ravel()]=True
g=ob.vertex_groups.new(name='bords'); g.add(np.where(bord)[0].tolist(),1.,'REPLACE'); g.add(np.where(~bord)[0].tolist(),.0,'REPLACE')
hb=BVHTree.FromPolygons([Vector(p) for p in P],m.T.tolist())
d=ob.modifiers.new('d','DECIMATE'); d.ratio=TARGET/len(m.T); d.vertex_group='bords'; d.invert_vertex_group=True; d.vertex_group_factor=60; d.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d')
me=ob.data; Q=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',Q); Q=Q.reshape(-1,3); FT=np.zeros(len(me.polygons)*3,np.int32); me.polygons.foreach_get('vertices',FT); FT=FT.reshape(-1,3); FL=np.zeros(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',FL)
QN=np.zeros_like(Q); er=0
for i,p in enumerate(Q):
    x,_,f,dd=hb.find_nearest(Vector(p)); er=max(er,dd); a,b,c=m.T[f]; w=1/(np.linalg.norm(P[[a,b,c]]-np.array(x),axis=1)+1e-6)**2; QN[i]=(N[[a,b,c]]*w[:,None]).sum(0)
QN/=np.linalg.norm(QN,axis=1,keepdims=True)
lo,hi=Q.min(0),Q.max(0); out={}; q=[]
for i,k in enumerate(LB):
    t=FT[FL==i]
    if not len(t): continue
    u,iv=np.unique(t,return_inverse=True); iv=iv.ravel(); a,b=Q[u].min(0),Q[u].max(0)
    mt=m.T[m.L==i]; f_=fn[m.L==i]; Ni=np.stack([np.bincount(mt.ravel(),np.repeat(f_[:,j],3),len(P)) for j in range(3)],1); Ni/=np.maximum(np.linalg.norm(Ni,axis=1,keepdims=True),1e-12); w_=np.zeros(len(P),bool); w_[mt[np.ptp(m.D[mt],axis=1)<2e-4].ravel()]=True; Ni[w_]=m.N[w_]
    if k in ('paint','capot','phare','reflet'): w_=np.einsum('ij,ij->i',Ni,m.N)<.8; Ni[w_]=m.N[w_]
    bi=BVHTree.FromPolygons([Vector(p) for p in P],mt.tolist())
    for j in u:
        x,_,f,dd=bi.find_nearest(Vector(Q[j])); c_=mt[f]; w=1/(np.linalg.norm(P[c_]-np.array(x),axis=1)+1e-6)**2; v_=(Ni[c_]*w[:,None]).sum(0); QN[j]=v_/max(np.linalg.norm(v_),1e-9)
    out[k]={'lo':a.round(5).tolist(),'hi':b.round(5).tolist(),'v':len(u),'p':base64.b64encode(np.round((Q[u]-a)/(b-a)*65535).astype('<u2').tobytes()).decode(),'n':base64.b64encode(np.round(QN[u]*127).astype('i1').tobytes()).decode(),'f':base64.b64encode(iv.astype('<u2').tobytes()).decode()}; assert len(u)<65536
    q.append({'tag':k,'m':{'capot':'paint','joint':'trim','phare':'black','feu':'redTrim','feub':'plateM','reflet':'steel','verre':'lens'}.get(k,k),'p':Q[u].round(5).ravel().tolist(),'n':QN[u].round(3).ravel().tolist(),'i':iv.tolist()})
json.dump(q+[x for x in json.load(open('old.json')) if x['tag']=='roues'],open('c1.json','w'))
# tables de surface : hauteur (x,z), avant et arrière (y,z), flanc (x,y)
def table(o,d,a0,a1,na,b0,b1,nb,ax):
    a=np.linspace(a0,a1,na); b=np.linspace(b0,b1,nb); G=np.zeros((na*nb,3)); I=[i for i in range(3) if i!=ax]; X,Y=np.meshgrid(a,b,indexing='ij'); G[:,I[0]]=X.ravel(); G[:,I[1]]=Y.ravel(); G[:,ax]=o; t=np.zeros(len(G)); dv=np.eye(3)[ax]*d
    for _ in range(160): t=np.minimum(t+np.clip(F(G+dv*t[:,None])*.8,0,.15),4.5)
    return {'a':[a0,a1,na],'b':[b0,b1,nb],'v':(G[:,ax]+d*t).round(4).tolist()}
tb={'haut':table(1.7,-1,-1.8,2.1,79,0,.8,17,1),'av':table(2.4,-1,.14,.9,39,0,.75,26,0),'ar':table(-2.1,1,.2,1.44,63,0,.75,26,0),'flanc':table(1.1,-1,-1.75,1.9,74,.18,1.46,65,2)}
ink=[[[round(c,4) for c in p] for p in l] for l in ink]
open('coque.js','w').write('// Carrosserie modelée dans Blender d\'après photos (volume, joints, creux, vitrages). Généré, ne pas modifier.\nconst COQUE = '+json.dumps({'m':out,'t':tb,'ink':ink,'inkCapot':inkc},separators=(',',':'))+';\n')
print('final',len(Q),len(FT),{k:len(v['f'])*3//4//6 for k,v in out.items()},'ecart mm',round(er*1000,2),round(time.time()-t0,1))
bpy.ops.wm.save_as_mainfile(filepath=__import__('os').getcwd()+'/carrosserie.blend'); sys.stdout.flush(); __import__('os')._exit(0)
