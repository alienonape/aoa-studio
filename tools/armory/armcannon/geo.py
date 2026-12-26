# AoA Living Arm Cannon - procedural geometry (design frame: x = t along forearm from elbow, +y = inner/left, z = up)
import bpy, bmesh, math, json, random
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
TAU=2*math.pi; PI=math.pi
HERE='/workspace/armcannon'
scn=bpy.context.scene
random.seed(11)

def herp(knots,x):
    xs=[k[0] for k in knots]; ys=[k[1] for k in knots]
    if x<=xs[0]: return ys[0]
    if x>=xs[-1]: return ys[-1]
    i=max(j for j in range(len(xs)-1) if xs[j]<=x)
    x0,x1=xs[i],xs[i+1]; y0,y1=ys[i],ys[i+1]; h=x1-x0; s=(x-x0)/h
    def m(j):
        a=max(j-1,0); b=min(j+1,len(xs)-1); return (ys[b]-ys[a])/(xs[b]-xs[a])
    m0,m1=m(i)*h,m(i+1)*h
    return (2*s**3-3*s**2+1)*y0+(s**3-2*s**2+s)*m0+(-2*s**3+3*s**2)*y1+(s**3-s**2)*m1
PA=[(-0.03,.068),(0.0,.070),(0.06,.070),(0.14,.072),(0.22,.074),(0.30,.070),(0.37,.061),(0.43,.051),(0.50,.044),(0.6,.04)]
PZ=[(-0.03,0.0),(0.2,0.002),(0.5,0.006)]
NEXP=2.35
def A(t): return herp(PA,t)
def Bh(t): return herp(PA,t)*0.95
def ZC(t): return herp(PZ,t)
RM=0.07
def surf(th,t,off=0.0):
    a=A(t)+off; b=Bh(t)+off; c=math.cos(th); s=math.sin(th); e=2/NEXP
    y=a*math.copysign(abs(c)**e,c); z=b*math.copysign(abs(s)**e,s)+ZC(t)
    return Vector((t,y,z))
def angd(a,b): return (a-b+PI)%TAU-PI

# ---------------- shell mask ----------------
def m_ell(th,t,thc,tc,ht,hu,p):
    du=angd(th,thc)*RM; dt=t-tc
    f=(abs(dt)/ht)**p+(abs(du)/hu)**2-1
    return f*min(ht,hu)*0.5
WIN_OUT=(PI,0.272,0.080,0.037,1.5)
WIN_IN=(0.0,0.255,0.060,0.024,1.6)
SLOT=(1.5*PI,0.235,0.125,0.016,6)
def t_start(th): return 0.052-0.030*max(0.0,math.cos(5*(th-PI/2)))**3
def t_end(th): return 0.468+0.012*max(0.0,math.sin(th))
def shell_mask(th,t):
    return min(t-t_start(th), t_end(th)-t, m_ell(th,t,*WIN_OUT), m_ell(th,t,*WIN_IN), m_ell(th,t,*SLOT))
def in_window(th,t):  # >0 inside a window (for flesh dip)
    return max(-m_ell(th,t,*WIN_OUT),-m_ell(th,t,*WIN_IN))

OBJS=[]   # (object, kind)
def mk(name,bm,mat):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob=bpy.data.objects.new(name,me); scn.collection.objects.link(ob)
    me.materials.append(bpy.data.materials.get(mat) or bpy.data.materials.new(mat))
    OBJS.append(ob); return ob

def orient_out(bm,center_fn):
    bm.normal_update(); good=0; bad=0
    for f in bm.faces:
        c=f.calc_center_median(); d=c-center_fn(c)
        if f.normal.dot(d)>=0: good+=1
        else: bad+=1
    if bad>good: bmesh.ops.reverse_faces(bm,faces=bm.faces)
axis_center=lambda c: Vector((c.x,0,ZC(c.x)))

