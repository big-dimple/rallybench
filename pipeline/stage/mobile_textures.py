"""Derive touch-device atlases from the original stage. Requires Pillow with AVIF."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2] / 'public/assets'
# Packed pages must be resized separately. Never premultiply data channels
# (normal/occlusion texture alpha may be roughness or another scalar).
layers = {'noise': 5, 'tile_c': 6, 'tile_n': 7, 'bark_base': 8, 'bark_nrm': 8,
          'imp_ao': 3, 'imp_base': 3, 'imp_nrm': 3, 'road_crack': 4}
for folder in ['stage/tex', 'veg']:
    for path in sorted((root / folder).glob('*.avif')):
        dest = root / 'mobile' / path.relative_to(root)
        dest.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(path) as im:
            count = layers.get(path.stem, 1)
            w, h = im.width, im.height // count
            assert im.height == count * h and w % 2 == h % 2 == 0
            small = Image.new(im.mode, (w // 2, im.height // 2))
            for i in range(count):
                page = im.crop((0, i*h, w, (i+1)*h))
                # Independent channels preserve packed material values.
                channels = [c.resize((w//2, h//2), Image.Resampling.LANCZOS) for c in page.split()]
                small.paste(Image.merge(im.mode, channels), (0, i*h//2))
            small.save(dest, quality=78, subsampling='4:4:4', speed=7)
            print(path.name, im.mode, im.size, small.size, dest.stat().st_size, flush=True)
