import { places } from '../net/name.ts';

// Both ends share one small, locally typeset mask. Keep letters with accents
// together and balance long lines by measured width, including mixed scripts.
export function plateLines(name: string, width: (s: string) => number, limit: number) {
  const chars = places(name);
  if (width(name) <= limit) return [name];
  let best = Infinity, lines = [name];
  for (let i = 1; i < chars.length; i++) {
    const left = chars.slice(0, i).join('').trimEnd(), right = chars.slice(i).join('').trimStart();
    const cost = Math.max(width(left), width(right));
    if (cost < best) { best = cost; lines = [left, right]; }
  }
  return lines;
}

// Packed R8 levels 512x128 through 8x2. See plate_ink in car.wgsl.
export function plateMask(name: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '900 100px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  const lines = plateLines(name, s => ctx.measureText(s).width, 805);
  const height = 104 / lines.length;
  for (const [i, line] of lines.entries()) {
    ctx.save();
    const n = places(line).length;
    ctx.letterSpacing = Math.max(0, Math.min(22, (400 - ctx.measureText(line).width) / n)) + 'px';
    const m = ctx.measureText(line);
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    ctx.translate(256, 12 + (i + .5) * height);
    ctx.scale(Math.min(1.18 / lines.length, 409 / (w + 2)), Math.min(1.32 / lines.length, (height - 7) / (h + 2)));
    const x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.strokeText(line, x, y);
    ctx.fillText(line, x, y);
    ctx.restore();
  }
  const pixels = ctx.getImageData(0, 0, 512, 128).data;
  const mask = new Uint8Array((512 * 128 - 4) * 4 / 3);
  for (let i = 0; i < 512 * 128; i++) mask[i] = pixels[4 * i + 3];
  let start = 0, out = 512 * 128;
  for (let w = 512; w > 8; w /= 2) {
    const next = out;
    for (let y = 0; y < w / 4; y += 2) for (let x = 0; x < w; x += 2) {
      const i = start + y * w + x;
      mask[out++] = (mask[i] + mask[i+1] + mask[i+w] + mask[i+w+1] + 2) >> 2;
    }
    start = next;
  }
  return mask;
}
