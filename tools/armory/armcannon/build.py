import bpy, bmesh, math, os, sys, json
import numpy as np
from mathutils import Vector, Matrix
OUT='/workspace/alienonape/armory_assets/guns'; HERE='/workspace/armcannon'
RES=int(os.environ.get('RES','2048'))
bpy.ops.wm.read_factory_settings(use_empty=True)
KIND={ # base rgb, color var, rough, rough var, metal, bump, bump type
 'flesh':((0.80,0.80,0.80),0.16,0.90,0.12,1.0,0.55,'organic'),
 'chitin':((0.46,0.46,0.46),0.10,0.70,0.10,1.0,0.25,'chitin'),
 'frame':((0.046,0.048,0.053),0.10,0.46,0.18,0.62,0.22,'metal'),
 'rubber':((0.017,0.017,0.018),0.05,0.62,0.06,0.0,0.15,'noise'),
 'teal':((0.0,0.118,0.110),0.08,0.40,0.10,0.30,0.12,'noise'),
 'logo':((0.62,0.63,0.65),0.06,0.30,0.10,1.0,0.12,'brushed'),
 'groove':((0.020,0.021,0.024),0.05,0.62,0.05,0.45,0.10,'noise'),
}
for n in list(KIND)+['glow','glow_red']:
    m=bpy.data.materials.new(n); m.use_nodes=True
exec(open(HERE+'/geo.py').read())
CANNON=list(OBJS)
exec(open(HERE+'/tendrils.py').read())
scn=bpy.context.scene

def apply_all(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
    for md in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
def shade(ob,ang):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(ang),keep_sharp_edges=True)
for ob in CANNON+TEND:
    apply_all(ob)
    mn=ob.data.materials[0].name if ob.data.materials else ''
    organic=mn in ('flesh','chitin','glow','rubber') or ob.name.startswith(('pod','vein','hose','sinew','tendril','tvein','band','fang','chin','bezel'))
    shade(ob,80 if organic else 38)
def join(obs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); o=bpy.context.active_object; o.name=name; o.data.name=name+'_mesh'; return o
isglow=lambda o: o.data.materials[0].name.startswith('glow')
_cb=[o for o in CANNON if not isglow(o)]; _cg=[o for o in CANNON if isglow(o)]; _tb=[o for o in TEND if not isglow(o)]; _tg=[o for o in TEND if isglow(o)]
c_body=join(_cb,'cannon_body'); c_glow=join(_cg,'cannon_glow'); t_body=join(_tb,'tendril_body'); t_glow=join(_tg,'tendril_glow')
for o in (c_body,t_body,c_glow,t_glow): print('J',o.name,[m.name for m in o.data.materials],sorted(__import__('collections').Counter(p.material_index for p in o.data.polygons).items())); print('TRIS',o.name,sum(len(p.vertices)-2 for p in o.data.polygons))
for o in (c_body,t_body):
    for l in list(o.data.uv_layers): o.data.uv_layers.remove(l)
    o.data.uv_layers.new(name='UVMap')
bpy.ops.object.select_all(action='DESELECT'); c_body.select_set(True); t_body.select_set(True); bpy.context.view_layer.objects.active=c_body
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(55),island_margin=0.002,scale_to_bounds=False)
bpy.ops.uv.pack_islands(rotate=True,margin=0.0025)
bpy.ops.object.mode_set(mode='OBJECT')
scn.render.engine='CYCLES'; scn.cycles.device='CPU'
W=bpy.data.worlds.new('bw'); scn.world=W
def newimg(n,nc):
    im=bpy.data.images.new(n,RES,RES,alpha=False)
    if nc: im.colorspace_settings.name='Non-Color'
    return im
def L(nt,a,b): nt.links.new(a,b)
def math_node(nt,op,a,b=None):
    m=nt.nodes.new('ShaderNodeMath'); m.operation=op
    for i,x in enumerate((a,b)):
        if x is None: continue
        if isinstance(x,(int,float)): m.inputs[i].default_value=x
        else: L(nt,x,m.inputs[i])
    return m.outputs[0]
