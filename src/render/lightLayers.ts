/** Expand the shared exponent before upload. Forest light and the encoded
 * direction coefficients in shortLight are in [0, 1]. Square-root encoding
 * keeps detail in the shade at the same four bytes per texel as RGB9E5.
 */
export function lightLayers(words: Uint32Array): Uint8Array {
  const bytes = new Uint8Array(words.length * 4);
  const curve = new Uint8Array(32 * 512);
  for (let e = 0; e < 32; e++) {
    const gain = 2 ** (e - 24);
    for (let v = 0; v < 512; v++) {
      curve[e * 512 + v] = Math.round(255 * Math.sqrt(Math.min(1, v * gain)));
    }
  }
  for (let i = 0; i < words.length; i++) {
    const w = words[i], e = (w >>> 27) * 512;
    bytes[4*i] = curve[e + (w & 511)];
    bytes[4*i+1] = curve[e + ((w >>> 9) & 511)];
    bytes[4*i+2] = curve[e + ((w >>> 18) & 511)];
    bytes[4*i+3] = 255;
  }
  return bytes;
}
