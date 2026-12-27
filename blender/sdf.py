# Atelier de modelage par volumes : distances signées -> maillage net, normales franches, ombrage des creux
import numpy as np, math, json, base64, sys, time, os
F=np.float32
def V(*a): return np.array(a,F)
def rotm(rx=0,ry=0,rz=0):
    cx,sx,cy,sy,cz,sz=math.cos(rx),math.sin(rx),math.cos(ry),math.sin(ry),math.cos(rz),math.sin(rz)
    return (np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])).astype(F)
# ---- opérateurs
def U(*f,k=0):
    f=[g for g in _flat(f)]
    def r(p):
        d=f[0](p)
        for g in f[1:]:
            e=g(p)
            d=np.minimum(d,e) if k<=0 else np.minimum(d,e)-np.maximum(k-np.abs(d-e),0)**2/(4*k)
        return d
    return r
def _flat(l):
    for a in l:
        if isinstance(a,(list,tuple)): yield from _flat(a)
        elif a is not None: yield a
def S(a,*b,k=0):
    b=[g for g in _flat(b)]
    def r(p):
        d=a(p)
        for g in b:
            e=-g(p); d=np.maximum(d,e) if k<=0 else np.maximum(d,e)+np.maximum(k-np.abs(d-e),0)**2/(4*k)
        return d
    return r
def I(*f,k=0):
    f=[g for g in _flat(f)]
    def r(p):
        d=f[0](p)
        for g in f[1:]:
            e=g(p); d=np.maximum(d,e) if k<=0 else np.maximum(d,e)+np.maximum(k-np.abs(d-e),0)**2/(4*k)
        return d
    return r
def off(f,t): return lambda p:f(p)-t
def shell(f,t): return lambda p:np.abs(f(p))-t
def at(f,x=0,y=0,z=0,rx=0,ry=0,rz=0,s=1):
    R=rotm(rx,ry,rz); c=V(x,y,z)
    return (lambda p:f((p-c)@R/s)*s) if (rx or ry or rz or s!=1) else (lambda p:f(p-c))
def mir(f,ax=2,c=0): # symétrie
    def r(p): q=p.copy(); q[...,ax]=np.abs(q[...,ax]-c)+c; return f(q)
    return r
def flipz(f):
    return lambda p:f(p*V(1,1,-1))
def rad(f,n,ax='z',ph=0): # n copies autour de l'axe, motif placé sur +premier axe
    i,j={'z':(0,1),'x':(1,2),'y':(2,0)}[ax]
    def r(p):
        a=np.arctan2(p[...,j],p[...,i])-ph; w=2*np.pi/n; m=(a+w/2)%w-w/2+ph*0; R=np.hypot(p[...,i],p[...,j]); q=p.copy(); q[...,i]=R*np.cos(m); q[...,j]=R*np.sin(m); return f(q)
    return r
def lin(f,n,step,ax=2): # n copies espacées de step, à partir de l'origine
    def r(p): q=p.copy(); q[...,ax]-=step*np.clip(np.round(q[...,ax]/step),0,n-1); return f(q)
    return r
def bump(f,g): return lambda p:f(p)+g(p)
# ---- volumes
def box(x,y,z,w,h,d,r=.002,rx=0,ry=0,rz=0):
    b=V(w/2-r,h/2-r,d/2-r)
    def f(p): q=np.abs(p)-b; return np.sqrt((np.maximum(q,0)**2).sum(-1))+np.minimum(q.max(-1),0)-r
    return at(f,x,y,z,rx,ry,rz)
AX={'x':(1,2,0),'y':(0,2,1),'z':(0,1,2)}
def cyl(x,y,z,r,L,ax='z',e=.001,r2=None):
    i,j,k=AX[ax]
    def f(p):
        h=p[...,k]; R=r if r2 is None else r+(r2-r)*np.clip(h/L+.5,0,1)
        a=np.hypot(p[...,i],p[...,j])-R+e; b=np.abs(h)-L/2+e; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-e
    return at(f,x,y,z)
def tor(x,y,z,R,r,ax='z'):
    i,j,k=AX[ax]; return at(lambda p:np.hypot(np.hypot(p[...,i],p[...,j])-R,p[...,k])-r,x,y,z)
def ell(x,y,z,a,b,c):
    s=V(a,b,c); return at(lambda p:(lambda k0,k1:k0*(k0-1)/np.maximum(k1,1e-6))(np.sqrt(((p/s)**2).sum(-1)),np.sqrt(((p/(s*s))**2).sum(-1))),x,y,z)