def param_patch(name,mask,th0,th1,t0,t1,nth,nt,posfn,mat,periodic=False,snap=True):
    """grid in (theta,t); keep faces with mask(center)>0; snap boundary verts onto mask==0; map with posfn"""
    bm=bmesh.new()
    ths=[th0+(th1-th0)*i/(nth if periodic else nth-1) for i in range(nth)]
    ts=[t0+(t1-t0)*j/(nt-1) for j in range(nt)]
    P={}
    for i in range(nth):
        for j in range(nt): P[i,j]=[ths[i],ts[j]]
    keep={}
    ni=nth if periodic else nth-1
    for i in range(ni):
        i2=(i+1)%nth
        for j in range(nt-1):
            thc=(ths[i]+(ths[i2] if i2>i else ths[i2]+TAU))/2 if periodic else (ths[i]+ths[i2])/2
            keep[i,j]=mask(thc,(ts[j]+ts[j+1])/2)>0
    used=set(); bnd=set()
    for (i,j),k in keep.items():
        if not k: continue
        i2=(i+1)%nth; cs=[(i,j),(i2,j),(i2,j+1),(i,j+1)]
        used.update(cs)
    for (i,j),k in keep.items():
        if k: continue
        i2=(i+1)%nth
        for c in [(i,j),(i2,j),(i2,j+1),(i,j+1)]:
            if c in used: bnd.add(c)
    for c in used:   # grid border = boundary too
        i,j=c
        if j==0 or j==nt-1 or (not periodic and (i==0 or i==nth-1)): bnd.add(c)
    if snap:
        h=1e-4
        for c in bnd:
            th,t=P[c]
            for _ in range(6):
                m=mask(th,t)
                gu=(mask(th+h/RM,t)-mask(th-h/RM,t))/(2*h); gt=(mask(th,t+h)-mask(th,t-h))/(2*h)
                g2=gu*gu+gt*gt
                if g2<1e-12 or abs(m)<1e-6: break
                du=-m*gu/g2; dt=-m*gt/g2
                L=math.hypot(du,dt)
                if L>0.006: du*=0.006/L; dt*=0.006/L
                th+=du/RM; t+=dt
            P[c]=[th,t]
    V={c:bm.verts.new(posfn(*P[c])) for c in used}
    for (i,j),k in keep.items():
        if not k: continue
        i2=(i+1)%nth
        try: bm.faces.new([V[(i,j)],V[(i2,j)],V[(i2,j+1)],V[(i,j+1)]])
        except ValueError: pass
    # remove degenerate
    bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=2e-4)
    return bm

