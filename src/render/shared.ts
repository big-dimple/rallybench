/** WGSL text that every shader of the world starts with: uniforms, soft light, sky and fog, materials, sun. */
import { touchLayout } from '../ui/device';
import layers from './wgsl/light_layers.wgsl?raw';
import frame from './wgsl/frame.wgsl?raw';
import ends from './wgsl/ends.wgsl?raw';
import ambient from './wgsl/ambient.wgsl?raw';
import brdf from './wgsl/brdf.wgsl?raw';
import surface from './wgsl/surface.wgsl?raw';
import sun from './wgsl/sun.wgsl?raw';
import light from './wgsl/light.wgsl?raw';
import mirrorInputs from './wgsl/mirror_inputs.wgsl?raw';
import around from './wgsl/around.wgsl?raw';
import beside from './wgsl/outside_light.wgsl?raw';
import { WIDE } from '../world/wide';
import { besideTwo, sunTwo } from './two';

// Shader declarations, upload format and bind layout must agree for every
// pass, including mirrors, replay and the cockpit.
export const mobileLighting = touchLayout();
const volume = mobileLighting ? layers : `
@group(0) @binding(11) var ambientVolume: texture_3d<f32>;
fn volume_sample(p: vec3f) -> vec3f {
  return textureSampleLevel(ambientVolume, linearClamp, p, 0.).rgb;
}`;

/** On the page of an online race the shaders know two cars (two.ts). */
export const SHARED = [`const MOBILE_LIGHT = ${mobileLighting};`, frame, ends, volume, ambient, brdf, surface, WIDE ? sunTwo(sun) : sun, light, WIDE ? besideTwo(beside) : beside].join('\n');
/** For road, ditch water, props: uses group 1. */
export const SHARED_GROUND = SHARED + '\n' + mirrorInputs + around;
