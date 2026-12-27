# Habitacle de la Yaris III phase 3 : volumes, matières et coutures. Blender -b -P habitacle.py -- sortie.json pièce[,pièce…]
import sys,os,json,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sdf import *
import sdf
def loft(ax,secs,r=0): return sdf.loft(ax,secs,r,True)
def pl(n,d): # demi-espace n·p < d
    n=np.array(n,F); n/=np.linalg.norm(n); return lambda p:p@n-F(d)
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def warp(f,g): return lambda p:f(g(p))
def sillon(d,w,t): return lambda p:t*np.exp(-(d(p)/w)**2) # rainure de largeur w, profondeur t
def line2(P,i,j,closed=False): # distance à une ligne dans un plan
    P=seg2(P); Q=np.roll(P,-1,0) if closed else P[1:]; P=P if closed else P[:-1]
    def f(p):
        a,b=p[...,i],p[...,j]; d=np.full(a.shape,1e9,F)
        for (x0,y0),(x1,y1) in zip(P,Q):
            ex,ey=x1-x0,y1-y0; t=np.clip(((a-x0)*ex+(b-y0)*ey)/max(ex*ex+ey*ey,1e-12),0,1); d=np.minimum(d,(a-x0-t*ex)**2+(b-y0-t*ey)**2)
        return np.sqrt(d)
    return f
def rr(x0,x1,y0,y1,r,n=6): # rectangle arrondi
    o=[]
    for cx,cy,a in ((x1-r,y1-r,0),(x0+r,y1-r,90),(x0+r,y0+r,180),(x1-r,y0+r,270)):
        for k in range(n+1): t=math.radians(a+90*k/n); o.append((cx+r*math.cos(t),cy+r*math.sin(t)))
    return o
def disc(cx,cy,r,n=28,ry=None): return [(cx+r*math.cos(2*math.pi*k/n),cy+(ry or r)*math.sin(2*math.pi*k/n)) for k in range(n)]
def dec(D,P,h=.0015,x0=.5,x1=.85,ax='x',inn=.003,sm=0): # plaque posée sur la surface D, contour P
    return I(off(D,h),lambda p:-(D(p)+inn),ext(P,x0,x1,ax,.0002,sm))
def filet(D,P,w=.0016,h=.0014,i=2,j=1,lim=None,closed=False): # jonc qui suit la surface
    g=line2(P,i,j,closed); f=lambda p:np.hypot(D(p)-h*.3,g(p))-w
    return I(f,lim) if lim else f
R={}
# ============ planche de bord ============
prof=[(1.05,.60),(1.05,1.0),(.98,1.034),(.88,1.05),(.79,1.053),(.735,1.03),(.70,.985),(.677,.93),(.66,.87),(.654,.838),(.662,.822),(.70,.816),(.712,.806),(.706,.79),(.684,.775),(.682,.72),(.70,.62),(.76,.575),(.92,.56)]
corps=ext(prof,-.70,.70,'z',.004,1)
bouts=lambda p:np.abs(p[...,2])-(.698-np.maximum(p[...,1]-.88,0)*.30)
visor_o=loft('x',[[.56,-.36,.962,.170,.104,2.7],[.64,-.36,.964,.176,.104,2.7],[.80,-.355,.955,.172,.090,2.5],[.95,-.35,.94,.15,.06,2.3]])
visor_cut=pl((-1,-.33,0),(-.632-.33*.87)/math.hypot(1,.33)) # auvent plus avancé en haut
visor_i=loft('x',[[.54,-.36,.957,.158,.083,3.2],[.62,-.36,.956,.150,.075,3.6],[.70,-.36,.955,.144,.069,4],[.725,-.36,.955,.143,.068,4]])
pile=ext([(-.155,.975),(.225,.975),(.228,.87),(.222,.81),(.175,.735),(.135,.67),(.12,.55),(-.12,.55),(-.12,.67),(-.13,.735),(-.158,.81)],.636,.86,'x',.012,1)
pile=warp(pile,lambda p:p+np.stack([.10*np.maximum(.80-p[...,1],0)-.05*np.maximum(p[...,1]-.93,0)*4,0*p[...,0],0*p[...,0]],-1).astype(F))
arc=[(-.21,1.043),(-.12,1.047),(-.02,1.048),(.06,1.044),(.13,1.032),(.18,1.017),(.214,1.000)]
bouche=[(-.20,.992),(-.20,1.037),(-.12,1.041),(-.02,1.042),(.055,1.038),(.12,1.025),(.168,1.008),(.196,.992)]
def creux_bouche(p): return ext(bouche,.60,.80,'x',.003)(p)
RV=[(.60,.91),(-.60,.91)]
trous=[cyl(.62,.91,z,.046,.17,'x',.004) for z in(.60,-.60)]
lunette=[tor(.671,.91,z,.049,.007,'x') for z in(.60,-.60)]
niche=ext([(.245,.782),(.665,.782),(.665,.812),(.245,.812)],.60,.735,'x',.004) # tablette passager
gants=line2([(.215,.765),(.66,.765),(.645,.615),(.255,.615)],2,1,True)
pad=line2([(-.68,.838),(-.56,.846),(-.53,.80)],2,1)
def planche(p):
    d=U(corps,k=0)(p); d=np.maximum(d,bouts(p)); D=lambda q:d
    d=U(D,I(visor_o,visor_cut),k=.022)(p); D1=d; d=U(lambda q:D1,pile,k=.016)(p); d=np.minimum(d,U(*lunette)(p))
    for t in [visor_i,creux_bouche,niche,*trous]: d=np.maximum(d,-t(p))
    x,y,z=p[...,0],p[...,1],p[...,2]; s=np.where(x<.76,1,0)
    d=d+s*(sillon(gants,.0022,.0035)(p)*(z>.2)*(y<.78))
    # boîte à gants : poignée en creux
    d=np.maximum(d,-box(.67,.735,.43,.05,.022,.085,.006)(p))
    # contour du coussin gonflable passager, sur le dessus
    d=d+sillon(line2([(.80,.25),(.94,.25),(.94,.58),(.80,.58)],0,2,True),.002,.0025)(p)*(y>1.0)
    # pli de couture du bandeau
    d=d+sillon(line2([(.235,.872),(.66,.872)],2,1),.0028,.004)(p)*s
    return d