def solid(ob,th,off=-1,bev=0.0012,seg=2,ang=35):
    md=ob.modifiers.new('sol','SOLIDIFY'); md.thickness=th; md.offset=off; md.use_even_offset=True; md.use_rim=True; md.use_quality_normals=True
    if bev>0:
        b=ob.modifiers.new('bev','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(ang); b.harden_normals=False; b.profile=0.6
    return ob

# ---------------- SHELL (gunmetal frame) ----------------
bm=param_patch('shell',shell_mask,0,TAU,0.016,0.492,62,70,lambda th,t:surf(th,t,0.0),'frame',periodic=True)
orient_out(bm,axis_center)
sh=mk('shell',bm,'frame'); solid(sh,0.0045,off=-1,bev=0.0013,seg=2)

# window bezel rings (frame, tube following window contours)
def tube(name,pts,radii,sides,mat,cap=True,closed=False,ribfn=None):
    bm=bmesh.new(); n=len(pts)
    T=[]
    for k in range(n):
        if closed: a=pts[(k+1)%n]-pts[(k-1)%n]
        else: a=pts[min(k+1,n-1)]-pts[max(k-1,0)]
        T.append(a.normalized())
    up=Vector((0,0,1)) if abs(T[0].z)<0.9 else Vector((0,1,0))
    N0=(up-T[0]*up.dot(T[0])).normalized(); Ns=[N0]
    for k in range(1,n):
        nprev=Ns[-1]; v=nprev-T[k]*nprev.dot(T[k]); Ns.append(v.normalized() if v.length>1e-9 else nprev)
    rings=[]
    for k in range(n):
        Nk=Ns[k]; Bk=T[k].cross(Nk); r=radii[k]
        ring=[]
        for s in range(sides):
            a=TAU*s/sides; rr=r*(ribfn(k,s) if ribfn else 1.0)
            ring.append(bm.verts.new(pts[k]+(Nk*math.cos(a)+Bk*math.sin(a))*rr))
        rings.append(ring)
    rng=range(n) if closed else range(n-1)
    for k in rng:
        a=rings[k]; b=rings[(k+1)%n]
        for s in range(sides):
            s2=(s+1)%sides; bm.faces.new([a[s],a[s2],b[s2],b[s]])
    if cap and not closed:
        for ring,rev in ((rings[0],True),(rings[-1],False)):
            c=bm.verts.new(sum((v.co for v in ring),Vector())/len(ring))
            for s in range(sides):
                s2=(s+1)%sides
                bm.faces.new([ring[s2],ring[s],c] if rev else [ring[s],ring[s2],c])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    return mk(name,bm,mat)

def contour(win,n=72,off=0.0,shrink=0.0):
    thc,tc,ht,hu,p=win; out=[]
    for k in range(n):
        a=TAU*k/n; c=math.cos(a); s=math.sin(a)
        dt=math.copysign(abs(c)**(2/p),c)*ht*(1-shrink); du=s*hu*(1-shrink)
        out.append(surf(thc+du/RM,tc+dt,off))
    return out
tube('bezel_out',contour(WIN_OUT,96,-0.0006),[0.0034]*96,8,'frame',closed=True)
tube('bezel_in',contour(WIN_IN,72,-0.0006),[0.0026]*72,8,'frame',closed=True)
tube('bezel_slot',contour(SLOT,96,-0.0010),[0.0022]*96,8,'frame',closed=True)

# ---------------- FLESH sleeve ----------------
def rib(t): return 0.0021*(0.5+0.5*math.cos(TAU*t/0.0085))**2
def flesh_off(th,t):
    base=-0.0064+rib(t)+0.0011*noise.noise(Vector((math.cos(th)*3,math.sin(th)*3,t*60)))
    w=in_window(th,t)
    if w>0: x=min(1.0,w/0.011); base-=0.021*x*x*(3-2*x)
    return base
NT_TH=56
rows=[]
T0=-0.024
for k in range(7):   # rolled lip at the rear
    ph=PI*k/6
    rows.append(('lip',T0-0.0055*math.sin(ph),-0.0064-0.0055*(1-math.cos(ph))))
rows.append(('in',T0+0.012,-0.0064-0.011))
rows=list(reversed(rows))  # inner first
t=T0
while t<0.462:
    rows.append(('main',t,None)); t+=0.003
bm=bmesh.new(); R=[]
for kind,t,off in rows:
    ring=[]
    for i in range(NT_TH):
        th=TAU*i/NT_TH
        o=flesh_off(th,t) if kind=='main' else off
        ring.append(bm.verts.new(surf(th,max(t,-0.03),o) if kind=='main' else surf(th,T0,o)+Vector((t-T0,0,0))))
    R.append((kind,t,ring))
for k in range(len(R)-1):
    ka,ta,a=R[k]; kb,tb,b=R[k+1]
    for i in range(NT_TH):
        i2=(i+1)%NT_TH; thc=TAU*(i+0.5)/NT_TH; tc=(ta+tb)/2
        if ka=='main' and kb=='main' and shell_mask(thc,tc)>0.007: continue   # hidden under the frame
        bm.faces.new([a[i],a[i2],b[i2],b[i]])
loose=[v for v in bm.verts if not v.link_faces]; bmesh.ops.delete(bm,geom=loose,context='VERTS')
bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
orient_out(bm,lambda c:Vector((c.x,0,ZC(c.x))) if c.x>T0+0.004 else Vector((c.x,0,ZC(c.x))))
fl=mk('flesh',bm,'flesh')

# ---------------- CORE POD (glow) ----------------
bm=bmesh.new(); PT0,PT1=0.178,0.352; NA,NL=36,64; rings=[]
for j in range(NL+1):
    s=j/NL; t=PT0+(PT1-PT0)*s; e=math.sin(PI*s)**0.62
    lobe=0.92+0.08*abs(math.sin(PI*7*s))**0.5
    ring=[]
    for i in range(NA):
        th=TAU*i/NA; c=math.cos(th); sn=math.sin(th)
        y=0.0635*e*lobe*math.copysign(abs(c)**0.9,c); z=0.053*e*lobe*math.copysign(abs(sn)**0.9,sn)+ZC(t)
        ring.append(bm.verts.new((t,y,z)))
    rings.append(ring)
uvl=bm.loops.layers.uv.new('UVMap')
for j in range(NL):
    for i in range(NA):
        i2=(i+1)%NA
        f=bm.faces.new([rings[j][i],rings[j][i2],rings[j+1][i2],rings[j+1][i]])
        for l,(ii,jj) in zip(f.loops,[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]):
            l[uvl].uv=(0.5*ii/NA,jj/NL)
bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6)
bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
pod=mk('pod',bm,'glow')