def setup(pass_,img):
    for n,(col,cv,ro,rv,me,bs,bt) in KIND.items():
        m=bpy.data.materials[n]; nt=m.node_tree; nt.nodes.clear()
        out=nt.nodes.new('ShaderNodeOutputMaterial'); tc=nt.nodes.new('ShaderNodeTexCoord')
        V=tc.outputs['Object']
        nz=nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=55; nz.inputs['Detail'].default_value=6; L(nt,V,nz.inputs['Vector'])
        mc=nt.nodes.new('ShaderNodeMapRange'); mc.inputs['To Min'].default_value=1-cv; mc.inputs['To Max'].default_value=1+cv; L(nt,nz.outputs['Fac'],mc.inputs['Value'])
        mul=nt.nodes.new('ShaderNodeVectorMath'); mul.operation='SCALE'; mul.inputs[0].default_value=col; L(nt,mc.outputs['Result'],mul.inputs['Scale'])
        mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=0.3; mr.inputs['From Max'].default_value=0.7
        mr.inputs['To Min'].default_value=ro-rv/2; mr.inputs['To Max'].default_value=ro+rv/2; L(nt,nz.outputs['Fac'],mr.inputs['Value'])
        tex=nt.nodes.new('ShaderNodeTexImage'); tex.image=img; nt.nodes.active=tex
        if pass_=='normal':
            b=nt.nodes.new('ShaderNodeBsdfPrincipled'); bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bs; bp.inputs['Distance'].default_value=0.0004
            mp=nt.nodes.new('ShaderNodeMapping'); L(nt,V,mp.inputs['Vector'])
            if bt=='organic':
                mp.inputs['Scale'].default_value=(60,260,260)
                n1=nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=1.0; n1.inputs['Detail'].default_value=5; L(nt,mp.outputs['Vector'],n1.inputs['Vector'])
                vo=nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=420; vo.feature='SMOOTH_F1'; L(nt,V,vo.inputs['Vector'])
                h=math_node(nt,'MULTIPLY_ADD',vo.outputs['Distance'],0.6); L(nt,n1.outputs['Fac'],h.node.inputs[2])
                L(nt,h,bp.inputs['Height'])
            elif bt=='brushed':
                mp.inputs['Scale'].default_value=(8,1,3000)
                n1=nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=1.0; n1.inputs['Detail'].default_value=3; L(nt,mp.outputs['Vector'],n1.inputs['Vector']); L(nt,n1.outputs['Fac'],bp.inputs['Height'])
            elif bt=='metal':
                n1=nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=700; n1.inputs['Detail'].default_value=4; L(nt,V,n1.inputs['Vector'])
                sx=nt.nodes.new('ShaderNodeSeparateXYZ'); L(nt,V,sx.inputs[0])
                acc=None
                for c in (0.188,0.362,0.412,0.128):
                    d=math_node(nt,'ABSOLUTE',math_node(nt,'SUBTRACT',sx.outputs['X'],c))
                    acc=d if acc is None else math_node(nt,'MINIMUM',acc,d)
                gr=nt.nodes.new('ShaderNodeMapRange'); gr.inputs['From Min'].default_value=0.0; gr.inputs['From Max'].default_value=0.0009; gr.inputs['To Min'].default_value=-1.0; gr.inputs['To Max'].default_value=0.0
                L(nt,acc,gr.inputs['Value'])
                h=math_node(nt,'MULTIPLY_ADD',n1.outputs['Fac'],0.25); L(nt,gr.outputs['Result'],h.node.inputs[2])
                L(nt,h,bp.inputs['Height']); bp.inputs['Distance'].default_value=0.0012
            elif bt=='chitin':
                mp.inputs['Scale'].default_value=(300,60,60)
                n1=nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=1.0; n1.inputs['Detail'].default_value=4; L(nt,mp.outputs['Vector'],n1.inputs['Vector']); L(nt,n1.outputs['Fac'],bp.inputs['Height'])
            else:
                n1=nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=600; n1.inputs['Detail'].default_value=3; L(nt,V,n1.inputs['Vector']); L(nt,n1.outputs['Fac'],bp.inputs['Height'])
            L(nt,bp.outputs['Normal'],b.inputs['Normal']); L(nt,b.outputs[0],out.inputs[0])
        else:
            em=nt.nodes.new('ShaderNodeEmission')
            if pass_=='color': L(nt,mul.outputs[0],em.inputs['Color'])
            elif pass_=='rough': L(nt,mr.outputs['Result'],em.inputs['Color'])
            elif pass_=='metal': em.inputs['Color'].default_value=(me,me,me,1)
            L(nt,em.outputs[0],out.inputs[0])
bpy.ops.object.select_all(action='DESELECT'); c_body.select_set(True); t_body.select_set(True); bpy.context.view_layer.objects.active=c_body
imgs={}
W.light_settings.distance=0.02
for pass_,bt,nc,samp in [('color','EMIT',False,2),('rough','EMIT',True,2),('metal','EMIT',True,1),('ao','AO',True,int(os.environ.get('AOS','48'))),('normal','NORMAL',True,2)]:
    im=newimg('bake_'+pass_,nc); imgs[pass_]=im
    setup('normal' if pass_ in ('ao','normal') else pass_,im); scn.cycles.samples=samp
    bpy.ops.object.bake(type=bt,margin=6,use_clear=True); print('baked',pass_,flush=True)
os.makedirs(OUT+'/tex',exist_ok=True)
def arr(im): return np.array(im.pixels[:],dtype=np.float32).reshape(RES,RES,4)
col=arr(imgs['color'])[...,:3]; ao=arr(imgs['ao'])[...,0]; ro=arr(imgs['rough'])[...,0]; mt=arr(imgs['metal'])[...,0]
aof=0.30+0.70*ao
def save(name,rgb,nc):
    im=bpy.data.images.new(name,RES,RES,alpha=False)
    if nc: im.colorspace_settings.name='Non-Color'
    a=np.ones((RES,RES,4),np.float32); a[...,:3]=rgb; im.pixels[:]=a.ravel()
    im.filepath_raw=OUT+'/tex/%s.png'%name; im.file_format='PNG'; im.save(); return im
