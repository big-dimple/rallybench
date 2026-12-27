// Group 1 of road, ditch water and other wet ground: pictures of the surroundings.
@group(1) @binding(0) var mirrorTex: texture_2d<f32>;                      // the world mirrored at the plane of the road, fog included, blurred levels, alpha = 1 / distance from the mirrored camera (1 x 1 in the views where it does not exist)
@group(1) @binding(1) var aroundCube: texture_cube<f32>;                   // the world around the car, world axes, blurred levels (roughness * 6), alpha = 1 / distance

/** Place in the mirrored picture for a place on the screen (0 .. 1, without jitter; also beyond the borders). The picture shows more than the screen: a strip at both sides and what lies below, but nothing above the horizon. */
fn mirror_uv(still: vec2f) -> vec2f { return still * V.mirrorClip.xz + V.mirrorClip.yw; }
