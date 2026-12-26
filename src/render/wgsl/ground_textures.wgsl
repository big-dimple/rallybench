@group(2) @binding(0) var sharpRepeat: sampler;                            // repeat, 16 x anisotropic
@group(2) @binding(1) var softRepeat: sampler;                             // repeat, 4 x anisotropic, for noise
@group(2) @binding(2) var aggColor: texture_2d<f32>;                       // stones and bitumen, 1.5 m: colour
@group(2) @binding(3) var aggShape: texture_2d<f32>;                       //   slope u, slope v, random number per stone, height -3 .. +1 mm
@group(2) @binding(4) var crackTex: texture_2d<f32>;                       // 5.6 x 22.4 m: distance to the nearest crack, half width, number of the block, distance to a sealing band
@group(2) @binding(5) var tileColor: texture_2d_array<f32>;                // layers T_*: colour, height (gravel, needles: rank)
@group(2) @binding(6) var tileShape: texture_2d_array<f32>;                //   slope u, slope v, height
@group(2) @binding(7) var noiseTex: texture_2d_array<f32>;                 // layers N_*
@group(2) @binding(10) var trackTex: texture_2d<f32>;                      // what the tyres have done, see outside_tracks.wgsl

const T_LITTER = 0; const T_MOSS = 1; const T_TURF = 2; const T_MUD = 3; const T_GRAVEL = 4; const T_NEEDLES = 5; const T_ROCKY = 6;
const N_ROAD = 0; const N_WAVE = 1; const N_FINE = 2; const N_COARSE = 3; const N_WATER = 4;
