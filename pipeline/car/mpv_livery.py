"""Chinese markings for the high-roof car. All coordinates use the original
4K master atlases. Change the ink only, leaving paint, seams and grime intact.
Offline requirements: numpy, opencv-python-headless, Pillow and Node.js.
"""
from pathlib import Path
import os
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONT_DIR = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts'
CHINESE = os.environ.get('MPV_FONT', str(FONT_DIR / 'msyhbd.ttc'))
X, Y, XY, REV = (Image.Transpose.FLIP_LEFT_RIGHT, Image.Transpose.FLIP_TOP_BOTTOM,
                 Image.Transpose.TRANSPOSE, Image.Transpose.TRANSVERSE)
WHITE, BLACK, BLUE = (232, 227, 211), (32, 29, 27), (32, 46, 77)


def lettering(text, width, height, *, font=CHINESE, slant=0, angle=0):
    # Supersample the type before fitting it to the worn original print.
    face = ImageFont.truetype(font, 240)
    glyph = Image.new('L', (int(face.getlength(text)) + 100, 420))
    ImageDraw.Draw(glyph).text((38, 22), text, font=face, fill=255, stroke_width=2, anchor='lt')
    glyph = glyph.crop(glyph.getbbox())
    if slant:
        dx = int(slant*glyph.height)
        glyph = glyph.transform((glyph.width+dx, glyph.height), Image.Transform.AFFINE,
                                (1, slant, -dx, 0, 1, 0), Image.Resampling.BICUBIC)
    glyph = glyph.resize((width, height), Image.Resampling.LANCZOS)
    if angle:
        glyph = glyph.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    return glyph


def restore(rgb, mask, grow=1):
    # Inpaint only the old ink, not the whole rectangular label.
    if not np.any(mask):
        return
    mask = np.uint8(mask)*255
    if grow:
        mask = cv2.dilate(mask, np.ones((2*grow+1, 2*grow+1), np.uint8))
    rgb[:] = cv2.inpaint(rgb, mask, 3, cv2.INPAINT_TELEA)


def ink(rgb, mask, color, opacity=1):
    weight = np.asarray(mask, np.float32)[:, :, None]*(opacity/255)
    # Transfer a little of the surface texture into the lettering.
    grain = rgb.astype(np.float32) - cv2.GaussianBlur(rgb, (0, 0), 2)
    rgb[:] = np.clip(rgb*(1-weight) + (color + grain*.47)*weight, 0, 255)


class Patch:
    """Local coordinates are always expressed from the viewer's side."""
    def __init__(self, im, box, flip):
        self.im, self.box, self.flip = im, box, flip
        self.rgb = np.array(im.crop(box).transpose(flip).convert('RGB'))

    def done(self):
        self.im.paste(Image.fromarray(self.rgb).transpose(self.flip), self.box)

    def erase(self, box, threshold, grow=1):
        x,y,r,b = box
        grey = cv2.cvtColor(self.rgb, cv2.COLOR_RGB2GRAY)
        mask = np.zeros_like(grey, bool)
        mask[y:b,x:r] = True
        restore(self.rgb, mask & (grey > threshold if threshold > 0 else grey < -threshold), grow)

    def label(self, center, size, text, color, **options):
        x,y = center
        mask = Image.new('L', (self.rgb.shape[1], self.rgb.shape[0]))
        glyph = lettering(text, *size, **options)
        mask.paste(glyph, (int(x-glyph.width/2), int(y-glyph.height/2)))
        ink(self.rgb, mask, color)


