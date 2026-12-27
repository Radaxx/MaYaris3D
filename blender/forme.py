# Volume de la Yaris III phase 3, profils relevés sur photos. x avant, y haut, z droite (demi-largeur |z|).
import numpy as np
class C1: # courbe cubique monotone par morceaux
    def __init__(s,p):
        p=sorted(p); s.x=np.array([a for a,_ in p],float); s.y=np.array([b for _,b in p],float); h=np.diff(s.x); d=np.diff(s.y)/h; m=np.zeros(len(p)); m[0],m[-1]=d[0],d[-1]
        for i in range(1,len(p)-1):
            if d[i-1]*d[i]>0: w1=2*h[i]+h[i-1]; w2=h[i]+2*h[i-1]; m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i])
        s.h,s.m=h,m
    def __call__(s,t):
        i=np.clip(np.searchsorted(s.x,t)-1,0,len(s.x)-2); h=s.h[i]; u=(t-s.x[i])/h; k=np.clip(u,0,1); a,b=s.y[i],s.y[i+1]; ma,mb=s.m[i],s.m[i+1]
        y=(2*k**3-3*k**2+1)*a+(k**3-2*k**2+k)*h*ma+(-2*k**3+3*k**2)*b+(k**3-k**2)*h*mb
        return y+np.where(u<0,(u)*h*ma,0)+np.where(u>1,(u-1)*h*mb,0)