R['planche']=lambda:piece('planche',planche,(.55,.55,-.72),(1.06,1.08,.72),.0032,22000,'plas',env=lambda p:np.minimum(planche(p),U(volantW)(p)),ao=.05)
def lamelles(p):
    g=U(lin(box(.752,.999,0,.026,.0022,.44,.0008),5,.0095,1),*[box(.758,1.015,z,.014,.06,.002,.0006) for z in np.arange(-.176,.2,.0335)])
    return I(g,off(creux_bouche,.001))(p)
aer=lambda s:U(rad(box(.678,.026,0,.010,.034,.0030,.0008),6,'x',.5236),tor(.668,0,0,.0425,.0018,'x'))
def grilles(p):
    d=lamelles(p); d=np.minimum(d,box(.745,1.015,.012,.03,.045,.020,.002)(p)); q=p.copy(); q[...,1]-=.91; q[...,2]=np.abs(q[...,2])-.60; d=np.minimum(d,aer(1)(q))
    d=np.minimum(d,rad(cyl(.700,0,.02,.0015,.001,'x'),1,'x')(q)+1); return np.minimum(d,cyl(.712,0,0,.045,.006,'x')(q))
R['grilles']=lambda:piece('grilles',grilles,(.64,.86,-.66),(.78,1.06,.66),.0014,8000,'plas',env=lambda p:np.minimum(planche(p),grilles(p)),ao=.03)
# façade multimédia, bandeau de climatisation, prises
ecran=[(-.125,.905),(-.118,.955),(-.09,.982),(-.05,.990),(.03,.994),(.13,.993),(.20,.986),(.224,.968),(.228,.92),(.224,.868),(.205,.846),(.12,.841),(.0,.841),(-.05,.845),(-.09,.856),(-.118,.875)]
facx=.622
def facade(p):
    f=ext(ecran,facx,.70,'x',.004,1); d=f(p); d=np.maximum(d,-ext(rr(-.0025,.1725,.864,.972,.004),.60,facx+.0025,'x',.0005)(p))
    d=d+sillon(line2(rr(-.036,.206,.852,.984,.012),2,1,True),.0014,.0022)(p); return d
lune=[(-.170,.822),(.232,.822),(.224,.795),(.196,.765),(.15,.740),(.09,.726),(.031,.722),(-.03,.726),(-.09,.740),(-.135,.765),(-.162,.795)]
def clim(p):
    q=p.copy(); q[...,0]-=.10*np.maximum(.80-p[...,1],0); d=ext(lune,.622,.70,'x',.005,1)(q)
    d=np.maximum(d,-ext(rr(-.006,.074,.785,.806,.003),.60,.6235,'x',.0005)(q)); return d
def Q(p): q=p.copy(); q[...,0]-=.10*np.maximum(.80-p[...,1],0); return q
R['facade']=lambda:piece('facade',lambda p:np.minimum(facade(p),clim(p)),(.60,.70,-.19),(.71,1.0,.25),.0017,6000,'scr',env=lambda p:np.minimum(np.minimum(planche(p),facade(p)),clim(p)),ao=.02)
# touches
def touches(p):
    q=Q(p); g=[]
    for z in(-.020,.190):
        g+=[box(facx,.927-.0185*k,z,.006,.0135,.024,.0015) for k in range(4)]
    g+=[box(facx,.940,-.079,.006,.028,.034,.006),box(facx,.887,-.079,.005,.020,.050,.004)]
    d=U(*g)(p); h=[box(.622,.760,.031+s,.006,.0115,.030,.003) for s in(-.068,-.034,0,.034,.068)]+[box(.622,.744,.031+s,.006,.0095,.040,.003) for s in(-.022,.022)]+[cyl(.620,.795,-.128,.0165,.008,'x',.002)]
    return np.minimum(d,U(*h)(q))
def molettes(p):
    q=Q(p); g=[]
    a=[U(cyl(.614,.955,z,.0125,.022,'x',.0015),rad(box(.612,.0125,0,.014,.0012,.0012,.0003),24,'x')) if 0 else cyl(.614,.955,z,.0125,.022,'x',.0015) for z in(-.020,.190)]
    b=[cyl(.616,.782,z,.0165,.022,'x',.002) for z in(-.052,.115)]
    d=np.minimum(U(*a)(p),U(*b)(q)); an=np.arctan2(p[...,1]-.955,np.where(p[...,2]>.085,p[...,2]-.19,p[...,2]+.02)); return d
R['touches']=lambda:piece('touches',touches,(.60,.72,-.16),(.64,.97,.22),.0011,5200,'plas',env=lambda p:np.minimum(facade(p),np.minimum(clim(p),touches(p))),ao=.012)
def argente(p):
    q=Q(p); d=molettes(p); fr=ext(ecran,facx-.0015,.633,'x',.001,1); e=ext(ecran,.55,.70,'x',.001,1)
    d=np.minimum(d,np.maximum(fr(p),-off(e,-.0032)(p))) # cadre de l'écran
    # jonc chromé de l'aérateur central et de l'arc gauche
    d=np.minimum(d,np.maximum(filet(planche0,arc,.0024)(p),np.maximum(p[...,0]-.83,.672-p[...,0]))); d=np.minimum(d,np.maximum(np.maximum(filet(planche0,[(-.660,.965),(-.640,1.0),(-.60,1.022),(-.55,1.034),(-.50,1.040)],.0022)(p),p[...,0]-.83),p[...,2]+.50))
    r=p.copy(); r[...,1]-=.91; r[...,2]=np.abs(r[...,2])-.60
    d=np.minimum(d,U(cyl(.664,0,0,.0115,.012,'x',.003),rad(box(.6715,.024,0,.003,.026,.0014,.0004),6,'x',.5236),tor(.6655,0,0,.0445,.0013,'x'))(r))
    d=np.minimum(d,filet(planche0,rr(-.055,.075,.618,.668,.024),.0022,closed=True)(p)+(p[...,0]>.75)); d=np.minimum(d,box(.690,.735,.43,.004,.012,.07,.0015)(p)); return d
