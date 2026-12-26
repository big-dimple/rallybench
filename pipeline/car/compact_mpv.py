"""Rebake only texture sizes for the lightweight rally conversion.
Run with Python 3 + Pillow with AVIF enabled, then run mpv_finish.py and compact_mpv.mjs.
The localized masters in public/assets/car are never overwritten.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[2] / 'public/assets'
SRC, OUT = ROOT / 'car', ROOT / 'mpv'
OUT.mkdir(exist_ok=True)

def optimize(p):
    if p.name=='exterior_base.avif':
        return
    name,_,kind=p.stem.partition('_')
    if kind=='base' or kind=='emit' or p.name=='ground_ao.avif':
        # Keep the original driver, dashboard lettering, fabric, grime and lights.
        copyfile(p,OUT/p.name)
        return
    if kind.startswith('prt'):
        size=768 if name in ('driver','cabin','exterior') else 512
        quality=72
    elif kind.startswith('ind'):
        size,quality=256,67
    elif kind=='fill':
        size,quality=768,70
    elif kind=='nrm':
        size,quality=(2048 if name in ('driver','cabin','exterior') else 1024),75
    elif kind=='orm':
        size,quality=(1536 if name in ('driver','cabin','exterior') else 768),72
    elif name=='scratch':
        size,quality=1024,70
    else: raise ValueError(p.name)
    with Image.open(p) as im:
        out=im.resize((size,size),Image.Resampling.LANCZOS)
        # These are channels of measured data, not photographs. Avoid chroma subsampling.
        out.save(OUT/p.name,'AVIF',quality=quality,speed=7,subsampling='4:4:4',max_threads=2)
    print(p.name,(OUT/p.name).stat().st_size,flush=True)

if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(optimize,sorted(SRC.glob('*.avif'))))
