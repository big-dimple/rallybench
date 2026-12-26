"""Baked timber sign, enamel bus stop, tile, fruit and cloth for the stage props."""
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

root = Path(__file__).resolve().parents[2]/'public/assets/stage'
fonts = Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
bold = os.environ.get('MPV_FONT', str(fonts/'msyhbd.ttc'))
brush = os.environ.get('MPV_BRUSH_FONT', str(fonts/'simkai.ttf'))
img = Image.new('RGB',(2048,1024),'#593728')
p = ImageDraw.Draw(img)

def text(x,y,s,n,color,font=bold,stroke=0):
    f = ImageFont.truetype(font,n)
    p.text((x,y),s,font=f,fill=color,anchor='mm',stroke_width=stroke)

# Gilt carved nameboard, scalloped corners and a hand-painted cinnabar seal.
p.rectangle((0,0,1439,323),'#702b1c')
for k in (19,28):
    p.rounded_rectangle((k,k,1439-k,323-k),24,outline='#dfaa5d',width=4 if k==19 else 2)
for k,ch in enumerate('淀山湖土菜馆'):
    x=175+201*k
    text(x+4,171,ch,190,'#3a1b0f',brush,6)
    text(x,162,ch,190,'#ffe6a2',brush,4)
p.rounded_rectangle((1302,81,1398,251),8,fill='#ba3320',outline='#fac680',width=5)
for j,c in enumerate('农家'): text(1350,122+79*j,c,73,'#ffe4af',brush,2)
p.rectangle((0,332,1439,655),'#145a54')
p.rounded_rectangle((16,348,1423,639),24,outline='#ede4cd',width=7)
# The village bus symbol is a stencil on the shelter header.
p.rounded_rectangle((81,387,267,562),22,outline='#fff5d9',width=14)
p.rounded_rectangle((103,414,245,495),7,fill='#fff5d9')
for x in (115,234):
    p.ellipse((x-12,512,x+12,536),fill='#fff5d9')
    p.rounded_rectangle((x-14,552,x+14,590),8,fill='#fff5d9')
text(827,486,'村 口 候 车 亭',172,'#fff6dd')
p.rectangle((0,664,704,842),'#f0debb')
text(352,749,'农 家 鲜 货',105,'#833023',brush,2)
p.rectangle((716,664,1439,842),'#ece1c4')
text(1078,745,'村口   —   湖畔',87,'#133c3a')
p.rectangle((1450,0,1669,810),'#af3020')
p.rectangle((1461,13,1658,795),outline='#f9c27d',width=4)
for j,c in enumerate('农家土菜'): text(1560,118+j*187,c,155,'#ffebb5',brush,3)
p.rectangle((1680,0,2047,810),'#dccdaf')
p.rectangle((1698,19,2028,165),fill='#136457')
text(1863,88,'村口站',84,'#f5ead4')
for i,ch in enumerate(['村口','松林','石桥','湖畔']):
    y=236+150*i
    if i<3: p.line((1757,y,1757,y+150),fill='#376853',width=9)
    p.ellipse((1733,y-24,1781,y+24),fill='#a32417' if not i else '#376853')
    text(1904,y-3,ch,74,'#232821')
colors=['#774127','#3b2820','#bd8752','#384042','#224942','#c72b17','#e5ae4f','#d9721e','#77732a','#d6c4aa','#902315','#2b302c']
for j,color in enumerate(colors):
    p.rectangle((170*j,854,170*j+169,1023),color)
rng=np.random.default_rng(86)
def noise(w,h,amp):
    q=Image.fromarray(rng.normal(0,amp,(h,w)).astype('float32'))
    return np.asarray(q.resize(img.size, Image.Resampling.BICUBIC))
grain=noise(90,100,5)+noise(2048,1024,5)+noise(22,750,4)
grain[:,1440:]=grain[:,1440:]*.67
grain[854:,0:510]+=noise(10,820,15)[854:,0:510]
grain[854:,850:1020]+=np.sin(np.arange(170)*.52)[:,None]*17
rgb=np.array(img).astype(float)+grain[:,:,None]
base=Image.fromarray(np.uint8(np.clip(rgb,0,255)))
base.save(root/'stops_base.avif',quality=83,speed=7,subsampling='4:4:4')
gy,gx=np.gradient(grain)
normal=np.stack([127-gx*.86,127+gy*.86,np.full_like(gy,254)],axis=-1)
Image.fromarray(np.uint8(normal)).resize((512,256)).save(root/'stops_nrm.avif',quality=60)
orm=Image.new('RGB',(128,64),(245,161,2))
ImageDraw.Draw(orm).rectangle((0,21,89,40),fill=(245,105,18))
orm.save(root/'stops_orm.avif',quality=80)