def planche0(p):
    d=np.maximum(corps(p),bouts(p)); D0=d; d=U(lambda q:D0,I(visor_o,visor_cut),k=.022)(p); D1=d; return U(lambda q:D1,pile,k=.016)(p)
R['argente']=lambda:piece('argente',argente,(.59,.60,-.68),(.83,1.07,.68),.0011,10000,'silver',env=lambda p:np.minimum(planche(p),argente(p)),ao=.015)
def prises(p): return U(dec(planche0,rr(-.054,.074,.619,.667,.0235),.0012,x1=.76),)(p)
def prises2(p):
    X=.6235; d=prises(p); d=np.maximum(d,-cyl(X,.643,-.022,.013,.05,'x')(p)); d=np.maximum(d,-box(X-.004,.643,.036,.03,.012,.018,.002)(p)); return np.minimum(d,np.minimum(tor(X-.014,.643,-.022,.0145,.0018,'x')(p),box(X,.643,.036,.02,.004,.012,.001)(p)))
R['prises']=lambda:piece('prises',prises2,(.60,.60,-.07),(.75,.69,.09),.0011,3200,'scr',env=lambda p:np.minimum(planche0(p)+.004,prises2(p)),ao=.012)
# réglages à gauche du volant, colonne, commandes
def gauche(p):
    d=dec(planche0,rr(-.655,-.575,.79,.832,.005),.0015,x1=.75)(p); g=[box(.655,.812,z,.02,.022,.016,.003) for z in(-.640,-.590)]+[cyl(.655,.812,-.615,.010,.02,'x',.002)]
    for k in range(3): g.append(box(.690,.735,-.60+.036*k,.03,.024,.030,.003))
    col=loft('x',[[.445,-.36,.893,.058,.046,3],[.50,-.36,.882,.070,.058,3.2],[.60,-.36,.862,.074,.064,3.2],[.72,-.36,.838,.070,.060,3]]); col=U(col,cyl(.50,.862,-.262,.030,.055,'x',.004),k=.02); col=bump(col,lambda q:.002*np.exp(-((q[...,1]-(.888-(q[...,0]-.45)*.18))/.0014)**2)); col=S(col,cyl(.44,.862,-.262,.0235,.12,'x'))
    return min_(d,U(*g)(p),col(p))
def min_(*a):
    d=a[0]
    for b in a[1:]: d=np.minimum(d,b)
    return d
R['gauche']=lambda:piece('gauche',gauche,(.43,.70,-.67),(.74,.96,-.22),.0019,7000,'plas',env=lambda p:np.minimum(planche0(p),gauche(p)),ao=.03)
# ============ volant (repère propre) ============
def jante(p):
    y,z=p[...,1],p[...,2]; a=np.arctan2(y,z); R0=.182-.010*np.exp(-((a+np.pi/2)/.42)**2); r=.0148+.0022*(np.exp(-((np.abs(np.abs(a)-0)-.45)/.22)**2)*(y>0)+np.exp(-((np.pi-np.abs(a)-.45)/.22)**2)*(y>0))
    d=np.hypot((np.hypot(y,z)-R0)*.96,p[...,0])-r; return d+.0012*np.exp(-((np.hypot(y,z)-R0+.0148)/.0011)**2)
moyeu=lambda p:U(loft('x',[[-.050,0,-.002,.040,.038,2.1],[-.046,0,-.002,.066,.063,2.2],[-.034,0,-.002,.081,.078,2.3],[-.010,0,-.002,.085,.082,2.4],[.022,0,0,.066,.064,2.2],[.05,0,0,.050,.050,2]]),k=0)(p)
def branche(p):
    q=p.copy(); q[...,2]=np.abs(q[...,2]); X=-.012+.05*np.clip(np.hypot(q[...,1],q[...,2])-.09,0,.1)*2; q[...,0]=q[...,0]-X*0
    a=ext([(.05,.034),(.12,.026),(.176,.020),(.176,-.022),(.13,-.028),(.05,-.05)],-.018,.006,'x',.005,1); b=ext([(0,-.06),(.030,-.06),(.030,-.10),(.028,-.178),(0,-.178)],-.012,.006,'x',.005); return U(a,b,k=.012)(q)
def volantW(p): # position monde, pour l'occlusion
    q=(p-V(.41,.91,-.36))@rotm(0,0,-.35); return min_(jante(q),moyeu(q))
R['volant_cuir']=lambda:piece('volant_cuir',jante,(-.03,-.21,-.21),(.03,.21,.21),.0024,7000,'cuir',env=lambda p:min_(jante(p),moyeu(p),branche(p)),ao=.03)
R['volant_moyeu']=lambda:piece('volant_moyeu',lambda p:U(lambda q:moyeu(q)+.0016*np.exp(-((np.hypot(q[...,1]/.96+.002,q[...,2])-.079)/.0012)**2)*(q[...,0]<-.012)*0,branche,k=.003)(p),(-.06,-.19,-.19),(.06,.10,.19),.0022,6000,'plas',env=lambda p:min_(jante(p),moyeu(p),branche(p)),ao=.03)
def vlaque(p):
    q=p.copy(); q[...,2]=np.abs(q[...,2]); a=ext([(.088,.030),(.148,.024),(.156,.016),(.154,-.018),(.140,-.026),(.098,-.036)],-.024,-.010,'x',.003,1)
    b=tube([(-.020,.036,.086),(-.021,-.01,.090),(-.020,-.05,.076),(-.018,-.088,.048),(-.016,-.125,.036),(-.010,-.165,.036)],lambda t:.0058-.0018*t,30); return min_(a(q),b(q))