# ---------------- front bulkhead + barrels + prongs ----------------
bm=bmesh.new(); TB=0.458; rings=[]
for k in range(9):
    s=k/8; t=TB+0.017*math.sin(s*PI/2); sc=math.cos(s*PI/2)*0.97+0.0001
    ring=[]
    for i in range(48):
        th=TAU*i/48; p=surf(th,TB,-0.0045)
        ring.append(bm.verts.new((t,p.y*sc,(p.z-ZC(TB))*sc+ZC(TB))))
    rings.append(ring)
for k in range(8):
    for i in range(48):
        i2=(i+1)%48; bm.faces.new([rings[k][i],rings[k][i2],rings[k+1][i2],rings[k+1][i]])
bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6)
orient_out(bm,lambda c:Vector((TB-0.02,0,ZC(TB))))
mk('bulkhead',bm,'frame')

BZ=ZC(0.5)+0.002
def revolve(name,prof,cy,cz,segs,mat):
    bm=bmesh.new(); rings=[]
    for (r,t) in prof:
        rings.append([bm.verts.new((t,cy+r*math.cos(TAU*k/segs),cz+r*math.sin(TAU*k/segs))) for k in range(segs)])
    for a,b in zip(rings,rings[1:]):
        for k in range(segs):
            l=(k+1)%segs; bm.faces.new([a[k],a[l],b[l],b[k]])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-7)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    return bm
BARREL=[(0.0152,0.452),(0.0154,0.488),(0.0150,0.492),(0.0130,0.496),(0.0128,0.543),(0.0146,0.547),(0.0152,0.551),(0.0152,0.565),(0.0144,0.570),(0.0104,0.571),(0.0094,0.568),(0.0092,0.556)]
for sg in (-1,1):
    bm=revolve('barrel',BARREL,sg*0.0178,BZ,28,'frame')
    ob=mk('barrel',bm,'frame')
    # bore glow: ring + disc at the bottom of the bore
    bm=bmesh.new(); segs=28; cy=sg*0.0178
    ring=[bm.verts.new((0.556,cy+0.0092*math.cos(TAU*k/segs),BZ+0.0092*math.sin(TAU*k/segs))) for k in range(segs)]
    c=bm.verts.new((0.5545,cy,BZ))
    uvl=bm.loops.layers.uv.new('UVMap')
    for k in range(segs):
        f=bm.faces.new([ring[(k+1)%segs],ring[k],c])
    for f in bm.faces:
        for l in f.loops:
            co=l.vert.co; l[uvl].uv=(0.75+0.24*(co.y-cy)/0.0092,0.75+0.24*(co.z-BZ)/0.0092)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    g=mk('bore_glow',bm,'glow')
    for p in g.data.polygons:
        if p.normal.x<0: pass
# barrel collars (frame rings)
for sg in (-1,1):
    for tc in (0.505,0.52):
        bm=revolve('collar',[(0.0128,tc-0.002),(0.0142,tc-0.0012),(0.0142,tc+0.0012),(0.0128,tc+0.002)],sg*0.0178,BZ,24,'frame'); mk('collar',bm,'frame')

