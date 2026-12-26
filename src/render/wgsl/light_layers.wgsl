// Each height slice is a standard 2D image. Filter within that slice,
// then interpolate decoded light between the two neighbouring heights.
@group(0) @binding(11) var ambientVolume: texture_2d_array<f32>;
fn volume_sample(p: vec3f) -> vec3f {
  if (F.simpleLight > .5) { return vec3f(.15,.16,.18); }
  let top = i32(textureNumLayers(ambientVolume)) - 1;
  let z = clamp(p.z * f32(top + 1) - .5, 0., f32(top));
  let lo = i32(z);
  let a = textureSampleLevel(ambientVolume, linearClamp, p.xy, lo, 0.).rgb;
  let b = textureSampleLevel(ambientVolume, linearClamp, p.xy, min(lo+1,top), 0.).rgb;
  return mix(a*a, b*b, fract(z));
}