R['volant_laque']=lambda:piece('volant_laque',vlaque,(-.035,-.18,-.17),(.0,.05,.17),.0013,5000,'scr',env=lambda p:min_(moyeu(p),branche(p),vlaque(p)),ao=.012)
def vtouch(p):
    q=p; L=[box(-.0245,.014-.0155*k,-.124+dz,.004,.0125,.020,.002) for k in range(3) for dz in(-.0115,.0115)]; Rr=[tor(-.0245,.006,.122,.0125,.0035,'x'),cyl(-.0245,.006,.122,.0065,.005,'x',.0015)]+[box(-.0245,-.019,.122+dz,.004,.010,.019,.002) for dz in(-.011,.011)]; return U(*L,*Rr)(q)
R['volant_touches']=lambda:piece('volant_touches',vtouch,(-.031,-.03,-.15),(-.018,.03,.15),.001,2600,'plas',env=lambda p:min_(vlaque(p),vtouch(p)),ao=.008)
def ellan(a,b,cy=0,cz=0,w=.0026,n=40):
    P=disc(cz,cy,a,n,b); return line2(P,2,1,True),w
def embleme(p):
    d=1e3
    for g,w in(ellan(.0275,.0185),ellan(.0092,.0178,.0004),ellan(.0185,.0062,.0095)):
        d=np.minimum(d,np.hypot(np.maximum(np.abs(p[...,0]+.0515)-.0012,0),np.maximum(g(p)-w+.0008,0))-.0008)
    ins=box(-.0125,-.128,0,.004,.075,.050,.0015); return np.minimum(d,ins(p))
R['volant_argent']=lambda:piece('volant_argent',embleme,(-.056,-.17,-.032),(-.008,.025,.032),.0008,3600,'silver',env=lambda p:min_(moyeu(p),embleme(p)),ao=.006)
# ============ sièges (z=0 au centre du siège) ============
def cotes_(u,lat,u0,u1,pas,larg): # nervures cousues en travers
    m=sstep(u0-.004,u0+.004,u)*(1-sstep(u1-.004,u1+.004,u))*(1-sstep(larg-.004,larg+.002,np.abs(lat))); t=(u-u0)/pas; return m*.0042*np.exp(-((t-np.round(t))*pas/.0032)**2)