def plates(im):
    # Sample the actual condensed 8 of TR 40084. Like sun's registration(),
    # repeat a single original glyph five times on both bumper plates.
    back = Patch(im, (3900,185,4045,735), REV)
    p = back.rgb
    sample = cv2.cvtColor(p[37:105,394:437], cv2.COLOR_RGB2GRAY)
    eight = Image.fromarray(np.uint8(np.clip((211-sample.astype(float))*255/172, 0, 255)))
    eight = eight.crop(eight.point(lambda x: 255 if x > 110 else 0).getbbox())
    # Keep the black surround, the enamel grain and the slight slant of the UV island.
    back.erase((48,33,500,117),-170,1)
    # Clean enamel in the gaps is a better donor than the black stamped rim.
    rng=np.random.default_rng(86)
    for x in range(49,499):
        top=round(33-(x-49)*.012)
        p[top:top+85,x]=np.clip(cv2.GaussianBlur(p[top:top+85,x:x+1],(1,9),2)[:,0].astype(float)
                                 +rng.normal(0,1.4,(85,1)),0,255)
    glyph = eight.resize((40,64),Image.Resampling.LANCZOS)
    for i in range(5):
        x = 140 + 57*i
        y = round(44 - x*.012)
        ink(p[y:y+64,x:x+40],glyph,(32,30,28))
    back.done()
    front = Patch(im,(1868,3045,2098,3160),Y)
    front.erase((61,43,160,69),-143)
    small = eight.resize((13,22),Image.Resampling.LANCZOS)
    for i in range(5):
        x=72+i*17
        ink(front.rgb[45:67,x:x+13],small,BLACK)
    front.done()


