"""Use the original finish beneath the translation patches. Keep UI Chinese.
The source commit is this repository's original art, already available locally.
Requires Pillow with AVIF support, numpy, opencv-python-headless, and Node 24.
Override the Windows font default with MPV_FONT (CJK). The race number uses the
original artwork. The registration is typeset locally by the game.
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from io import BytesIO
import subprocess
from compact_mpv import SRC, OUT
from mpv_livery import exterior_labels, helmet, suit, cabin, engine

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
    # Remove advertising from the bonnet and rear bumper.
    clean(im,(431,225,1325,494),(437,110,1331,219))
    for x in [2958,3163,3338,3519,3724]:
        clean(im,(x-15,3175,x+141,3254),(x-15,3098,x+141,3171))
    exterior_labels(im)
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
    return paint

def finish():
    for name in ('exterior','driver','cabin','under'):
        dest=OUT/(name+'_base.avif')
        if name == 'exterior':
            im = exterior()
        else:
            im = Image.open(BytesIO(original(name))).convert('RGB')
            if name == 'driver':
                helmet(im)
                suit(im)
            elif name == 'cabin':
                cabin(im)
            else:
                engine(im)
        im.save(dest, 'AVIF', quality=85, speed=7, subsampling='4:4:4', max_threads=5)
        print(dest.name,dest.stat().st_size)


def road_maps():
    """The same materials through the glass and in reflections, at screen scale."""
    road = OUT / 'road'
    road.mkdir(exist_ok=True)
    for name, base, normal, data, light in [
        ('cabin', 1280, 768, 512, 320),
        ('driver', 896, 512, 384, 256),
        ('wheel', 512, 384, 256, 192),
    ]:
        for suffix, size in [('base', base), ('nrm', normal), ('orm', data)] + [('prt'+str(k), light) for k in range(8)]:
            fn = name + '_' + suffix + '.avif'
            with Image.open(OUT/fn) as source:
                image = source.resize((size, size), Image.Resampling.LANCZOS)
                image.save(road/fn, 'AVIF', quality=77 if suffix=='base' else 68,
                           speed=7, subsampling='4:4:4', max_threads=4)


if __name__=='__main__':
    finish()
    road_maps()