def seg2(P): return np.array(P,F)
def poly2(P): # distance signée 2D à un polygone
    P=seg2(P); Q=np.roll(P,-1,0)
    def f(a,b):
        d=np.full(a.shape,1e9,F); s=np.zeros(a.shape,bool)
        for (x0,y0),(x1,y1) in zip(P,Q):
            ex,ey=x1-x0,y1-y0; wx,wy=a-x0,b-y0; t=np.clip((wx*ex+wy*ey)/max(ex*ex+ey*ey,1e-12),0,1); d=np.minimum(d,(wx-t*ex)**2+(wy-t*ey)**2)
            if abs(ey)>1e-9: s^=((y0>b)!=(y1>b))&(a<ex*(b-y0)/ey+x0)
        return np.where(s,-1,1)*np.sqrt(d)
    return f
def chaik(P,n=2,closed=True):
    P=np.array(P,float)
    for _ in range(n):
        Q=np.roll(P,-1,0) if closed else P[1:]; A=P if closed else P[:-1]; R=np.empty((2*len(A),P.shape[1])); R[0::2]=A*.75+Q*.25; R[1::2]=A*.25+Q*.75
        P=R if closed else np.concatenate([P[:1],R,P[-1:]])
    return P
def ext(P,z0,z1,ax='z',r=.002,sm=0): # contour extrudé ; (a,b) = (x,y) axe z, (x,z) axe y, (z,y) axe x
    P=chaik(P,sm) if sm else P; g=poly2(P); i,j,k={'z':(0,1,2),'y':(0,2,1),'x':(2,1,0)}[ax]; c,h=(z0+z1)/2,abs(z1-z0)/2
    def f(p): a=g(p[...,i],p[...,j])+r; b=np.abs(p[...,k]-c)-h+r; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-r
    return f
def rev(P,x=0,y=0,z=0,ax='z',r=0): # profil [rayon, hauteur] tourné
    P=[(max(a,-.02) if a>1e-6 else -.02,b) for a,b in P]; g=poly2(P); i,j,k=AX[ax]; return at(lambda p:g(np.hypot(p[...,i],p[...,j]),p[...,k])-r,x,y,z)
