"""Bake the two weathered verge markers from the stage's own timber and metal.
Run from the checkout with Pillow (AVIF), NumPy and OpenCV installed.
MPV_FONT and MPV_BRUSH_FONT override the two local typefaces.
"""
from pathlib import Path
import os

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

stage = Path(__file__).resolve().parents[2] / 'public/assets/stage'
fonts = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts'
brush = os.environ.get('MPV_BRUSH_FONT', str(fonts / 'simkai.ttf'))
bold = os.environ.get('MPV_FONT', str(fonts / 'msyhbd.ttc'))
rng = np.random.default_rng(1947)
W, H = 1536, 1024
y, x = np.mgrid[:H,:W].astype(np.float32)
base = np.ones((H,W,3),np.float32)*72
orm = base.copy()
orm[:] = [238,152,0]
height = np.zeros((H,W),np.float32)


def noise(w,h):
    return cv2.resize(rng.normal(size=(h,w)).astype('f'),(W,H),interpolation=cv2.INTER_CUBIC)


def blur(mask,sigma):
    return cv2.GaussianBlur(mask,(0,0),sigma)


def tint(mask,color):
    a = mask[:,:,None].clip(0,1)
    base[:] = (1-a)*base+a*color


def mask():
    return Image.new('L',(W,H))


def pixels(m):
    return np.asarray(m,dtype='f')/255


def letters(x,y,txt,size,font,stroke=0):
    m=mask()
    d=ImageDraw.Draw(m)
    d.text((x,y),txt,font=ImageFont.truetype(font,size),anchor='mm',stroke_width=stroke,fill=255)
    return pixels(m)


# Cross-cut fir, split along the grain. Knots bend the rings and fibres
# together. Shade the underside of the slab and darken exposed end grain.
fine = noise(W,H)
weather = noise(74,51)+.5*noise(360,300)
warp = y+noise(4,6)*5 + np.sin(x*.009+y*.012)*4
for a,b,r in [(89,107,48),(737,229,40),(476,50,25),(290,452,47),(828,367,54),(668,551,31),(96,579,30)]:
    radius = np.hypot((x-a)*.55,y-b)
    influence = np.exp(-(radius/r)**2)
    warp += (y-b)*1.2*influence
    height -= influence*np.sin(radius*.58)*.46 + 1.5*np.exp(-(radius/(.24*r))**2)
