import json,struct,io,sys
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]
b=open(src,'rb').read(); l=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+l])
o=20+l; bl=struct.unpack('<I',b[o:o+4])[0]; bin_=b[o+8:o+8+bl]
# map image index -> usage
use={}
for m in j['materials']:
    p=m.get('pbrMetallicRoughness',{})
    for k,t in [('base',p.get('baseColorTexture')),('mr',p.get('metallicRoughnessTexture')),('n',m.get('normalTexture')),('e',m.get('emissiveTexture'))]:
        if t: use[j['textures'][t['index']]['source']]=k
Q={'base':84,'mr':80,'n':88,'e':85}
SZ={'base':2048,'mr':1024,'n':2048,'e':512}
views=j['bufferViews']; newbin=bytearray(); remap={}
imgdata={}
for i,im in enumerate(j['images']):
    bv=views[im['bufferView']]; data=bin_[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']]
    pi=Image.open(io.BytesIO(data)); pi.load()
    k=use.get(i,'base'); s=SZ[k]
    if pi.width>s: pi=pi.resize((s,s),Image.LANCZOS)
    out=io.BytesIO(); pi.convert('RGB').save(out,'WEBP',quality=Q[k],method=6); imgdata[im['bufferView']]=out.getvalue(); im['mimeType']='image/webp'
    print(i,k,pi.size,len(data),'->',len(imgdata[im['bufferView']]))
for vi,bv in enumerate(views):
    ext=bv.get('extensions',{}).get('EXT_meshopt_compression')
    tgt = ext if ext else (bv if bv.get('buffer',0)==0 else None)
    if tgt is None: continue
    data=imgdata.get(vi) or bin_[tgt.get('byteOffset',0):tgt.get('byteOffset',0)+tgt['byteLength']]
    while len(newbin)%16: newbin+=b'\0'
    tgt['byteOffset']=len(newbin); tgt['byteLength']=len(data); newbin+=data
j['buffers'][0]['byteLength']=len(newbin)
for t in j['textures']:
    s=t.pop('source'); t.setdefault('extensions',{})['EXT_texture_webp']={'source':s}
for e in ('extensionsUsed','extensionsRequired'):
    j.setdefault(e,[]); 
    if 'EXT_texture_webp' not in j[e]: j[e].append('EXT_texture_webp')
for m in j['materials']:
    p=m.setdefault('pbrMetallicRoughness',{})
    if m['name']=='flesh': p['baseColorFactor']=[0.62,0.66,0.62,1]; p['metallicFactor']=0.15; p['roughnessFactor']=0.6
    if m['name']=='chitin': p['metallicFactor']=0.25; p['roughnessFactor']=0.5
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
while len(newbin)%4: newbin+=b'\0'
outb=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(newbin))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(newbin),0x004E4942)+bytes(newbin)
open(dst,'wb').write(outb); print('size',len(outb))