def race_number(p, eight, four, *, roof=False):
    """Leave the actual 8 alone. Form the 6 with the lower bowl of the same
    stencil, and sample the existing ink through the remaining strokes."""
    x,y,w,h = eight
    u,v,r,b = four
    donor = p.rgb[y:y+h, x:x+w].copy()
    target = p.rgb[v:b, u:r]
    grey = cv2.cvtColor(target, cv2.COLOR_RGB2GRAY)
    old = (grey > 125) if roof else (grey < 116)
    # Cover just the old numeral. Sample clean paper from between the digits.
    background = target.copy()
    restore(background, old, 2)
    stroke = np.uint8(np.clip((cv2.cvtColor(donor,cv2.COLOR_RGB2GRAY).astype(float)-65)/120*255
                               if roof else (172-cv2.cvtColor(donor,cv2.COLOR_RGB2GRAY).astype(float))/112*255,0,255))
    shape = cv2.resize(stroke,(400,560),interpolation=cv2.INTER_CUBIC)
    # Follow the ink on the lower bowl. Use tangent curves for the shoulder
    # and terminal of the open 6, including the generous old rally stencil.
    def arc(a,b,c,d):
        t = np.linspace(0,1,64)[:,None]
        return (1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t**2*c+t**3*d
    shoulder = np.concatenate([
        arc([4,373],[4,369],[6,193],[6,160]),
        arc([6,160],[6,42],[81,4],[201,4]),
        arc([201,4],[332,4],[393,56],[393,161]),
        [[393,181],[239,181]],
        arc([239,181],[239,113],[237,91],[200,91]),
        arc([200,91],[158,91],[157,122],[157,167]),
        [[157,258]],
        arc([157,258],[214,217],[397,216],[397,367]),
        [[397,376],[243,376]],
        arc([243,376],[243,285],[154,288],[154,375])])
    shape[:375] = 0
    cv2.fillPoly(shape,[np.int32(shoulder)],255)
    shape=cv2.GaussianBlur(shape,(7,7),1.1)
    # Match the width and bearing of the old 4, including its small baseline offset.
    mask = np.zeros(grey.shape,np.uint8)
    a=(r-u-w)//2
    c=(b-v-h)//2
    mask[c:c+h,a:a+w] = cv2.resize(shape,(w,h),interpolation=cv2.INTER_AREA)
    # Transfer real print grain without leaving an outline of the old 4.
    color = np.median(donor[stroke>218],axis=0)
    painted = np.broadcast_to(color, target.shape).copy()
    painted[c:c+h,a:a+w] = np.where((stroke>229)[:,:,None],donor,color)
    core=cv2.erode(old.astype('uint8'),np.ones((9,9),np.uint8))>0
    painted[core]=target[core]
    alpha=mask.astype(float)[:,:,None]/255
    target[:]=np.clip(background*(1-alpha)+painted*alpha,0,255)


def doors(im):
    for box,flip,dx,dy in [((965,2350,1355,2890),XY,0,0), ((2750,2410,3150,2950),REV,103,-22)]:
        p = Patch(im,box,flip)
        # The corners, border and original speckled adhesive stay in place.
        p.erase((72+dx,46+dy,375+dx,89+dy),99)
        p.label((219+dx,68+dy),(240,31),'淀山湖拉力赛',WHITE,slant=.10)
        if flip==XY:
            race_number(p,(81,121,132,178),(220,114,366,305))
        else:
            race_number(p,(184,98,136,178),(324,92,468,282))
        if flip==XY:
            badges=[(470,128),(470,172),(470,214),(470,248)]
            sill=(224,365)
        else:
            badges=[(72,105),(72,151),(72,193),(72,227)]
            sill=(327,342)
        for (x,y),name,threshold,color,height in zip(badges,
                ['冰川','红隼','哈尔登','山地电台'],[-148,-98,136,-118],[BLUE,BLACK,WHITE,BLACK],[19,15,17,14]):
            # The red mountain symbol is part of the last sponsor's trademark.
            radio=name=='山地电台'
            p.erase((x-(37 if radio else 48),y-height//2-3,x+59 if radio else x+48,y+height//2+4),threshold,1)
            p.label((x+10 if radio else x,y),(69 if radio else 62,height),name,color,slant=.12 if name=='红隼' else 0)
        x,y=sill
        p.erase((x-76,y-18,x+75,y+17),112)
        p.label(sill,(82,24),'野狼',(137,128,115),slant=.12)
        p.done()
    roof=Patch(im,(34,1600,540,2260),REV)
    race_number(roof,(134,119,186,246),(328,110,537,374),roof=True)
    roof.done()


def exterior_labels(im):
    plates(im)
    doors(im)
    # Preserve the baked outlines of the sponsor patches on the hood, front
    # valance, rear wings and mudflaps. No rectangular overlays.
    for box,flip,crop,threshold,center,size,name,color,angle in [
        ((2820,3120,3970,3300),Y,(402,119,435,132),125,(419,126),(27,9),'拖车',WHITE,0),
        ((55,941,375,1120),X,(53,68,270,119),138,(161,95),(155,40),'哈尔登',WHITE,1),
        ((1325,938,1710,1150),X,(83,91,275,150),-152,(180,122),(124,43),'冰川',BLUE,1),
        ((3020,438,3410,639),X,(65,81,290,151),138,(179,117),(175,37),'助农专车',WHITE,8),
        ((3360,1110,3710,1280),Y,(65,39,295,112),138,(181,75),(175,37),'助农专车',WHITE,-8),
        ((0,2960,185,3260),X,(59,174,165,208),139,(113,191),(77,24),'野狼车队',WHITE,0),
        ((1350,3100,1610,3350),XY,(43,156,148,191),138,(96,173),(77,24),'野狼车队',WHITE,0),
        ((2200,3100,2535,3320),Y,(28,112,135,144),138,(79,128),(77,24),'野狼车队',WHITE,0),
        ((2200,3100,2535,3320),X,(56,113,166,149),138,(108,130),(77,24),'野狼车队',WHITE,0),
        ((1190,3010,1430,3100),Y,(74,43,165,61),-107,(118,52),(58,13),'红隼',BLACK,-2),
        ((2530,3010,2780,3100),Y,(78,41,169,59),-107,(123,50),(58,13),'红隼',BLACK,2),
        ((1800,2470,2310,2595),Y,(36,45,478,95),135,(256,70),(259,40),'山地电台',WHITE,0),
        ((2080,2730,2620,2865),X,(73,51,518,104),130,(295,77),(259,40),'山地电台',WHITE,0),
        ((180,3570,1050,3770),X,(78,72,639,143),138,(355,111),(335,55),'山地电台',WHITE,0),
    ]:
        p=Patch(im,box,flip)
        p.erase(crop,threshold)
        p.label(center,size,name,color,slant=.12,angle=angle)
        p.done()


def helmet(im):
    # Cover both sides of the helmet in one print pass. The straightened
    # pattern follows the shell, including letters split across UV seams.
    raw=subprocess.check_output(['node',str(Path(__file__).with_name('mpv_helmet.mjs'))])
    uv=np.frombuffer(raw,np.float32).reshape(4096,4096,2)
    idx=np.nonzero(uv[:,:,0])
    mx,my=uv[idx].T
    rgb=np.array(im.convert('RGB'))
    old=rgb[idx].astype(np.float32)
    grey=old @ np.array([.299,.587,.114],np.float32)
    sheet=Image.new('RGBA',(2520,900))
    def print_at(center,size,text,color,slant=0):
        x,y=center
        glyph=lettering(text,*size,slant=slant)
        sheet.paste((*color,255),(round(x-size[0]/2),round(y-size[1]/2)),glyph)
    # Reference positions in a 1512 x 540 proof of the unwrapped shell.
    def area(x1,y1,x2,y2):
        return (mx>=x1/.6)&(mx<=x2/.6)&(my>=y1/.6)&(my<=y2/.6)
    for left in (False,True):
        def x(a):
            return 1512-a if left else a
        def band(x1,y1,x2,y2):
            return area(min(x(x1),x(x2)),y1,max(x(x1),x(x2)),y2)
        def mark(x0,y0,w,h,*args):
            print_at((round(x(x0)/.6),round(y0/.6)),(round(w/.6),round(h/.6)),*args)
        # Match the underlying finish and keep the pinstripes and helmet fittings.
        red=band(1015,357,1168,421) | band(932,161,1013,189)
        cream=band(805,281,880,307) | band(1304,369,1386,400) | band(757,403,814,415)
        dark=band(1346,149,1440,169) | band(1453,149,1512,170)
        # Exclude the cream stripe at the edge of the red panel.
        stripe = (my < 609) & (abs(mx - 1260) > 669) & (my > 545)
        for mask,test in ((red, (grey > 91) & ~stripe), (cream, grey < 180), (dark, grey > 29)):
            group=mask&test
            if not np.any(group): continue
            # Estimate clean material from the same paint stripe so padding
            # across a texture seam will not pull in the neighboring fabric.
            base=np.median(old[mask&~test],axis=0)
            old[group]=base
        mark(1091,380,96,34,'野狼',WHITE,.14)
        mark(1092,409,89,14,'拉力车队',WHITE)
        mark(972,175,54,13,'北极光',WHITE,.08)
        mark(843,296,60,14,'索尔巴克',BLACK)
        mark(1343,384,57,13,'哈尔登',BLACK)
        mark(784,411,45,6,'编号 0417',(74,58,49))
        mark(1384,160,62,12,'野狼车队',(159,37,28))
    # Front trim straddles the cylindrical cut.
    glyph=lettering('北极光',130,20)
    for x0 in (-65,2455):
        sheet.paste((*WHITE,255),(x0,256),glyph)
    overlay=np.asarray(sheet)
    # cv2.remap has a 32767px side limit. Limit each batch of samples.
    for start in range(0,len(mx),30000):
        s=slice(start,start+30000)
        rgba=cv2.remap(overlay,mx[s,None],my[s,None],cv2.INTER_LINEAR)[:,0,:]
        a=rgba[:,3:4].astype(np.float32)/255
        old[s]=old[s]*(1-a) + rgba[:,:3]*a
    rgb[idx]=np.uint8(np.clip(old,0,255))
    im.paste(Image.fromarray(rgb))


def suit(im):
    # The blue and green sleeve band breaks up into six tiny charts.
    # Remove the fragmented print while retaining its embroidered stripes.
    for box,flip,spots in [
        ((2860,3540,2970,3640),XY,[(17,15,89,51),(31,52,53,70)]),
        ((3450,3745,3550,3830),XY,[(30,48,54,74)]),
        ((3910,3690,4000,3780),XY,[(49,21,68,74),(26,42,41,62)]),
        ((4040,3770,4096,3840),XY,[(17,17,52,39)]),
        ((216,3780,282,3850),XY,[(41,14,58,45)]),
        ((2320,3760,2420,3830),Y,[(39,22,72,46)]),
    ]:
        p=Patch(im,box,flip)
        for spot in spots:
            p.erase(spot,163,0)
        p.done()
    # Each half of the shoulder patch has its own UV island. Leave space
    # either side of the seam, retaining the woven border and gold bird.
    for box,flip,crop,threshold,center,size,text,color in [
        ((1000,3120,1235,3320),X,(105,77,185,116),-103,(145,96),(42,40),'红',BLACK),
        ((3680,3150,3910,3350),X,(39,99,165,140),-101,(88,119),(42,40),'隼',BLACK),
        ((0,3110,285,3300),Y,(67,58,144,105),100,(105,71),(45,17),'山地',WHITE),
        ((450,3640,795,3880),Y,(167,131,226,151),147,(194,141),(45,12),'哈尔登',WHITE),
        ((0,3650,315,3900),X,(259,124,314,150),144,(286,137),(45,12),'哈尔登',WHITE),
    ]:
        p=Patch(im,box,flip)
        p.erase(crop,threshold)
        p.label(center,size,text,color,slant=.08)
        if text=='山地':
            p.label((105,93),(45,17),'电台',(224,174,49))
        p.done()


def cabin(im):
    # Small stencilled legends, aligned with the existing switches and buttons.
    panel=Patch(im,(2160,3015,2670,3380),XY)
    for x,y,w,h,label in [
        (93,133,38,15,'点火'), (174,133,47,15,'启动'), (266,133,57,15,'总电源'),
        (128,72,16,10,'开'), (128,99,16,10,'关'), (238,352,85,10,'野狼 · 86'),
        (190,375,29,12,'油泵'), (233,375,30,12,'车灯'), (275,375,26,12,'电控'),
        (100,446,30,13,'模式'),
    ]:
        panel.erase((x-w//2-3,y-h//2-3,x+w//2+4,y+h//2+4),120)
        panel.label((x,y),(w,h),label,(206,203,188))
    panel.done()
    for box,flip,labels in [
        ((155,3710,289,3810),X,[(72,43,39,9,'淀山湖拉力',-146),(72,59,37,14,'86',-141)]),
        ((1110,3520,1280,3650),X,[(66,41,49,8,'山地电台',102),(132,45,10,7,'开',104),
            (44,82,23,7,'车手',105),(86,82,29,7,'领航员',105),(125,82,24,7,'耳机',105)]),
        ((1005,3590,1140,3705),Y,[(46,66,25,9,'清洗',102),(91,66,24,9,'喇叭',104),
            (68,78,54,6,'发车前关闭车灯',96)]),
        ((3540,3480,3920,3620),X,[(124,91,108,15,'维修 14:20',123)]),
        ((1780,3520,2040,3650),X,[(127,61,108,14,'胎压  1.9 巴',-135)]),
        ((1360,3625,1560,3750),X,[(105,66,79,21,'北极光',-127)]),
        ((850,3610,1040,3750),X,[(96,76,65,20,'底盘  017',-132)]),
        ((366,3450,560,3570),X,[(101,59,47,10,'哈尔登',112),(57,101,36,8,'总里程',116),(147,101,39,8,'赛段里程',116)]),
        ((2360,3660,2550,3820),X,[(97,43,45,7,'冷胎气压',-145),(97,57,57,6,'前轮  1.9 巴',-138),(97,64,57,6,'后轮  1.9 巴',-138),(97,75,45,6,'起步前检查',-138)]),
        ((2100,3390,2490,3580),XY,[(88,296,52,10,'灭火拉环',136)]),
        ((3050,3590,3390,3760),XY,[(120,246,31,8,'保险丝',116),(113,258,27,6,'风扇',118),(113,266,27,6,'加热',118),(113,275,27,6,'雾灯',118),(113,283,27,6,'油泵',118)]),
    ]:
        p=Patch(im,box,flip)
        for x,y,w,h,text,threshold in labels:
            p.erase((x-w//2-2,y-h//2-1,x+w//2+2,y+h//2+1),threshold)
            p.label((x,y),(w,h),text,(198,193,180) if threshold>0 else (59,55,48))
        p.done()


def engine(im):
    for box,labels in [
        ((1710,887,1790,960),[(41,30,32,7,'散热器',-130),(41,39,50,7,'最高 1.4 巴',-130)]),
        ((491,1942,680,2014),[(95,34,144,16,'野狼 涡轮增压',133)]),
        ((950,960,1140,1040),[(119,46,33,16,'野狼 017',-144)]),
    ]:
        p=Patch(im,box,X)
        for x,y,w,h,text,threshold in labels:
            p.erase((x-w//2-2,y-h//2-1,x+w//2+2,y+h//2+2),threshold,0)
            p.label((x,y),(w,h),text,WHITE if threshold>0 else BLACK)
        p.done()