I_base=save('armcannon_basecolor',np.clip(col*aof[...,None],0,1),False)
mr=np.zeros((RES,RES,3),np.float32); mr[...,0]=1; mr[...,1]=np.clip(ro+(1-ao)*0.08,0.04,1); mr[...,2]=mt
I_mr=save('armcannon_metalrough',mr,True)
I_n=save('armcannon_normal',arr(imgs['normal'])[...,:3],True)
def finalmat(name):
    m=bpy.data.materials.new(name+'_F'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=I_base
    t2=nt.nodes.new('ShaderNodeTexImage'); t2.image=I_mr; sp=nt.nodes.new('ShaderNodeSeparateColor')
    tn=nt.nodes.new('ShaderNodeTexImage'); tn.image=I_n; nm=nt.nodes.new('ShaderNodeNormalMap')
    FAC={'flesh':(0.62,0.66,0.62),'chitin':(0.58,0.60,0.58),'frame':(1,1,1),'teal':(0.999,1,1),'logo':(1,0.999,1)}[name]
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs['Factor'].default_value=1.0; mx.inputs[7].default_value=(*FAC,1)
    L(nt,t.outputs['Color'],mx.inputs[6]); L(nt,mx.outputs[2],b.inputs['Base Color']); L(nt,t2.outputs['Color'],sp.inputs['Color']); L(nt,sp.outputs['Green'],b.inputs['Roughness']); L(nt,sp.outputs['Blue'],b.inputs['Metallic'])
    L(nt,tn.outputs['Color'],nm.inputs['Color']); L(nt,nm.outputs['Normal'],b.inputs['Normal'])
    m['aoa_part']=name
    return m
FM={n:finalmat(n) for n in ('flesh','chitin','frame','teal','logo')}
FM['rubber']=FM['frame']; FM['groove']=FM['frame']
GI=bpy.data.images.load(HERE+'/glow_cannon_512.png')
def glowmat(name):
    m=bpy.data.materials.new(name+'_F'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=GI
    L(nt,t.outputs['Color'],b.inputs['Base Color']); L(nt,t.outputs['Color'],b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value=2.2 if name=='glow' else 2.0; b.inputs['Roughness'].default_value=0.15 if name=='glow' else 0.2
    m['aoa_part']=name
    return m
FM['glow']=glowmat('glow'); FM['glow_red']=glowmat('glow_red')
def remap(o):
    me=o.data; names=[m.name for m in me.materials]; finals=[]; idx={}
    for n in names:
        f=FM[n]
        if f.name not in idx: idx[f.name]=len(finals); finals.append(f)
    old=[idx[FM[n].name] for n in names]
    for p in me.polygons: p.material_index=old[p.material_index]
    for i,f in enumerate(finals): me.materials[i]=f
    while len(me.materials)>len(finals): me.materials.pop(index=len(me.materials)-1)
import collections
for o in (c_body,c_glow,t_body,t_glow): print('PRE',o.name,[m.name for m in o.data.materials],sorted(collections.Counter(p.material_index for p in o.data.polygons).items()))
for o in (c_body,c_glow,t_body,t_glow): remap(o)
cannon=join([c_body,c_glow],'AoA_LivingArmCannon')
tend=join([t_body,t_glow],'AoA_ArmCannon_Tendrils')
for n in list(KIND)+['glow','glow_red']:
    bm_=bpy.data.materials.get(n)
    if bm_: bm_.name=n+'_bake'
for f in set(FM.values()):
    if f.name.endswith('_F'): f.name=f.name[:-2]
cannon.data.transform(Matrix.Rotation(math.radians(-90),4,'Z'))
g=lambda v:[v.x,v.z,-v.y]
tend['aoa_elbow']=g(TEND_INFO['elbow']); tend['aoa_shoulder']=g(TEND_INFO['shoulder']); tend['aoa_wrist']=g(TEND_INFO['wrist'])
cannon['aoa_muzzles']=[[-0.0178,BZ,0.572],[0.0178,BZ,0.572]]
cannon['aoa_wrist_z']=0.215
print('FINAL TRIS cannon',sum(len(p.vertices)-2 for p in cannon.data.polygons),'tendrils',sum(len(p.vertices)-2 for p in tend.data.polygons))
print('mats',[m.name for m in cannon.data.materials],[m.name for m in tend.data.materials])
for o in list(bpy.data.objects):
    if o not in (cannon,tend): bpy.data.objects.remove(o)
for im in list(bpy.data.images):
    if im.name.startswith('bake_'): bpy.data.images.remove(im)
for im in (I_base,I_mr,I_n,GI): im.pack()
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/aoa_living_armcannon.blend')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=HERE+'/raw.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_extras=True,export_image_format='JPEG',export_image_quality=90)
print('EXPORTED')