def loft(name,path,wfn,hfn,mat,n=40,sides=20,ex=2.4):
    bm=bmesh.new(); rings=[]
    pts=[path(k/n) for k in range(n+1)]
    for k,p in enumerate(pts):
        s=k/n; a=pts[min(k+1,n)]-pts[max(k-1,0)]; T=a.normalized()
        Nn=Vector((0,0,1)); Nn=(Nn-T*Nn.dot(T)).normalized(); Bb=T.cross(Nn)
        w=wfn(s); h=hfn(s); ring=[]
        for i in range(sides):
            th=TAU*i/sides; c=math.cos(th); sn=math.sin(th); e=2/ex
            ring.append(bm.verts.new(p+Bb*(w*math.copysign(abs(c)**e,c))+Nn*(h*math.copysign(abs(sn)**e,sn))))
        rings.append(ring)
    for a,b in zip(rings,rings[1:]):
        for i in range(sides):
            i2=(i+1)%sides; bm.faces.new([a[i],a[i2],b[i2],b[i]])
    c0=bm.verts.new(pts[0]); 
    for i in range(sides): bm.faces.new([rings[0][(i+1)%sides],rings[0][i],c0])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    return mk(name,bm,mat)
# upper fang: beak-like prong over the barrels
def fangpath(s):
    t=0.425+0.168*s; z=ZC(0.5)+0.040-0.022*s**1.4
    return Vector((t,0,z))
loft('fang',fangpath,lambda s:0.034*(1-s)**0.7+0.0015,lambda s:0.010*(1-s)**0.6+0.0008,'frame',n=36,sides=22,ex=2.2)
def chinpath(s): return Vector((0.43+0.12*s,0,ZC(0.5)-0.030+0.012*s**1.3))
loft('chin',chinpath,lambda s:0.024*(1-s)**0.7+0.001,lambda s:0.0075*(1-s)**0.6+0.0006,'frame',n=28,sides=18,ex=2.2)

# ---------------- hoses (black ribbed) + sockets ----------------
def cr_path(ctrl,n):
    out=[]
    for k in range(n+1):
        s=k/n*(len(ctrl)-1); i=min(int(s),len(ctrl)-2); f=s-i
        p0=ctrl[max(i-1,0)]; p1=ctrl[i]; p2=ctrl[i+1]; p3=ctrl[min(i+2,len(ctrl)-1)]
        out.append(tuple(0.5*((2*p1[d])+(-p0[d]+p2[d])*f+(2*p0[d]-5*p1[d]+4*p2[d]-p3[d])*f*f+(-p0[d]+3*p1[d]-3*p2[d]+p3[d])*f**3) for d in range(3)))
    return out
HOSES=[ [(PI+0.50,0.215,-0.004),(PI+0.52,0.235,0.0060),(PI+0.50,0.30,0.0068),(PI+0.56,0.37,0.0066),(PI+0.68,0.425,0.0040),(PI+0.75,0.452,-0.003)],
        [(PI+0.68,0.205,-0.004),(PI+0.70,0.228,0.0058),(PI+0.74,0.31,0.0064),(PI+0.82,0.38,0.0060),(PI+0.92,0.43,0.0030),(PI+0.96,0.452,-0.003)],
        [(PI-0.55,0.230,-0.004),(PI-0.58,0.25,0.0050),(PI-0.62,0.33,0.0054),(PI-0.70,0.40,0.0045),(PI-0.80,0.448,-0.003)] ]
HR=[0.0052,0.0046,0.0036]
for hi,ctrl in enumerate(HOSES):
    L=0.30; n=int(L/0.0017)
    pts=[surf(th,t,o) for th,t,o in cr_path(ctrl,n)]
    r=HR[hi]
    period=max(2,int(round(0.0051/0.0017)))
    tube('hose%d'%hi,pts,[r]*len(pts),8,'rubber',ribfn=lambda k,s:1.0+0.16*(1 if k%period==0 else 0))
    for end in (0,-1):  # socket collar where the hose dives into the plating
        th,t,o=cr_path(ctrl,n)[int(n*0.06) if end==0 else int(n*0.94)]
        p=surf(th,t,o); q=surf(th,t+0.002*(1 if end==0 else -1),o)
        d=(q-p).normalized()
        c0=[p-d*0.0022,p+d*0.0022]
        tube('socket',c0,[r*1.45,r*1.45],12,'frame')