def ss(a,b,t): k=np.clip((t-a)/(b-a),0,1); return k*k*(3-2*k)
def smax(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k; return np.maximum(a,b)+h*h*k/4
def smin(a,b,k): return -smax(-a,-b,k)
XFW,XRW,YW,RW=1.285,-1.225,.3107,.358
SEC=C1([(.1,.775),(.2,.80),(.26,.817),(.32,.834),(.38,.838),(.45,.8365),(.55,.838),(.66,.843),(.76,.8475),(.83,.844),(.89,.829),(.945,.803),(.99,.772),(1.03,.745),(1.08,.722),(1.2,.676),(1.3,.634),(1.4,.588),(1.46,.558),(1.56,.5)])
LT=C1([(-1.95,.30),(-1.82,.155),(-1.7,.075),(-1.6,.042),(-1.45,.018),(-1.2,.0),(0,0),(1.15,0),(1.3,.008),(1.47,.034),(1.66,.082),(1.8,.135),(2.0,.25)])
UT=C1([(-1.95,.30),(-1.7,.075),(-1.55,.035),(-1.35,.012),(-1.05,0),(0,0),(.43,.018),(.8,.03),(1.1,.048),(1.25,.066),(1.44,.105),(1.6,.15),(1.8,.22),(2.0,.33)])
def Zs(x,y):
    z=SEC(y)-LT(x)*(1-ss(.74,.92,y))-UT(x)*ss(.74,.92,y)
    for c in(XFW,XRW):
        d=np.hypot(x-c,(y-YW)*.97); z=z+.013*(1-ss(.375,.50,d))*(1-ss(.62,.8,y)*.6)
    return z
YH=C1([(1.0,1.046),(1.196,1.018),(1.35,.997),(1.5,.967),(1.65,.930),(1.823,.886),(1.95,.852),(2.05,.822),(2.12,.785),(2.2,.72)])
CH=C1([(1.0,0),(1.2,.0),(1.35,.02),(1.5,.05),(1.65,.115),(1.823,.24),(1.95,.33),(2.1,.4)])
YR=C1([(2.0,.55),(1.196,1.018),(.8,1.246),(.43,1.440),(.36,1.466),(.25,1.4865),(.1,1.500),(-.15,1.509),(-.45,1.510),(-.75,1.501),(-1.01,1.484),(-1.2,1.459),(-1.38,1.428),(-1.5,1.405)])
CR=C1([(-1.5,.05),(-.5,.055),(.2,.05),(.43,.028),(.8,.012),(1.2,0)])
def Yh(x,z): return YH(x)-CH(x)*np.abs(z/.7)**1.65
def Yr(x,z): return YR(x)-CR(x)*np.abs(z/.6)**2.4
def Yt(x,z): return np.maximum(Yh(x,z),Yr(x,z))
XF=C1([(.1,2.0),(.17,2.045),(.22,2.088),(.29,2.105),(.4,2.100),(.5,2.095),(.6,2.093),(.66,2.102),(.74,2.099),(.80,2.074),(.84,2.03),(.9,1.95)])
DF=C1([(0,0),(.15,.0085),(.3,.035),(.45,.086),(.55,.142),(.6,.185),(.66,.265),(.70,.345),(.75,.49),(.85,.9)])
def Xf(y,z): return XF(y)-DF(np.abs(z))
XR=C1([(.1,-1.70),(.2,-1.785),(.3,-1.815),(.42,-1.832),(.53,-1.838),(.60,-1.825),(.645,-1.79),(.68,-1.757),(.76,-1.738),(.87,-1.731),(.93,-1.742),(.975,-1.757),(1.005,-1.742),(1.05,-1.652),(1.2,-1.515),(1.382,-1.352),(1.55,-1.20)])
DL=C1([(0,0),(.3,.02),(.5,.054),(.6,.08),(.7,.13),(.78,.21),(.86,.34)]); DM=C1([(0,0),(.283,.014),(.5,.043),(.6,.066),(.68,.10),(.74,.20),(.8,.34)]); DG=C1([(0,0),(.3,.032),(.49,.092),(.634,.15),(.72,.25)])
def Xr(y,z):
    z=np.abs(z); a=ss(.62,.76,y); b=ss(.99,1.08,y); return XR(y)+DL(z)*(1-a)+DM(z)*a*(1-b)+DG(z)*b
def F(p):
    x,y,z=p[...,0],p[...,1],np.abs(p[...,2]); e=1e-3
    zs=Zs(x,y); f1=(z-zs)/np.sqrt(1+np.clip((Zs(x+e,y)-zs)/e,-4,4)**2+np.clip((Zs(x,y+e)-zs)/e,-4,4)**2)
    yt=Yt(x,z); f2=(y-yt)/np.sqrt(1+np.clip((Yt(x+e,z)-yt)/e,-4,4)**2+np.clip((Yt(x,z+e)-yt)/e,-4,4)**2)
    xf=Xf(y,z); f3=(x-xf)/np.sqrt(1+np.clip((Xf(y,z+e)-xf)/e,-6,6)**2+np.clip((Xf(y+e,z)-xf)/e,-4,4)**2)
    xr=Xr(y,z); f4=(xr-x)/np.sqrt(1+np.clip((Xr(y,z+e)-xr)/e,-6,6)**2+np.clip((Xr(y+e,z)-xr)/e,-4,4)**2)
    a=smax(f1,f2,.075+.045*ss(1.2,1.7,x)); b=smax(f3,f4,.02); a=smax(a,f3,.06+.05*(1-ss(.5,.8,y))); return smax(a,f4,.05)
def grad(p,e=6e-4):
    g=np.stack([F(p+d)-F(p-d) for d in np.eye(3)*e],-1); return g/np.maximum(np.linalg.norm(g,axis=-1,keepdims=True),1e-12)
def project(p,n=4):
    for _ in range(n):
        f=F(p); g=grad(p); p=p-g*np.clip(f,-.02,.02)[...,None]
    return p
def base(h=.01):
    "demi-caisse gauche (z<0) : boîte quadrillée projetée sur le volume"
    lo,hi=np.array([-1.9,.12,-.9]),np.array([2.15,1.56,0]); V=[];T=[];n0=0
    def face(ax,val,flip):
        nonlocal n0
        a,b=[i for i in range(3) if i!=ax]; A=np.linspace(lo[a],hi[a],int((hi[a]-lo[a])/h)+1); B=np.linspace(lo[b],hi[b],int((hi[b]-lo[b])/h)+1); P=np.zeros((len(A),len(B),3)); P[...,a]=A[:,None]; P[...,b]=B[None]; P[...,ax]=val
        i=np.arange(len(A)*len(B)).reshape(len(A),len(B))+n0; q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4)
        if flip:q=q[:,::-1]
        V.append(P.reshape(-1,3)); T.append(np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]])); n0+=P.size//3
    face(2,lo[2],False); face(1,hi[1],True); face(0,lo[0],False); face(0,hi[0],True)
    V=np.concatenate(V);T=np.concatenate(T); _,u,inv=np.unique(np.round(V*1e5).astype(np.int64),axis=0,return_index=True,return_inverse=True); V=V[u];T=inv.ravel()[T]
    core=np.stack([np.clip(V[:,0],-1.2,1.35),np.where(V[:,1]>.9,np.clip(V[:,1],.5,.8),np.clip(V[:,1],.5,.62)),np.zeros(len(V))],1); c2=core.copy(); c2[:,2]=np.clip(V[:,2],-.35,0)
    d=V-c2; a=np.zeros(len(V)); b=np.ones(len(V))
    for _ in range(26):
        m=(a+b)/2; o=F(c2+d*m[:,None])>0; b=np.where(o,m,b); a=np.where(o,a,m)
    P=c2+d*a[:,None]; P[V[:,2]==0,2]=0; n=grad(P[T].mean(1)); fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); w=np.einsum('ij,ij->i',fn,n)<0; T[w]=T[w][:,[0,2,1]]; return P,T
