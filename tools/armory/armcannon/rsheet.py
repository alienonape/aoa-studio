import bpy, math, os, sys
from mathutils import Vector
argv=sys.argv[sys.argv.index('--')+1:]
OUT=argv[0]; VIEWS=argv[1:]
S=int(os.environ.get('SAMP','32')); RX,RY=[int(v) for v in os.environ.get('RES','960x540').split('x')]
TINT=os.environ.get('TINT','')
bpy.ops.wm.open_mainfile(filepath='/workspace/alienonape/armory_assets/guns/aoa_living_armcannon.blend')
scn=bpy.context.scene
gun=scn.objects['AoA_LivingArmCannon']
for o in list(scn.objects):
    if o is not gun: bpy.data.objects.remove(o)
if TINT:
    c=[float(x) for x in TINT.split(',')]
    for m in gun.data.materials:
        if m.name in('flesh','chitin'):
            for n in m.node_tree.nodes:
                if n.type=='MIX': n.inputs[7].default_value=(*c,1)
bb=[gun.matrix_world@Vector(c) for c in gun.bound_box]; ctr=sum(bb,Vector())/8
world=bpy.data.worlds.new('w'); scn.world=world; world.use_nodes=True
bg=world.node_tree.nodes['Background']; bg.inputs['Color'].default_value=(0.05,0.052,0.056,1); bg.inputs['Strength'].default_value=1.0
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera=cam
def look(o,t): o.rotation_euler=(Vector(t)-o.location).to_track_quat('-Z','Y').to_euler()
def L(name,loc,e,size,col=(1,1,1)):
    ld=bpy.data.lights.new(name,'AREA'); ld.energy=e; ld.size=size; ld.color=col
    o=bpy.data.objects.new(name,ld); scn.collection.objects.link(o); o.location=ctr+Vector(loc); look(o,ctr); return o
# Blender: barrel -> -Y, outer(logo) -> -X, up +Z
V={'left':((-1,0,0.0),'ORTHO'),'right':((1,0,0.0),'ORTHO'),'top':((0,0,1),'ORTHO'),'front':((0,-1,0),'ORTHO'),
   'q34':((-0.78,-0.55,0.42),'PERSP'),'logo':((-1,0,0.0),'ORTHO'),'q34b':((0.7,0.6,0.35),'PERSP')}
scn.render.engine='CYCLES'; scn.cycles.device='CPU'; scn.cycles.samples=S; scn.cycles.use_denoising=True; scn.cycles.max_bounces=4
scn.render.resolution_x=RX; scn.render.resolution_y=RY; scn.render.film_transparent=False
scn.view_settings.view_transform='AgX'; scn.view_settings.look='AgX - Punchy'
lights=[]
for v in VIEWS:
    for o in lights: bpy.data.objects.remove(o)
    d,typ=V[v]; d=Vector(d).normalized()
    cam.data.type=typ
    if v=='logo':
        mw=gun.matrix_world; li=[i for i,m in enumerate(gun.data.materials) if m and m.name=='logo'][0]
        ps=[mw@p.center for p in gun.data.polygons if p.material_index==li]; lc=sum(ps,Vector())/len(ps)
        ys=[q.y for q in ps]; cam.data.ortho_scale=(max(ys)-min(ys))*1.35
        cam.location=lc+d*2.0; cam.rotation_euler=(Vector(lc)-cam.location).to_track_quat('-Z','Y').to_euler()
    elif typ=='ORTHO':
        cam.data.ortho_scale=0.70 if v in('left','right','top') else 0.30
        cam.location=ctr+d*2.0
    else:
        cam.data.lens=60; cam.location=ctr+d*1.05
    if v=='top': cam.rotation_euler=(0,0,0)
    elif v!='logo': look(cam,ctr)
    if v=='top': cam.rotation_euler=(0,0,math.radians(90))
    up=Vector((0,0,1)); side=d.cross(up).normalized() if abs(d.z)<0.9 else Vector((1,0,0))
    lights=[L('key',d*0.8+up*0.7+side*0.5,60,0.6,(1,0.97,0.92)),L('fill',d*0.9-side*0.7,18,0.9,(0.8,0.88,1)),
            L('rim',-d*0.7+up*0.5,40,0.5,(0.7,1,0.9)),L('top',up*0.9,15,0.8)]
    scn.render.filepath=os.path.join(OUT,v+'.png'); bpy.ops.render.render(write_still=True)