# ---------------- sinew cables in the belly slot (flesh) ----------------
for k,dth in enumerate((-0.16,0.0,0.16)):
    ctrl=[(1.5*PI+dth,0.095,-0.010),(1.5*PI+dth*0.9,0.13,0.000),(1.5*PI+dth*1.1,0.24,0.0015),(1.5*PI+dth*0.9,0.33,0.000),(1.5*PI+dth,0.37,-0.010)]
    P=cr_path(ctrl,90); pts=[surf(th,t,o) for th,t,o in P]
    rr=[0.0040*(1+0.18*math.sin(TAU*j/90*3+k)) for j in range(len(pts))]
    tube('sinew%d'%k,pts,rr,9,'flesh')

# ---------------- veins (glow) over exposed flesh ----------------
VEINS=[]
def vein(th,t,dt_total,dirn,rad):
    n=int(dt_total/0.002); P=[]
    for j in range(n):
        P.append((th,t,flesh_off(th,t)+0.0024)); t+=0.002*dirn; th+=random.uniform(-0.05,0.05)
    return P
random.seed(5)
for k in range(9):
    th=k*TAU/9+0.15; P=vein(th,-0.016,0.064,1,0.001)
    VEINS.append((P,0.0011))
    if k%2==0: VEINS.append((vein(th+0.2,0.0,0.05,1,0.0008),0.0008))
for k in range(4):
    P=vein(1.5*PI+random.uniform(-0.2,0.2),0.10+0.05*k,0.06,1,0.0009); VEINS.append((P,0.0009))
vein_objs=[]
for P,r in VEINS:
    pts=[surf(*p) for p in P]
    rr=[r*(0.4+0.6*math.sin(PI*min(1,(j+1)/len(pts)))**0.5) for j in range(len(pts))]
    vein_objs.append(tube('vein',pts,rr,6,'glow'))

# ---------------- chitin plates ----------------
def chitin_plate(thc,t0,L,hw):
    def mask(th,t):
        du=angd(th,thc)*RM; s=(t-t0)/L
        if s<0 or s>1: return -1
        w=hw*(math.sin(PI*min(1,s*1.35))**0.5)*(1-s**3)
        return w-abs(du)
    def pos(th,t):
        s=(t-t0)/L
        return surf(th,t,-0.0064+0.0021+0.0016+0.0030*max(0,s)**1.5+0.0006*math.cos(angd(th,thc)/(hw/RM)*PI/2))
    bm=param_patch('chitin',mask,thc-hw/RM*1.05,thc+hw/RM*1.05,t0,t0+L,8,8,pos,'chitin')
    orient_out(bm,axis_center)
    ob=mk('chitin',bm,'chitin'); solid(ob,0.0022,off=-1,bev=0.0007,seg=2)
for k in range(7):
    thc=PI/2+k*TAU/7
    if abs(angd(thc,PI))<0.35: continue
    chitin_plate(thc,-0.021,0.042,0.024)
for k in range(7):
    thc=PI/2+(k+0.5)*TAU/7
    chitin_plate(thc,0.006,0.045,0.026)

# ---------------- teal plates (angular) ----------------
def poly_sdf(pts):
    def f(u,t):
        inside=False; dm=1e9; n=len(pts)
        for k in range(n):
            (x0,y0),(x1,y1)=pts[k],pts[(k+1)%n]
            if (y0>t)!=(y1>t) and u<(x1-x0)*(t-y0)/(y1-y0)+x0: inside=not inside
            ex,ey=x1-x0,y1-y0; L2=ex*ex+ey*ey; h=max(0,min(1,((u-x0)*ex+(t-y0)*ey)/L2))
            dm=min(dm,math.hypot(u-x0-ex*h,t-y0-ey*h))
        return dm if inside else -dm
    return f
