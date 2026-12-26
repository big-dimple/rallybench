"""Use the original finish beneath the translation patches. Keep UI Chinese.
The source commit is this repository's original art, already available locally.
Pillow plus a CJK font (MPV_FONT can override the Windows default).
"""
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageFilter, ImageOps
from io import BytesIO
import os, subprocess
from compact_mpv import SRC, OUT

BASE = '01a695caefc210e3644b00fa36582603b1bc5e88'
def original(name):
    fn = name+'_base.avif'
    path = 'public/assets/car/'+fn
    base = subprocess.check_output(['git','show',BASE+':'+path],cwd=SRC)
    return base

def clean(im, box, patch):
    # Borrow the original paint and dirt near the mark. Feather the join.
    x,y,r,b = box
    tex=im.crop(patch).resize((r-x,b-y),Image.Resampling.BICUBIC)
    mask=Image.new('L',tex.size,0)
    ImageDraw.Draw(mask).rectangle((3,3,r-x-4,b-y-4),fill=255)
    im.paste(tex,(x,y),mask.filter(ImageFilter.GaussianBlur(1.6)))

def exterior():
    im=Image.open(BytesIO(original('exterior'))).convert('RGBA')
    # Preserve all the mechanical labels and the weathered 84 race numbers.
    # Remove advertising from the bonnet and rear bumper.
    clean(im,(431,225,1325,494),(437,110,1331,219))
    for x in [2958,3163,3338,3519,3724]:
        clean(im,(x-15,3175,x+141,3254),(x-15,3098,x+141,3171))
    # Door plates already have the grit and edge shading of the real sheet.
    for x,y,w,h in [(1006,2410,58,306),(3080,2464,62,307)]:
        clean(im,(x,y,x+w,y+h),(x+5,y+7,x+13,y+h-8))
    # Bring the stock blue and red closer to graphite and oxide red. Use the
    # coat painted at bake time to leave mud, grille, rubber and glass alone.
    r,g,b,a=im.split()
    coat=Image.open(SRC/'exterior_orm.avif').getchannel(0)
    strength=coat.point(lambda t:max(0,min(238,(t-100)*1.65)))
    navy=ImageChops.multiply(strength,ImageChops.subtract(b,r).point(lambda t:min(255,max(0,(t-5)*13))))
    wine=ImageChops.multiply(strength,ImageChops.subtract(r,g).point(lambda t:min(255,max(0,(t-58)*5))))
    cream=ImageChops.multiply(strength,g.point(lambda t:min(240,max(0,(t-115)*3))))
    paint=im.convert('RGB')
    paint=Image.composite(Image.merge('RGB',(r.point(lambda t:t*.9),g.point(lambda t:t*.926),b.point(lambda t:t*1.003))),paint,cream)
    paint=Image.composite(Image.merge('RGB',(g.point(lambda t:t*.94+36),g.point(lambda t:t*.95+40),b.point(lambda t:t*.7+41))),paint,navy)
    paint=Image.composite(Image.merge('RGB',(r.point(lambda t:t*.83),g.point(lambda t:t*.95+7),b.point(lambda t:t*.84+7))),paint,wine)
    paint.putalpha(a)
    # The number plate is the original UV island: bolts, edge and shadows stay.
    plate=Image.new('RGB',(488,96),'#183d7c')
    ink=ImageDraw.Draw(plate)
    ink.rounded_rectangle((3,3,484,92),8,outline='#c8d0cd',width=3)
    f=ImageFont.truetype(os.environ.get('MPV_FONT','C:/Windows/Fonts/msyhbd.ttc'),64)
    for k,ch in enumerate('沪C·51788'):
        ink.text(([65,120,162,201,257,313,369,424][k],43),ch,font=f,fill='#e3e1d7',anchor='mm')
    dirt=ImageOps.grayscale(paint.crop((794,482,1282,578))).point(lambda t:185+.3*t)
    plate=ImageChops.multiply(plate,dirt.convert('RGB'))
    paint.paste(plate.transpose(Image.Transpose.TRANSVERSE),(3925,211))
    front=plate.resize((116,31),Image.Resampling.LANCZOS).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    paint.paste(front,(1922,3088))
    return paint

def finish():
    for name in ('exterior','driver','cabin','under'):
        dest=OUT/(name+'_base.avif')
        if name == 'exterior':
            exterior().save(dest, 'AVIF', quality=83, speed=7, subsampling='4:4:4', max_threads=5)
        else:
            # Keep the first-person dashboard, fabric and helmet at master
            # resolution with no second lossy encode.
            dest.write_bytes(original(name))
        print(dest.name,dest.stat().st_size)

if __name__=='__main__': finish()
