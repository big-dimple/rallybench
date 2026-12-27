"""Build a decoder-independent material set for phones. Requires Pillow with AVIF."""
import gzip
import json
from pathlib import Path
import struct

from PIL import Image


def main():
    root = Path(__file__).resolve().parents[1] / 'public/assets'
    info = json.loads((root / 'stage/tex.json').read_text(encoding='utf8'))
    arrays, blob = {}, bytearray()
    for key in ('road_agg_c', 'road_agg_n', 'road_crack', 'tile_c', 'tile_n', 'noise'):
        item = info[key]
        count = item['layers']
        # Keep alpha independent of RGB. The channels store different physical
        # properties, including heights, pore masks and water normals.
        with Image.open(root / 'mobile/stage' / item['file']) as img:
            w, h = img.width // 2, img.height // (2 * count)
            bands = [channel.resize((w, h * count), Image.Resampling.BOX)
                     for channel in img.convert('RGBA').split()]
            pixels = Image.merge('RGBA', bands).tobytes()
        data = gzip.compress(pixels, compresslevel=6, mtime=0)
        arrays[key] = dict(dtype='u8', shape=[count, h, w, 4], offset=len(blob),
                           bytes=len(data), rawBytes=len(pixels), codec='gz')
        blob.extend(data)
    header = json.dumps(dict(meta={}, arrays=arrays), separators=(',', ':')).encode()
    target = root / 'mobile/stage/surfaces.pack'
    target.write_bytes(b'VPK1' + struct.pack('<I', len(header)) + header + blob)
    print(target.name, target.stat().st_size)


if __name__ == '__main__':
    main()