def teal_plate(thc,poly,mat='teal',off=0.0005,th=0.0028,res=(9,9)):
    f=poly_sdf(poly)
    us=[p[0] for p in poly]; ts=[p[1] for p in poly]
    mask=lambda thh,t: f(angd(thh,thc)*RM,t)
    bm=param_patch('teal',mask,thc+min(us)/RM-0.02,thc+max(us)/RM+0.02,min(ts)-0.003,max(ts)+0.003,res[0],res[1],lambda thh,t:surf(thh,t,off+th),mat)
    orient_out(bm,axis_center)
    ob=mk('teal',bm,mat); solid(ob,th,off=-1,bev=0.0009,seg=2,ang=30)
    return ob
# dorsal pair
for sg in (-1,1):
    P=[(0.004,0.165),(0.024,0.175),(0.026,0.24),(0.010,0.258),(0.004,0.25)]
    if sg<0: P=[(-u,t) for u,t in P][::-1]
    teal_plate(PI/2,P)
# front cheek plates (outer + inner)
teal_plate(PI-0.15,[(-0.030,0.372),(0.010,0.368),(0.022,0.392),(0.012,0.44),(-0.026,0.425)][::-1] if False else [(-0.026,0.425),(0.012,0.44),(0.022,0.392),(0.010,0.368),(-0.030,0.372)][::-1])
teal_plate(0.15,[(0.026,0.425),(-0.012,0.44),(-0.022,0.392),(-0.010,0.368),(0.030,0.372)])
# dorsal vertebrae (frame chevrons)
t=0.07
while t<0.43:
    if not (0.15<t<0.27):
        teal_plate(PI/2,[(-0.009,t),(0.0,t+0.010),(0.009,t),(0.009,t+0.012),(0.0,t+0.021),(-0.009,t+0.012)] if False else [(-0.010,t),(0.0,t+0.008),(0.010,t),(0.010,t+0.011),(0.0,t+0.019),(-0.010,t+0.011)],mat='frame',th=0.0034,res=(5,7))
    t+=0.026
# small top-front plate
teal_plate(PI/2,[(-0.012,0.40),(0.012,0.40),(0.016,0.43),(0.0,0.452),(-0.016,0.43)])

# ---------------- logo plate (brushed silver, engraved) ----------------
LG=json.load(open(HERE+'/logo_geo.json'))
LT0,LT1=0.058,0.178; LHW=0.0265; LC=(LT0+LT1)/2; LZ=ZC(LC)
YF=-0.0742   # plate face (outer side, -y)
def hexplate(name,t0,t1,hw,face,thick,mat,bev):
    pts=[(t0,LZ),(t0+0.018,LZ+hw),(t1-0.018,LZ+hw),(t1,LZ),(t1-0.018,LZ-hw),(t0+0.018,LZ-hw)]
    bm=bmesh.new()
    vs=[bm.verts.new((x,face,z)) for x,z in pts]; f=bm.faces.new(vs)
    r=bmesh.ops.extrude_face_region(bm,geom=[f]); nv=[e for e in r['geom'] if isinstance(e,bmesh.types.BMVert)]
    bmesh.ops.translate(bm,verts=nv,vec=(0,thick,0))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bev,segments=2,profile=0.55,affect='EDGES',clamp_overlap=True)
    return mk(name,bm,mat)
bez=hexplate('logo_bezel',LT0-0.0045,LT1+0.0045,LHW+0.0042,YF+0.0011,0.012,'frame',0.0013)
plate=hexplate('logo_plate',LT0,LT1,LHW,YF,0.011,'logo',0.0009)
LOGO_W=0.093; DEPTH=0.0009
def curve_obj(name,loops,depth,yc,bevel=0.0):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'
    for loop in loops:
        sp=cu.splines.new('POLY'); sp.points.add(len(loop)-1)
        for i,(x,y) in enumerate(loop): sp.points[i].co=(x*LOGO_W,y*LOGO_W,0,1)
        sp.use_cyclic_u=True
    cu.extrude=depth/2-bevel; cu.bevel_depth=bevel; cu.bevel_resolution=1 if bevel else 0; cu.offset=-bevel if bevel else 0
    ob=bpy.data.objects.new(name,cu); scn.collection.objects.link(ob)
    # curve plane XY -> design plane XZ (x=t, z=up), facing -y
    ob.matrix_world=Matrix.Translation((LC,yc,LZ))@Matrix.Rotation(math.radians(90),4,'X')
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.transform(ob.matrix_world); bpy.data.objects.remove(ob)
    o2=bpy.data.objects.new(name,me); scn.collection.objects.link(o2); return o2
