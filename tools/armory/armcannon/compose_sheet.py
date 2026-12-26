# 1920x1080 turnaround sheet: dark grey, labeled views + logo close-up (Barlow Condensed / IBM Plex Mono)
import subprocess, io
from PIL import Image, ImageDraw, ImageFont, ImageFilter
D='/workspace/armcannon/sheet2/'; F='/usr/share/fonts/truetype/sand-box/google/'
BC=F+'Barlow Condensed/BarlowCondensed-Bold.ttf'; PM=F+'IBM Plex Mono/IBMPlexMono-Medium.ttf'
import os
if not os.path.exists(PM): PM=F+'IBM Plex Mono/IBMPlexMono-Regular.ttf'
W,H=1920,1080; BG=(28,29,31)
im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im)
def font(p,s): return ImageFont.truetype(p,s)
def trim(p, pad=24):
    a=Image.open(D+p).convert('RGB'); g=a.convert('L').point(lambda v:255 if v>22 else 0); bb=g.getbbox()
    if not bb: return a
    x0,y0,x1,y1=bb; return a.crop((max(0,x0-pad),max(0,y0-pad),min(a.width,x1+pad),min(a.height,y1+pad)))
def place(p, box, label, sub):
    x,y,w,h=box
    d.rounded_rectangle((x,y,x+w,y+h),radius=10,fill=(36,37,40),outline=(58,60,64),width=1)
    a=trim(p); s=min((w-30)/a.width,(h-62)/a.height); a=a.resize((int(a.width*s),int(a.height*s)),Image.LANCZOS)
    # tint panel bg to match the render bg
    im.paste(a,(x+(w-a.width)//2,y+40+(h-50-a.height)//2))
    d.text((x+14,y+10),label,font=font(BC,24),fill=(235,238,240))
    d.text((x+14+d.textlength(label,font=font(BC,24))+12,y+17),sub,font=font(PM,12),fill=(124,255,79))
# header
import cairosvg
logo=cairosvg.svg2png(url='/workspace/alienonape/brand/ufo_logo/preview_straight/aoa_ufo_4_compact_straight_c_level_axis_reverse.svg',output_height=46)
lg=Image.open(io.BytesIO(logo)).convert('RGBA'); im.paste(lg,(40,26),lg)
d.text((40+lg.width+18,18),'AOA LIVING ARM CANNON',font=font(BC,52),fill=(245,246,248))
d.text((40+lg.width+20,78),'ARMORY V1 · BIO-MECH FOREARM WEAPON · TURNAROUND SHEET',font=font(PM,15),fill=(31,163,156))
d.text((W-40,30),'aoa_living_armcannon.glb',font=font(PM,15),fill=(170,174,180),anchor='ra')
d.text((W-40,54),'elbow origin · barrel +Z · logo outer side',font=font(PM,13),fill=(120,124,130),anchor='ra')
d.line((40,108,W-40,108),fill=(58,60,64),width=1)
# grid
G=16; top=124
place('q34.png',(40,top,920,500),'3/4 VIEW','PERSPECTIVE')
place('logo.png',(40+920+G,top,W-40-(40+920+G),500),'LOGO PLATE','ENGRAVED BRUSHED SILVER · OUTER SIDE')
row2=top+500+G; h2=H-30-row2; w2=(W-80-3*G)//4
for i,(p,l,s) in enumerate([('left.png','LEFT','OUTER · ORTHO'),('right.png','RIGHT','INNER · ORTHO'),('top.png','TOP','ORTHO'),('front.png','FRONT','MUZZLES · ORTHO')]):
    place(p,(40+i*(w2+G),row2,w2,h2),l,s)
# swatches
sw=[('FRAME','#2b2e33'),('TEAL','#1FA39C'),('CORE','#7cff4f'),('LED','#FF1B20'),('FLESH','SKIN')]
x=W-40; y=H-22
for n,c in reversed(sw):
    t=n; tw=d.textlength(t,font=font(PM,11)); x-=tw+30
    if c!='SKIN': d.rectangle((x,y-10,x+12,y+2),fill=c)
    else: d.rectangle((x,y-10,x+12,y+2),outline=(200,170,90))
    d.text((x+16,y-11),t,font=font(PM,11),fill=(150,154,160))
d.text((40,H-33),'FLESH / CHITIN / VEIN TENDRILS TAKE THE WEARER\'S SKIN (Au GOLD · HulK OLIVE) · FRAME, TEAL, LOGO AND GLOW ARE FIXED',font=font(PM,11),fill=(120,124,130))
im.save('/workspace/alienonape/armory_assets/guns/armcannon_sheet_1920x1080.png'); print('ok')
