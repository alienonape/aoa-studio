# upper-arm tendrils + veins, authored in the avatar's bind space (Blender coords of the imported Au.glb rig)
import bpy, bmesh, math, random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
before=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath='/workspace/armcannon/Au.glb')
new=[o for o in bpy.data.objects if o not in before]
arm=[o for o in new if o.type=='ARMATURE'][0]; body=[o for o in new if o.type=='MESH'][0]
Bn=arm.data.bones; M=arm.matrix_world
EL=M@Bn['lowerarm_r'].head_local; SH=M@Bn['upperarm_r'].head_local; WR=M@Bn['hand_r'].head_local
dg=bpy.context.evaluated_depsgraph_get(); bme=body.evaluated_get(dg).to_mesh()
verts=[body.matrix_world@v.co for v in bme.vertices]; polys=[tuple(p.vertices) for p in bme.polygons]
bvh=BVHTree.FromPolygons(verts,polys)
for o in new: bpy.data.objects.remove(o)
AX=(SH-EL).normalized(); E1=Vector((0,0,1)); E1=(E1-AX*E1.dot(AX)).normalized(); E2=AX.cross(E1)
TEND=[]
def onskin(t2,ph,lift):
    d=(E1*math.cos(ph)+E2*math.sin(ph))
    c=EL+AX*t2; o=c+d*0.16
    hit=bvh.ray_cast(o,(c-o).normalized(),0.2)
    if hit[0] is None: return c+d*0.05
    return hit[0]+hit[1]*lift
def ttube(name,pts,radii,sides,mat):
    bm=bmesh.new(); n=len(pts); T=[]
    for k in range(n): T.append((pts[min(k+1,n-1)]-pts[max(k-1,0)]).normalized())
    up=Vector((0,0,1)); Nn=[(up-T[0]*up.dot(T[0])).normalized()]
    for k in range(1,n): v=Nn[-1]-T[k]*Nn[-1].dot(T[k]); Nn.append(v.normalized())
    rings=[]
    for k in range(n):
        Bk=T[k].cross(Nn[k]); rings.append([bm.verts.new(pts[k]+(Nn[k]*math.cos(TAU*s/sides)+Bk*math.sin(TAU*s/sides))*radii[k]) for s in range(sides)])
    for k in range(n-1):
        for s in range(sides): bm.faces.new([rings[k][s],rings[k][(s+1)%sides],rings[k+1][(s+1)%sides],rings[k+1][s]])
    for ring,rev in ((rings[0],True),(rings[-1],False)):
        c=bm.verts.new(sum((v.co for v in ring),Vector())/len(ring))
        for s in range(sides): bm.faces.new([ring[(s+1)%sides],ring[s],c] if rev else [ring[s],ring[(s+1)%sides],c])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob); me.materials.append(bpy.data.materials[mat])
    TEND.append(ob); return ob
random.seed(21)
def path(t0,t1,ph0,twist,lift,step=0.003,wig=0.12):
    n=max(3,int(abs(t1-t0)/step)); out=[]; w0=random.uniform(0,6)
    for k in range(n+1):
        s=k/n; t2=t0+(t1-t0)*s; ph=ph0+twist*s+wig*math.sin(w0+s*7)
        out.append((onskin(t2,ph,lift),s,t2,ph))
    return out
# main tendrils
for k in range(8):
    ph0=k*TAU/8+random.uniform(-0.2,0.2); L=random.uniform(0.09,0.17); tw=random.choice([-1,1])*random.uniform(0.5,1.6)
    P=path(-0.012,L,ph0,tw,0.0022)
    R=[0.0040*(1-s)**0.75+0.0005 for _,s,_,_ in P]
    ttube('tendril',[p for p,_,_,_ in P],R,8,'flesh')
    # branch
    j=int(len(P)*random.uniform(0.25,0.45)); _,s0,t2b,phb=P[j]
    B=path(t2b,t2b+L*0.45,phb,random.choice([-1,1])*0.9,0.0018)
    ttube('tendril_b',[p for p,_,_,_ in B],[0.0022*(1-s)**0.8+0.0004 for _,s,_,_ in B],6,'flesh')
    # glowing vein riding alongside, reaching further up the arm
    V=path(-0.008,min(0.25,L+random.uniform(0.04,0.09)),ph0+0.16,tw*1.1,0.0026,step=0.0035,wig=0.18)
    ttube('tvein',[p for p,_,_,_ in V],[0.0011*(1-s)**0.6+0.00025 for _,s,_,_ in V],6,'glow')
    if k%2==0:
        j=int(len(V)*0.55); _,_,tv,pv=V[j]
        V2=path(tv,tv+0.06,pv,random.choice([-1,1])*1.2,0.0024,step=0.0035,wig=0.2)
        ttube('tvein_b',[p for p,_,_,_ in V2],[0.0008*(1-s)**0.6+0.0002 for _,s,_,_ in V2],5,'glow')
# sinew bands wrapping the elbow
for t2,r in ((-0.004,0.0042),(0.010,0.0034)):
    P=[onskin(t2,TAU*k/48,0.0028) for k in range(49)]
    ttube('band',P,[r]*len(P),8,'flesh')
for ob in TEND:
    for p in ob.data.polygons: p.use_smooth=True
    if ob.data.materials[0].name.startswith('glow'):
        uv=ob.data.uv_layers.new(name='UVMap')
        for l in uv.data: l.uv=(0.75,0.125)
TEND_INFO={'elbow':EL.copy(),'shoulder':SH.copy(),'wrist':WR.copy()}
print('TENDRILS',len(TEND))