cut=curve_obj('cutter',LG['groove'],2*DEPTH,YF)
md=plate.modifiers.new('bool','BOOLEAN'); md.operation='DIFFERENCE'; md.object=cut; md.solver='EXACT'
bpy.context.view_layer.objects.active=plate; bpy.ops.object.select_all(action='DESELECT'); plate.select_set(True)
bpy.ops.object.modifier_apply(modifier='bool'); bpy.data.objects.remove(cut)
plate.data.materials.append(bpy.data.materials['groove'] if 'groove' in bpy.data.materials else bpy.data.materials.new('groove'))
for f in plate.data.polygons:
    c=f.center
    if c.y>YF+1e-5 and c.y<YF+DEPTH+1e-5 and (abs(f.normal.y)<0.3 or (f.normal.y<-0.9 and abs(c.y-(YF+DEPTH))<1e-4)): f.material_index=1
lf=curve_obj('logo_fill',LG['logo'],DEPTH+0.0002,YF+DEPTH/2-0.0001,bevel=0.00018)
bm=bmesh.new(); bm.from_mesh(lf.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
bm.normal_update(); back=[f for f in bm.faces if f.normal.y>0.9]; bmesh.ops.delete(bm,geom=back,context='FACES')
bm.to_mesh(lf.data); bm.free(); lf.data.materials.append(bpy.data.materials['logo']); OBJS.append(lf)
OBJS.append(plate) if plate not in OBJS else None

# ---------------- bolts, red light ----------------
def bolt_on(th,t,r=0.0021,mat='frame'):
    p=surf(th,t,0.0); q=surf(th,t,0.002); n=(q-p).normalized()
    pts=[p-n*0.0006,p+n*0.0012]
    tube('bolt',pts,[r,r*0.82],6,mat)
for (th,t) in [(PI/2+0.33,0.17),(PI/2-0.33,0.17),(PI/2+0.33,0.245),(PI/2-0.33,0.245),(PI-0.3,0.375),(0.3,0.375),(PI+0.62,0.18),(PI-0.62,0.18),(PI+0.4,0.40)]:
    bolt_on(th,t)
for (t,z) in [(LT0+0.006,LZ),(LT1-0.006,LZ)]:
    p=Vector((t,YF-0.0006,z)); tube('bolt',[p+Vector((0,0.0012,0)),p],[0.0019,0.0016],6,'frame')
# red indicator (+ bezel)
p=surf(PI/2+0.62,0.205,0.0018)
bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=10,v_segments=6,radius=0.0021); bmesh.ops.translate(bm,verts=bm.verts,vec=p)
uvl=bm.loops.layers.uv.new('UVMap')
for f in bm.faces:
    for l in f.loops: l[uvl].uv=(0.625,0.375)
mk('redlight',bm,'glow_red')
q=surf(PI/2+0.62,0.205,0.0); n=(p-q).normalized(); tube('redbezel',[q-n*0.0005,q+n*0.0014],[0.0034,0.0031],12,'frame')
for v in vein_objs+[o for o in OBJS if o.name.startswith('bore_glow')]:
    me=v.data
    if not me.uv_layers:
        uv=me.uv_layers.new(name='UVMap')
        for l in uv.data: l.uv=(0.75,0.125)

bm=bmesh.new(); rr=[]
for i in range(40):
    th=TAU*i/40; rr.append(bm.verts.new(surf(th,0.035,-0.0064-0.004)))
c=bm.verts.new((0.04,0,ZC(0.04)))
for i in range(40): bm.faces.new([rr[i],rr[(i+1)%40],c])
bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
if bm.faces[0].normal.x>0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
mk('plug',bm,'groove')
print('GEO DONE',len(OBJS))