def crv(P,n=40): # courbe lissée
    P=np.array(P,float); m=len(P)
    if m<3: return np.linspace(P[0],P[-1],max(2,n//4))
    X=np.concatenate([[2*P[0]-P[1]],P,[2*P[-1]-P[-2]]]); o=[]
    for s in range(m-1):
        a,b,c,d=X[s:s+4]; t=np.linspace(0,1,max(3,n//(m-1)),endpoint=False)[:,None]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.concatenate(o+[P[-1:]])
def tube(P,r,n=40,flat=None): # tuyau à rayon variable r(t) ou constant ; bouts ronds
    Q=crv(P,n).astype(F); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]); L/=L[-1]
    def f(p):
        best=np.full(p.shape[:-1],1e9,F)
        for i in range(len(Q)-1):
            a,b=Q[i],Q[i+1]; e=b-a; w=p-a; t=np.clip((w@e)/max(float(e@e),1e-12),0,1); d=np.sqrt(((w-t[...,None]*e)**2).sum(-1)); u=L[i]+t*(L[i+1]-L[i]); best=np.minimum(best,d-(r(u) if callable(r) else r))
        return best
    return f
def lisse(h,T,n=160): # interpolation cubique monotone des sections
    d=np.diff(h); m=np.diff(T,axis=0)/d[:,None]; g=np.zeros_like(T)
    for k in range(1,len(h)-1):
        a,b=m[k-1],m[k]; w1,w2=2*d[k]+d[k-1],d[k]+2*d[k-1]; ok=a*b>0; g[k]=np.where(ok,(w1+w2)/(w1/np.where(ok,a,1)+w2/np.where(ok,b,1)),0)
    g[0]=m[0]*1.4 if len(h)>2 else m[0]; g[-1]=m[-1]*1.4 if len(h)>2 else m[-1]
    t=np.linspace(h[0],h[-1],n); i=np.clip(np.searchsorted(h,t,side='right')-1,0,len(h)-2); e=((t-h[i])/d[i])[:,None]; D=d[i][:,None]
    return t,(2*e**3-3*e**2+1)*T[i]+(e**3-2*e*e+e)*D*g[i]+(-2*e**3+3*e*e)*T[i+1]+(e**3-e*e)*D*g[i+1]
def loft(ax,secs,r=0,sm=False): # sections superelliptiques [pos,c1,c2,r1,r2,n] ; x:(z,y) y:(x,z) z:(x,y)
    i,j,k={'x':(2,1,0),'y':(0,2,1),'z':(0,1,2)}[ax]; T=np.array([list(s)+[2]*(6-len(s)) for s in secs],float); h=T[:,0]
    if sm: h,U_=lisse(h,T[:,1:]); T=np.concatenate([h[:,None],U_],1); T[:,3:5]=np.maximum(T[:,3:5],.002)
    def f(p):
        t=p[...,k]; g=[np.interp(t,h,T[:,m]).astype(F) for m in range(1,6)]; a=np.abs(p[...,i]-g[0])/g[2]; b=np.abs(p[...,j]-g[1])/g[3]; n=g[4]
        q=(a**n+b**n+1e-9)**(1/n); d=(q-1)*np.minimum(g[2],g[3])*np.where(q>1,1,1); e=np.maximum(h[0]-t,t-h[-1]); return np.where((d>0)&(e>0),np.hypot(d,e),np.maximum(d,e))-r
    return f
def hexa(x,y,z,r,L,ax='z',e=.0006):
    i,j,k=AX[ax]
    def f(p):
        a,b=np.abs(p[...,i]),np.abs(p[...,j]); d=np.maximum(a*.8660254+b*.5,b)-r*.866; h=np.abs(p[...,k])-L/2; return np.hypot(np.maximum(d+e,0),np.maximum(h+e,0))+np.minimum(np.maximum(d,h)+e,0)-e
    return at(f,x,y,z)
def vis(x,y,z,r=.005,ax='z',d=1): # tête de vis à embase
    i='xyz'.index(ax); c=[x,y,z]; a=list(c); b=list(c); a[i]+=d*r*.2; b[i]+=d*r*.9; return U(cyl(*a,r*1.45,r*.4,ax,.0004),hexa(*b,r,r*1.1,ax))
# ---- maillage
def bbox_eval(f,lo,hi,h):
    B=8; lo=np.array(lo,F); n=np.ceil((np.array(hi)-lo)/h/B).astype(int); N=n*B+1; G=np.full(N,1.,F)
    ci=np.stack(np.meshgrid(*[np.arange(k) for k in n],indexing='ij'),-1).reshape(-1,3); c=lo+(ci+.5)*B*h; d=np.concatenate([f(q.astype(F)) for q in np.array_split(c,max(1,len(c)//400000+1))]); act=np.abs(d)<B*h*1.9
    for (a,b,e),v in zip(ci[~act],d[~act]):
        if v<0: G[a*B:a*B+B+1,b*B:b*B+B+1,e*B:e*B+B+1]=-1
    A=ci[act]; o=np.stack(np.meshgrid(*[np.arange(B+1)]*3,indexing='ij'),-1)
    for q in np.array_split(A,max(1,len(A)//600+1)):
        if not len(q): continue
        P=lo+(q[:,None,None,None]*B+o[None])*F(h); v=f(P.astype(F))
        for (a,b,e),w in zip(q,v): G[a*B:a*B+B+1,b*B:b*B+B+1,e*B:e*B+B+1]=w
    return G,lo
def nets(G,lo,h):
    s=G<0; c=np.zeros([k-1 for k in G.shape],np.uint8)
    for a in (0,1):
        for b in (0,1):
            for e in (0,1): c+=s[a:s.shape[0]-1+a,b:s.shape[1]-1+b,e:s.shape[2]-1+e]
    m=(c>0)&(c<8); idx=np.full(m.shape,-1,np.int64); C=np.argwhere(m); idx[m]=np.arange(len(C)); acc=np.zeros((len(C),3),F); cnt=np.zeros(len(C),F)
    for ax in range(3):
        for a in (0,1):
            for b in (0,1):
                o0=np.zeros(3,int); oth=[i for i in range(3) if i!=ax]; o0[oth[0]]=a; o0[oth[1]]=b; o1=o0.copy(); o1[ax]=1
                g0=G[tuple((C+o0).T)]; g1=G[tuple((C+o1).T)]; k=(g0<0)!=(g1<0); t=g0[k]/(g0[k]-g1[k]); pt=np.tile(o0.astype(F),(k.sum(),1)); pt[:,ax]=t; acc[k]+=pt; cnt[k]+=1
    V_=lo+(C+acc/cnt[:,None])*h; Q=[]
    for ax in range(3):
        i,j=[(1,2),(2,0),(0,1)][ax]; sl0=[slice(1,-1)]*3; sl0[ax]=slice(0,-1); sl1=[slice(1,-1)]*3; sl1[ax]=slice(1,None); a=s[tuple(sl0)]; b=s[tuple(sl1)]; e=np.argwhere(a!=b); base=e.copy(); base[:,[k for k in range(3) if k!=ax]]+=1; inside=a[tuple(e.T)]
        def g(u,v): q=base.copy(); q[:,i]-=u; q[:,j]-=v; return idx[tuple(q.T)]
        q=np.stack([g(1,1),g(0,1),g(0,0),g(1,0)],1); q[~inside]=q[~inside][:,::-1]; Q.append(q)
    Q=np.concatenate(Q); return V_.astype(F),Q[(Q>=0).all(1)]
def grad(f,p,e):
    g=np.empty_like(p)
    for a in range(3):
        d=np.zeros(3,F); d[a]=e; g[:,a]=f(p+d)-f(p-d)
    return g/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-12)
def piece(name,f,lo,hi,h,tris,mat,env=None,ao=.03,ang=.90,quiet=False):
    import bpy
    t0=time.time(); G,o=bbox_eval(f,np.array(lo)-2*h,np.array(hi)+2*h,h); P,Q=nets(G,o,h); del G
    if not len(P): raise RuntimeError('vide '+name)
    for _ in range(3):
        d=f(P); P=P-grad(f,P,h*.25)*np.clip(d,-h*.5,h*.5)[:,None]
    T=np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]); n0=len(T)
    me=bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.ravel().astype(np.float32)); me.loops.add(3*len(T)); me.loops.foreach_set('vertex_index',T.ravel().astype(np.int32)); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start',np.arange(0,3*len(T),3,dtype=np.int32)); me.update(calc_edges=True); me.validate()
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob
    tris=int(tris*float(os.environ.get('LEGER','1')))
    if n0>tris:
        for o_ in bpy.context.selected_objects: o_.select_set(False)
        ob.select_set(True); m=ob.modifiers.new('d','DECIMATE'); m.ratio=tris/n0; m.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d')
    me=ob.data; me.calc_loop_triangles(); P=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',P); P=P.reshape(-1,3); T=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',T); T=T.reshape(-1,3)
    fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); ar=np.linalg.norm(fn,axis=1); T=T[ar>1e-12]
    # normale propre à chaque coin : lue un peu vers l'intérieur du triangle, donc arêtes franches
    c=P[T].mean(1); C=P[T]; w=c[:,None]-C; l=np.linalg.norm(w,axis=2,keepdims=True); q=(C+w/np.maximum(l,1e-9)*np.minimum(l*.5,h*1.3)).reshape(-1,3).astype(F); N=grad(f,q,h*.35)
    fn=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-12); FN=np.repeat(fn,3,0); bad=(N*FN).sum(1)<.35; N[bad]=FN[bad]
    # grandes facettes planes : normale exacte de la facette, pondérée par l'aire
    nc=grad(f,c.astype(F),h*.35); n2=grad(f,(C+w*.4).reshape(-1,3).astype(F),h*.35); plat=((n2*np.repeat(nc,3,0)).sum(1)>.9993)&((n2*FN).sum(1)>.9985); N[plat]=FN[plat]
    ar=np.repeat(np.linalg.norm(np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]),axis=1),3)+1e-10
    # regroupe les coins de même sommet et de normale voisine
    v=T.ravel(); order=np.argsort(v,kind='stable'); new=np.full(len(v),-1); PV=[];NV=[]; i=0; vs=v[order]
    st=np.flatnonzero(np.r_[True,vs[1:]!=vs[:-1]]); en=np.r_[st[1:],len(vs)]
    for a,b in zip(st,en):
        k=order[a:b]; reps=[]
        for j in k:
            nj=N[j]
            for r in reps:
                if r[1]@nj>ang: new[j]=r[0]; NV[r[0]]=NV[r[0]]+nj*ar[j]; break
            else: reps.append((len(PV),nj)); new[j]=len(PV); PV.append(P[v[j]]); NV.append(nj*ar[j])
    PV=np.array(PV,F); NV=np.array(NV,F); NV/=np.maximum(np.linalg.norm(NV,axis=1,keepdims=True),1e-9); T=new.reshape(-1,3)
    e=env or f; A=np.zeros(len(PV),F); W=0
    for t,wt in ((.12,.5),(.3,.8),(.6,1),(1,1)):
        s=ao*t; A+=wt*np.clip((s-e(PV+NV*s))/s,0,1); W+=wt
    A=np.clip(1-A/W*1.05,0,1)
    assert len(PV)<65536,(name,len(PV)); lo,hi=PV.min(0),PV.max(0); sp=np.maximum(hi-lo,1e-9)
    b=lambda a:base64.b64encode(a.tobytes()).decode()
    if not quiet: print(f'{name:16s} {mat:8s} brut {n0:7d} final {len(T):6d} tris {len(PV):6d} pts  ao {A.min():.2f}/{A.mean():.2f}  {time.time()-t0:.1f}s',flush=True)
    return {'m':mat,'v':len(PV),'lo':[round(float(x),6) for x in lo],'hi':[round(float(x),6) for x in hi],'p':b(np.round((PV-lo)/sp*65535).astype('<u2')),'n':b(np.round(NV*127).astype('i1')),'a':b(np.round(A*255).astype('u1')),'f':b(T.astype('<u2'))}