rings = np.sin(warp*.77+.09*noise(11,160))
fibre = cv2.remap(noise(36,1024), x, warp, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
grain = fibre*.55 + np.minimum(0,rings)**3 + .16*fine
split = cv2.remap(noise(9,1024),x,warp,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
cracks = np.clip((-split-1.32)*2,0,1)
grain -= 2.6*cracks
base[:] = (np.array([101,77,55]) + (grain*13 + fine*3 + weather*6 + noise(16,9)*6)[:,:,None])
base[:] *= (.75+.25*np.minimum(1,np.minimum(x,1018-x).clip(0)/75))[:,:,None]
height += grain*.4 + fine*.05
orm[:,:,1] = 149 + grain*15 + weather*12
orm[:,:,0] = 239 - cracks*75
# Moss, silvering and water runs on the driest and wettest edges.
edge = np.minimum.reduce([x-16,1006-x,y-16,291-y])
tint((.85-edge/26+.4*weather+.15*fine).clip(0,.62)*(y<300),[54,56,35])
tint((weather*.18-.025).clip(0,.56),[137,137,125])
tint((y>306)*.26,[100,97,89])
for a in (109,913):
    for b in (46,262):
        drop = np.maximum(y-b,0)
        stain = np.clip(1-np.abs((x-a)+np.sin(y*.059)*1.6)/9,0,1)*np.exp(-drop/38)*(y>b)
        tint(stain*.58,[45,31,23])
        height -= np.exp(-((x-a)**2+(y-b)**2)/113)*2.2
# Faded bone paint within the routed lettering. No independent light source.
paint = sum(letters(175+i*135,150,c,132,brush,4) for i,c in enumerate('淀山湖土菜馆'))
routed = blur(paint,1.1)
height -= 1.9*routed
wear = np.clip(1.24 + .15*fine + .12*weather + .13*grain - .65*cracks,0,1)
tint(blur(paint,3)*.82,[26,19,12])
tint(paint*wear,[244,231,194])
tint(paint*(.1+.05*grain),[173,149,113])
# Long cuts, short splits and mineral streaks in the edge of the old plank.
tint((1-np.abs(y-158-.55*np.sin(x*.024))/1.3).clip(0,1)*.72,[29,24,17])

# Pressed metal, matching the blue and porcelain of the native road signs.
# The edges reveal abraded zinc and rust around both retaining screws.
stock=Image.open(stage/'props_base.avif').convert('RGB')
blue=np.median(np.asarray(stock.crop((1127,570,1187,648))),axis=(0,1))
blue=.69*blue+.31*np.array([68,86,84])
paper=[201,200,178]
plate=(x>1022)&(y<704)
a=mask()
d=ImageDraw.Draw(a)
d.rounded_rectangle((1058,31,1500,640),radius=41,width=11,outline=255)
d.rounded_rectangle((1071,385,1487,628),radius=22,fill=255)
d.rectangle((1071,386,1487,500),fill=255)
# Enamel bus pictogram, with negative space for the windscreen.
d.rounded_rectangle((1153,102,1405,320),radius=34,fill=255)
d.rounded_rectangle((1175,151,1383,243),radius=12,fill=0)
d.rounded_rectangle((1228,118,1330,134),radius=6,fill=0)
for cx in [1196,1362]:
    d.ellipse((cx-16,265,cx+16,297),fill=0)
    d.rounded_rectangle((cx-15,308,cx+15,345),radius=6,fill=255)
a=pixels(a)
a*=1-letters(1279,496,'村口站',117,bold,1)
tint(plate.astype('f'),blue)
tint(a,paper)
height[plate]=(.26*blur(a,1.7)+fine*.028)[plate]
orm[plate]=[248,112,23]
distance = np.minimum.reduce([x-1042,1516-x,y-16,656-y])
chipped=(1-distance*.104+.42*weather+.5*fine).clip(0,1)*plate
tint(chipped,[85,70,55])
for cy in (66,602):
    radius=np.hypot(x-1279,y-cy)
    rust=np.exp(-(radius/14)**2)+.58*np.maximum(0,1-np.abs(x-1279)/8)*np.exp(-np.abs(y-cy)/42)*(y>cy)
    tint(rust,[112,69,42])
    height[plate]-=rust[plate]*.8
base[plate] += (fine*2+weather*2.8+noise(165,4)*1.7)[plate,None]
base[plate] *= (1-.18*np.clip((y[plate]-512)/133,0,1))[:,None]
# Directional grain for the bench, supports and metal tube.
metal=(x>1016)&(y>=705)
base[metal]=np.array([109,112,110])+(fine*4+weather*9+noise(230,7)*7)[metal,None]
height[metal]=fine[metal]*.09
orm[metal]=[221,137,146]
# Copy matching material channels from the native conifer posts. These
# include the bark fissures and the damp, darkened colours of this forest.
gy,gx=np.gradient(height)
normal=np.stack([-gx,gy,np.ones_like(gx)],-1)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
normal=(normal+1)*127.5
for key,layer,quality in [('base',base,81),('nrm',normal,65),('orm',orm,65)]:
    atlas=Image.fromarray(np.uint8(np.clip(layer,0,255)))
    raw=Image.open(stage/('props_'+key+'.avif')).convert('RGB')
    atlas.paste(raw.crop((15,27,281,1037)).resize((239,398),Image.Resampling.LANCZOS),(5,622))
    atlas.paste(raw.crop((955,1868,1092,2005)).resize((228,228),Image.Resampling.LANCZOS),(260,760))
    if key!='base':
        atlas=atlas.resize((768,512),Image.Resampling.LANCZOS)
    atlas.save(stage/('stops_'+key+'.avif'),quality=quality,speed=7,subsampling='4:4:4')