LW=lambda u,a,b,c:a+b*u+c*u*u
def couture(lat,w): return .0045*np.exp(-((np.abs(lat)-w)/.0030)**2)
assise0=lambda p:U(loft('x',[[-.31,0,.475,.19,.055,3],[-.24,0,.480,.215,.072,3.4],[0,0,.490,.225,.080,3.6],[.18,0,.510,.226,.080,3.4],[.245,0,.512,.222,.070,3],[.285,0,.505,.205,.045,2.6]]),mir(loft('x',[[-.27,.200,.520,.030,.040,2.4],[-.10,.208,.543,.040,.050,2.4],[.12,.212,.556,.040,.050,2.4],[.24,.205,.548,.032,.042,2.4],[.28,.195,.535,.018,.024,2.2]])),k=.035)(p)
def assise(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; w=.150+.02*sstep(-.3,.25,x); up=(y>.50)
    return assise0(p)+up*(cotes_(x,z,-.04,.262,.0185,w-.006)+couture(z,w)*(x<.275)+.0038*np.exp(-((x+.075)/.003)**2)*(np.abs(z)<w))
TL=.33; PV0=V(-.275,.50,0)
def loc(p): return (p-PV0)@rotm(0,0,TL) # repère du dossier : y vers le haut du dossier, x vers l'avant
dos0=lambda q:U(loft('y',[[-.02,.0,0,.055,.19,3],[.08,.0,0,.070,.215,3.4],[.30,.005,0,.064,.225,3.4],[.46,.0,0,.055,.205,3.2],[.56,-.004,0,.044,.165,2.8],[.605,-.008,0,.022,.125,2.4]]),mir(loft('y',[[.04,.045,.185,.030,.038,2.4],[.16,.062,.200,.042,.042,2.4],[.32,.064,.205,.042,.040,2.4],[.44,.046,.190,.030,.036,2.4],[.53,.025,.165,.016,.022,2.2]])),k=.035)(q)
def dos(p):
    q=loc(p); x,y,z=q[...,0],q[...,1],q[...,2]; w=.140-.02*np.clip((y-.35)/.2,0,1); av=(x>.02); d=dos0(q)+av*(cotes_(y,z,.10,.47,.0185,w-.006)+couture(z,w)*(y<.52)+.0038*np.exp(-((y-.505)/.003)**2)*(np.abs(z)<w))
    tete=loft('y',[[.655,.006,0,.030,.090,2.6],[.675,.010,0,.044,.118,2.8],[.74,.012,0,.047,.124,2.9],[.80,.006,0,.040,.112,2.7],[.832,.0,0,.020,.080,2.3]]); t=tete(q)+.003*np.exp(-((z*0+x-.012)/.0022)**2); return np.minimum(d,t)
siegeE=lambda p:min_(assise(p),dos(p))
R['siege']=lambda:piece('siege',siegeE,(-.62,.38,-.26),(.30,1.36,.26),.0033,17000,'cloth',ao=.08)
def siegeP(p):
    q=loc(p); d=mir(ext([(-.33,.36),(.20,.36),(.25,.395),(.255,.45),(.10,.445),(-.20,.50),(-.33,.52)],.215,.245,'z',.008,1))(p) # flasques
    d=np.minimum(d,box(-.02,.40,0,.50,.05,.40,.02)(p)); d=np.minimum(d,mir(box(-.066,.30,0,.012,.40,.0,.0))(q)+1); d=np.minimum(d,ext(rr(-.16,.16,.08,.50,.04),-.082,-.058,'x',.008)(q)); d=np.minimum(d,box(.02,.418,-.252,.16,.018,.014,.005)(p)); d=np.minimum(d,cyl(-.265,.50,-.250,.035,.016,'z',.004)(p)); return np.minimum(d,mir(box(0,.60,.052,.026,.018,.030,.005))(q))
R['siege_plas']=lambda:piece('siege_plas',siegeP,(-.55,.34,-.27),(.28,1.12,.27),.0032,4200,'plas',env=lambda p:min_(siegeE(p),siegeP(p)),ao=.05)
def siegeA(p):
    q=loc(p); d=mir(cyl(.004,.63,.052,.0058,.12,'y'))(q); d=np.minimum(d,mir(box(-.02,.298,.17,.62,.022,.040,.004))(p)); return np.minimum(d,mir(U(box(.20,.33,.17,.05,.07,.012,.003),box(-.26,.34,.17,.05,.09,.012,.003)))(p))
R['siege_argent']=lambda:piece('siege_argent',siegeA,(-.55,.28,-.2),(.32,1.2,.2),.0022,3000,'silver',env=lambda p:min_(siegeE(p),siegeA(p)),ao=.05)
def boucle(p): return min_(tube([(-.10,.40,.262),(-.09,.52,.252),(-.082,.60,.243)],.010,16)(p),box(-.080,.605,.241,.030,.062,.022,.004,rz=-.15)(p))
R['siege_boucle']=lambda:piece('siege_boucle',boucle,(-.13,.38,.22),(-.05,.66,.28),.0018,1600,'plas',env=lambda p:min_(siegeE(p),boucle(p)),ao=.03)
R['siege_rouge']=lambda:piece('siege_rouge',box(-.0755,.6355,.241,.018,.010,.016,.002,rz=-.15),(-.09,.62,.23),(-.06,.65,.255),.001,300,'rouge',ao=.01)
# ============ banquette ============
def banquette(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; a=loft('x',[[-1.03,0,.485,.56,.045,6],[-.95,0,.495,.60,.058,7],[-.72,0,.505,.615,.062,7],[-.58,0,.505,.605,.055,6],[-.535,0,.495,.58,.030,4]])(p)
    up=(y>.52); a=a+up*(.004*np.exp(-((np.abs(z)-.115)/.003)**2)+.004*np.exp(-((np.abs(z)-.50)/.003)**2)+(cotes_(x,np.abs(z)-.305,-.90,-.565,.0205,.16)))
    q=(p-V(-.945,.52,0))@rotm(0,0,.36); X,Y=q[...,0],q[...,1]; b=loft('y',[[-.03,0,0,.050,.58,6],[.05,0,0,.066,.61,7],[.35,0,0,.060,.60,7],[.50,-.004,0,.046,.575,6],[.545,-.010,0,.022,.54,4]])(q)
    b=b+(X>.02)*(.004*np.exp(-((np.abs(z)-.115)/.003)**2)+.004*np.exp(-((np.abs(z)-.50)/.003)**2)+cotes_(Y,np.abs(z)-.305,.08,.44,.0205,.16)); b=np.maximum(b,-(np.abs(z-.118)-.0022))
    r=q.copy(); r[...,2]=np.abs(r[...,2]); t=loft('y',[[.575,0,.325,.026,.092,2.7],[.60,.004,.325,.040,.115,2.9],[.68,.002,.325,.038,.112,2.9],[.715,0,.325,.018,.080,2.4]])(r); t=np.minimum(t,loft('y',[[.565,0,0,.022,.075,2.7],[.58,0,0,.034,.095,2.9],[.63,0,0,.032,.092,2.9],[.655,0,0,.016,.066,2.4]])(q)); return min_(a,b,t)
R['banquette']=lambda:piece('banquette',banquette,(-1.30,.42,-.63),(-.51,1.21,.63),.0044,15000,'cloth',ao=.08)
def arr(p): # tiges d'appuie-tête, boucles
    q=(p-V(-.945,.52,0))@rotm(0,0,.36); r=q.copy(); r[...,2]=np.abs(np.abs(r[...,2])-.325)-0; return np.minimum(at(cyl(0,.56,.045,.0055,.08,'y'))(r) if 0 else cyl(0,.56,.045,.0055,.08,'y')(r),mir(cyl(0,.55,.045,.005,.06,'y'))(q))
R['banquette_tiges']=lambda:piece('banquette_tiges',arr,(-1.25,.95,-.42),(-1.05,1.12,.42),.0014,2400,'silver',env=lambda p:min_(banquette(p),arr(p)),ao=.03)
# ============ console ============
tunnel=loft('x',[[-.55,0,.31,.125,.10,4],[-.10,0,.36,.112,.125,5],[.18,0,.385,.108,.135,5],[.42,0,.395,.110,.135,5],[.56,0,.39,.115,.135,5],[.70,0,.42,.125,.16,5],[.80,0,.46,.13,.18,5]])
def console(p):
    d=tunnel(p); d=np.maximum(d,-cyl(.555,.53,0,.041,.09,'y',.004)(p)); d=np.maximum(d,-ext(rr(-.30,.20,-.078,-.018,.02),.468,.60,'y',.003)(p)); d=np.maximum(d,-ext(rr(.02,.20,.0,.085,.012),.488,.60,'y',.003)(p)); d=np.maximum(d,-ext(rr(-.40,-.12,.0,.085,.015),.43,.60,'y',.004)(p))
    d=np.maximum(d,-ext(rr(.275,.445,-.058,.058,.02),.46,.60,'y',.004)(p)); d=np.minimum(d,U(*[box(.075+.06*k,.4895,.028+.03*j,.054,.006,.026,.003) for k in(0,1) for j in(0,1)])(p)); return d
R['console']=lambda:piece('console',console,(-.56,.24,-.14),(.81,.65,.14),.0032,8000,'plas',env=lambda p:min_(console(p),planche0(p)),ao=.05)
def levier(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; c=.356+.18*(y-.52); t=np.clip((y-.515)/.13,0,1); w=.046*(1-t)**.75+.0125; pli=.0042*np.sin(t*21+1.2*np.sin(3*np.arctan2(z,x-c)))*(1-t*.75)*np.minimum(t*8,1); ax=np.abs(x-c)/(w*1.42-.42*w*t+pli); az=np.abs(z)/(w+pli); n=3.2-1.2*t; d=((ax**n+az**n+1e-9)**(1/n)-1)*w; return np.maximum(d*.75,np.maximum(.50-y,y-.632))
R['soufflet']=lambda:piece('soufflet',levier,(.26,.495,-.075),(.46,.64,.075),.0016,6500,'cuir',env=lambda p:min_(levier(p),console(p)),ao=.03)
POM=rev([(0,.040),(.012,.0385),(.020,.033),(.0245,.022),(.0245,.012),(.021,.0),(.0165,-.012),(.0145,-.026),(.0145,-.040),(0,-.040)],0,0,0,'y',.0006)
pom=at(POM,.394,.672,0,rz=-.18)
def levierA(p):
    d=np.maximum(np.maximum(ext(rr(.262,.458,-.071,.071,.030),.516,.531,'y',.003)(p),-ext(rr(.279,.441,-.054,.054,.020),.45,.60,'y',.002)(p)),-1e3); q=(p-V(.394,.672,0))@rotm(0,0,-.18); d=np.minimum(d,rev([(0,.0412),(.0115,.0398),(.0205,.034),(.0252,.0235),(.0253,.0195),(.0243,.0195),(0,.0195)],0,0,0,'y',.0002)(q)); d=np.minimum(d,cyl(0,-.0405,0,.0158,.006,'y',.001)(q))
    e=cyl(.128,.566,-.048,.0115,.010,'x',.003); return np.minimum(d,at(e)(p))
R['levier_argent']=lambda:piece('levier_argent',levierA,(.11,.50,-.08),(.47,.73,.08),.0013,6000,'silver',env=lambda p:min_(levier(p),console(p),levierA(p)),ao=.02)
frein=lambda p:min_(tube([(.122,.566,-.048),(.05,.552,-.048),(-.03,.532,-.048),(-.10,.51,-.048),(-.22,.47,-.048)],lambda t:.0145-.0025*np.exp(-((t-.42)/.12)**2),24)(p),pom(p))
R['levier_cuir']=lambda:piece('levier_cuir',frein,(-.24,.45,-.07),(.43,.72,.03),.002,4200,'cuir',env=lambda p:min_(frein(p),console(p),levier(p)),ao=.03)
# ============ portes (côté droit, miroir à gauche) ============
def zdec(p): q=p.copy(); y=p[...,1]; q[...,2]=p[...,2]+.30*np.maximum(y-.82,0)+.02*np.maximum(.55-y,0); return q
def bosse(P,z,k,r=.02,sm=1): return ext(P,z,.76,'z',r,sm)
def porteav0(p):
    q=zdec(p); a=ext([(-.165,.30),(.52,.30),(.62,.36),(.69,.52),(.715,.80),(.70,.935),(.62,.985),(-.13,.985),(-.165,.94)],.712,.772,'z',.018,1); b=bosse([(-.12,.645),(.02,.66),(.20,.715),(.38,.790),(.44,.815),(.43,.775),(.30,.68),(.10,.600),(-.12,.575)],.655,0,.014); c=bosse([(-.13,.31),(.38,.31),(.36,.43),(.24,.50),(.0,.485),(-.13,.46)],.668,0,.02); s=cyl(.50,.475,.725,.092,.07,'z',.012); return U(a,b,c,s,k=.018)(q)
def porteav(p):
    q=zdec(p); d=porteav0(p); x,y,z=q[...,0],q[...,1],q[...,2]
    d=np.maximum(d,-ext([(.335,.835),(.40,.80),(.50,.80),(.535,.835),(.525,.875),(.47,.895),(.39,.885)],.60,.735,'z',.006,2)(q)) # cuvette de poignée
    d=np.maximum(d,-box(-.02,.645,.690,.13,.05,.035,.01,rz=.09)(q)); d=np.maximum(d,-ext([(-.10,.425),(.33,.425),(.335,.405),(-.10,.395)],.60,.715,'z',.004)(q)*1); d=np.maximum(d,-cyl(.50,.475,.680,.076,.02,'z',.003)(q))
    d=d+.003*np.exp(-(line2([(-.17,.56),(.02,.585),(.18,.65),(.31,.735),(.34,.80),(.33,.875),(.42,.93),(.71,.93)],0,1)(q)/.003)**2)*(z<.74); return d
R['porteav']=lambda:piece('porteav',porteav,(-.18,.29,.60),(.73,1.0,.80),.0034,9000,'plas',ao=.05)
def portear0(p):
    q=zdec(p); a=ext([(-.80,.50),(-.70,.42),(-.62,.32),(-.215,.30),(-.20,.36),(-.20,.94),(-.23,.985),(-.86,.985),(-.90,.95),(-.90,.62)],.712,.772,'z',.018,1); b=bosse([(-.80,.62),(-.55,.66),(-.36,.735),(-.31,.735),(-.34,.68),(-.50,.60),(-.80,.55)],.665,0,.014); c=bosse([(-.60,.33),(-.25,.32),(-.25,.44),(-.36,.47),(-.58,.45)],.682,0,.02); return U(a,b,c,k=.018)(q)
def portear(p):
    q=zdec(p); d=portear0(p); z=q[...,2]; d=np.maximum(d,-ext([(-.44,.835),(-.38,.80),(-.29,.80),(-.26,.835),(-.27,.875),(-.32,.895),(-.40,.885)],.60,.735,'z',.006,2)(q)); d=np.maximum(d,-box(-.66,.628,.695,.13,.045,.03,.01,rz=.12)(q)); return d+.003*np.exp(-(line2([(-.90,.55),(-.60,.60),(-.44,.70),(-.43,.80),(-.44,.875),(-.35,.93),(-.20,.93)],0,1)(q)/.003)**2)*(z<.74)
R['portear']=lambda:piece('portear',portear,(-.91,.29,.60),(-.19,1.0,.80),.0034,6500,'plas',ao=.05)
def porteA(p):
    q=zdec(p); g=[]
    for x in(.44,-.35): g+=[tube([(x+.045,.850,.722),(x+.02,.852,.706),(x-.03,.846,.705),(x-.055,.838,.718)],lambda t:.0065+.003*np.sin(t*3.14),14)]
    g+=[tor(.50,.475,.6885,.081,.0022,'z')]; return U(*g)(q)
R['portes_argent']=lambda:piece('portes_argent',porteA,(-.42,.36,.64),(.60,.90,.76),.0015,3600,'silver',env=lambda p:min_(porteav(p),portear(p),porteA(p)),ao=.03)
TOUCHES=[0]
def porteT(p):
    TOUCHES[0]=1; d=porteS(p); TOUCHES[0]=0; return d
R['portes_touches']=lambda:piece('portes_touches',porteT,(-.64,.62,.62),(.30,.80,.70),.0015,1400,'plas',env=lambda p:min_(porteS(p),porteT(p)),ao=.012)
def porteS(p):
    q=zdec(p); g=[rad(cyl(.0,0,0,.001,.001),1)]; x,y,z=q[...,0],q[...,1],q[...,2]; r=np.hypot(x-.50,y-.475); hp=np.maximum(np.maximum(r-.077,np.abs(z-.690)-.003),.0016-np.minimum(np.abs((x*.7071+y*.7071+5)%.008-.004)+np.abs((x*.7071-y*.7071+5)%.008-.004),1)*0-1); hp=np.maximum(np.maximum(r-.0775,np.abs(z-.690)-.003),-1e3)+.0011*np.cos(r*2*np.pi/.0085); a=ext([(.05,.690),(.20,.733),(.34,.785),(.352,.772),(.22,.700),(.07,.660)],.641,.70,'z',.003,1)(q); sw=[box(.12+.052*k,.7055+.0165*k,.6400,.036,.018,.008,.0025,rz=.31) for k in range(2)]+[box(.225,.738,.6400,.030,.014,.008,.0025,rz=.33),box(-.60,.655,.655,.036,.016,.024,.0025,rz=.2)]; return U(*sw)(q) if TOUCHES[0] else min_(hp,a)
R['portes_noir']=lambda:piece('portes_noir',porteS,(-.64,.38,.62),(.60,.82,.73),.0015,4200,'scr',env=lambda p:min_(porteav(p),porteS(p)),ao=.02)
# ============ plancher, seuils, coffre ============
def plancher(p):
    x,y,z=p[...,0],p[...,1],p[...,2]; a=np.abs(z); H=.245+.09*(1-sstep(.10,.17,a))*sstep(-1.0,-.4,x)+.30*sstep(.74,1.0,x)+.19*sstep(-.50,-.62,x)*0+.17*(1-sstep(-.62,-.52,x)); H=H+.05*sstep(.60,.66,a)
    t=((x>-.02)&(x<.70)&(a>.17)&(a<.58))*1.; H=H+.006*sstep(.0,.004,np.minimum(np.minimum(x+.01,.69-x),np.minimum(a-.175,.575-a))); return np.maximum(np.maximum((y-H)*.72,H-.018-y),np.maximum(np.maximum(a-.70,x-1.0),-1.10-x))
R['plancher']=lambda:piece('plancher',plancher,(-1.12,.20,-.71),(1.01,.62,.71),.0062,6500,'tapis',env=lambda p:min_(plancher(p),console(p),np.minimum(siegeE(p+V(0,0,.36)),siegeE(p-V(0,0,.36)))),ao=.12)
def passepoil(p):
    q=p.copy(); q[...,2]=np.abs(q[...,2]); P=[(x,.2525,z) for x,z in rr(-.008,.688,.177,.573,.03,5)]; P.append(P[0]); return tube(P,.0030,len(P)*2)(q)
R['passepoil']=lambda:piece('passepoil',lambda p:np.maximum(passepoil(p),-1e3),(-.02,.24,-.59),(.70,.27,.59),.0021,3600,'fil',ao=.01)
def tablette(p): # cache-bagages et garnitures de coffre
    x,y,z=p[...,0],p[...,1],p[...,2]; d=ext([(-1.18,-.585),(-1.18,.585),(-1.50,.56),(-1.60,.50),(-1.62,0),(-1.60,-.50),(-1.50,-.56)],.985,1.005,'y',.006,1)(p); d=d+.0025*(np.abs((x*50)%1-.5)<.12)*(np.abs(z)<.48)*(x<-1.24)*(x>-1.54); f=box(-1.36,.50,0,.62,.018,1.02,.006)(p); s=mir(ext([(-1.06,.50),(-1.10,.98),(-1.28,.99),(-1.34,1.045),(-1.60,1.045),(-1.70,.90),(-1.70,.50)],.60,.625,'z',.01,1))(p); return min_(d,f,s)
R['tablette']=lambda:piece('tablette',tablette,(-1.73,.48,-.64),(-1.04,1.06,.64),.0046,6500,'tapis',ao=.10)
def seuils(p):
    q=zdec(p); a=ext([(-.19,.30),(-.165,.30),(-.165,.985),(-.19,.985)],.735,.775,'z',.003)(q); b=box(.02,.318,.690,1.45,.045,.075,.012)(q); c=ext([(.70,.30),(.86,.30),(.90,.60),(.86,.90),(.74,.96),(.715,.80),(.69,.52)],.735,.765,'z',.01)(q); return min_(a,b,c)
R['portes_seuils']=lambda:piece('portes_seuils',seuils,(-.75,.27,.62),(.92,1.0,.80),.0042,2600,'plas',env=lambda p:min_(porteav(p),portear(p),seuils(p)),ao=.05)
# pédales, rétroviseur, pare-soleil
def pedales(p):
    g=[]
    for z,k in((-.47,.060),(-.36,.066)): g+=[box(.726,.355,z,.012,.052,k,.004,rz=-.35)]+[box(.7185,.338+.0115*i,z,.006,.005,k-.012,.0015,rz=-.35) for i in range(4)]
    return U(*g)(p)
R['pedales']=lambda:piece('pedales',pedales,(.69,.32,-.52),(.76,.40,-.31),.0014,2600,'plas',ao=.02)
bras=U(*[tube([(.738,.365,z),(.757,.44,z),(.79,.54,z),(.82,.64,z)],.0075,16) for z in(-.47,-.36)])
R['pedales_bras']=lambda:piece('pedales_bras',bras,(.72,.34,-.49),(.84,.66,-.34),.0022,1500,'silver',ao=.03)
def retro(p):
    q=at(ext([(-.118,-.022),(-.110,.020),(-.06,.034),(.06,.034),(.110,.020),(.118,-.022),(.09,-.036),(-.09,-.036)],-.010,.018,'x',.007,1),.445,1.300,0,rz=.12,ry=.12); return min_(q(p),tube([(.462,1.305,0),(.50,1.335,0),(.545,1.372,0)],.008,14)(p),loft('x',[[.52,0,1.372,.03,.012,3],[.575,0,1.355,.03,.012,3]])(p))
R['retro']=lambda:piece('retro',retro,(.41,1.25,-.14),(.60,1.40,.14),.0022,2600,'plas',ao=.02)
R['retro_glace']=lambda:piece('retro_glace',at(ext([(-.110,-.018),(-.103,.017),(-.058,.029),(.058,.029),(.103,.017),(.110,-.018),(.085,-.031),(-.085,-.031)],-.0125,-.006,'x',.001,1),.445,1.300,0,rz=.12,ry=.12),(.41,1.25,-.14),(.50,1.36,.14),.0018,900,'silver',ao=.01)
# ---- coutures : petits points posés sur la surface
def points(name,f,curves,mat='fil',pas=.0088,L=.0060,w=.00085,h=.0007):
    PV=[];NV=[];T=[]
    for C in curves:
        C=np.asarray(C,F); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]; n=int(s[-1]/pas)
        def pt(t): return np.stack([np.interp(t,s,C[:,k]) for k in range(3)],-1).astype(F)
        t=(np.arange(n)+.5)*pas; A,B=pt(t-L/2),pt(t+L/2)
        for _ in range(12):
            for X in(A,B): d=f(X); X-=grad(f,X,.0006)*np.clip(d,-.02,.02)[:,None]*.8
        nA=grad(f,(A+B)/2,.002); u=B-A; u/=np.maximum(np.linalg.norm(u,axis=1,keepdims=True),1e-9); v=np.cross(nA,u)
        for i in range(n):
            if abs(f(((A[i]+B[i])/2)[None])[0])>.004: continue
            b=len(PV); a_,b_,N_,v_=A[i],B[i],nA[i],v[i]
            for q,m in((a_-v_*w,-v_),(a_+v_*w,v_),(b_+v_*w,v_),(b_-v_*w,-v_)): PV.append(q-N_*.0006); NV.append(m*.8+N_*.6)
            for q in(a_*.85+b_*.15,b_*.85+a_*.15): PV.append(q+N_*h); NV.append(N_)
            T+=[(b,b+4,b+1) ,(b+1,b+4,b+5),(b+1,b+5,b+2),(b+2,b+5,b+3),(b+3,b+5,b+4),(b+3,b+4,b)]
    PV=np.array(PV,F); NV=np.array(NV,F); T=np.array(T)
    n=np.cross(PV[T[:,1]]-PV[T[:,0]],PV[T[:,2]]-PV[T[:,0]]); fl=(n*NV[T].mean(1)).sum(1)<0; T[fl]=T[fl][:,::-1]
    NV/=np.linalg.norm(NV,axis=1,keepdims=True); lo,hi=PV.min(0),PV.max(0); b=lambda a:base64.b64encode(a.tobytes()).decode(); print(f'{name:16s} {mat:8s} {len(T)} tris',flush=True)
    return {'m':mat,'v':len(PV),'lo':[round(float(x),6) for x in lo],'hi':[round(float(x),6) for x in hi],'p':b(np.round((PV-lo)/np.maximum(hi-lo,1e-9)*65535).astype('<u2')),'n':b(np.round(NV*127).astype('i1')),'a':b(np.full(len(PV),255,'u1')),'f':b(T.astype('<u2'))}
def cs():
    o=[]; x=np.linspace(-.20,.262,60)
    for s in(-1,1):
        for e in(.0075,.0135): w=.150+.02*sstep(-.3,.25,x)+e; o.append(np.stack([x,0*x+.60,s*w],-1))
    y=np.linspace(.06,.50,60); M=rotm(0,0,TL)
    for s in(-1,1):
        for e in(.0075,.0135): w=.140-.02*np.clip((y-.35)/.2,0,1)+e; o.append((np.stack([0*y+.10,y,s*w],-1)@M.T)+PV0)
    return o
def surf(p): return siegeE(p)
R['siege_fil']=lambda:points('siege_fil',surf,cs())
def cv():
    a=np.linspace(-np.pi,np.pi,260); R0=.182-.010*np.exp(-((a+np.pi/2)/.42)**2); return [np.stack([0*a-e,(R0-.0140)*np.sin(a),(R0-.0140)*np.cos(a)],-1) for e in(.0042,)]
R['volant_fil']=lambda:points('volant_fil',jante,cv(),pas=.0075,L=.0052,w=.0007)
if __name__=='__main__':
    import bpy; av=sys.argv[sys.argv.index('--')+1:]; bpy.ops.wm.read_factory_settings(use_empty=True); out={}
    for n in (av[1].split(',') if len(av)>1 and av[1]!='tout' else R):
        out[n]=R[n]()
    json.dump(out,open(av[0],'w')); sys.stdout.flush(); os._exit(0)
