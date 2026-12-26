struct RoadChunk { origin: vec3f, s0: f32, s1: f32, radius: f32, pad: vec2f }
@group(2) @binding(8) var<storage, read> roadChunks: array<RoadChunk>;
@group(2) @binding(9) var<storage, read> landChunks: array<vec4f>;         // five per chunk, the rows of land.pack
/** Number of the chunk and which copy is drawn (0 = the stage, 1, 2 = its mirror image behind the start and the finish, see ends.wgsl), both in instance_index. */
const END_SHIFT = 14u;
/** -1 for the images: a reflection turns left-handed what was right-handed. */
fn hand(end: u32) -> f32 { return select(1.0, -1.0, end > 0u); }

/** One row of road.pack (36 bytes), see docs/ASSETS.md. */
struct RoadVertex {
  @location(0) pos: vec4f,       // snorm16x4, relative to the origin of the chunk, times 32767 / 4096 m
  @location(1) nrm: vec2f,       // snorm16x2, octahedral
  @location(2) ds: vec2f,        // float32x2: metres to the right of the centre line, metres along the stage
  @location(3) a: vec4f,         // snorm16x4: level of the water over the ground (x .08 m), distance beyond the edge of the tarmac, distance to the outline of a repair (< 0 inside), driven line (x 4 m)
  @location(4) b: vec4f,         // unorm8x4: dirt, cracks, needles, moss
  @location(5) c: u32,           // fat bitumen (8 bits), free (8 bits), heading / PI (snorm16)
}
struct RoadIn {
  @builtin(position) pix: vec4f,
  @location(0) rel: vec3f,                            // place relative to the camera
  @location(1) normal: vec3f,
  @location(2) p: vec2f,                              // d, s - s0
  @location(3) a: vec4f,                              // water, over, patch, line in metres
  @location(4) b: vec4f,
  @location(5) c: vec3f,                              // fat, direction to the right (x, y)
  @location(6) @interpolate(flat) s0: f32,
  @location(7) @interpolate(flat) hand: f32,          // -1 in the images behind the ends of the stage
}

const ROAD_SCALE = 32767.0 / 4096.0;
fn road_vertex(v: RoadVertex, id: u32) -> RoadIn {
  let end = id >> END_SHIFT; let k = roadChunks[id & ((1u << END_SHIFT) - 1u)]; var o: RoadIn; o.rel = world_image((k.origin - V.cam) + v.pos.xyz * ROAD_SCALE, end); o.pix = V.viewProj * vec4f(o.rel, 1); o.normal = world_image_dir(oct_decode(v.nrm), end); o.hand = hand(end); o.p = vec2f(v.ds.x, v.ds.y - k.s0);
  o.a = v.a * vec4f(.08, 4, 4, 4); o.b = v.b; let u = unpack4x8unorm(v.c); let h = unpack2x16snorm(v.c).y * PI; o.c = vec3f(u.x, world_image_dir(vec3f(cos(h), -sin(h), 0), end).xy); o.s0 = k.s0; return o;
}

@vertex fn road_vs(v: RoadVertex, @builtin(instance_index) id: u32) -> RoadIn { return road_vertex(v, id); }

/** One row of land.pack (20 bytes), see docs/ASSETS.md. */
struct LandVertex {
  @location(0) pos: vec4f,       // snorm16x4, relative to the origin of the chunk, times its scale
  @location(1) nrm: vec2f,       // snorm8x2, octahedral
  @location(2) a: vec2f,         // unorm8x2: turf, moss
  @location(3) b: vec4f,         // unorm8x4: bare, mud, wet, shoulder
  @location(4) sd: u32,          // unorm16 (s - s0) / (s1 - s0), snorm16 d / 160
}
struct LandIn {
  @builtin(position) pix: vec4f,
  @location(0) rel: vec3f,
  @location(1) normal: vec3f,
  @location(2) xy: vec2f,                             // metres east and north of the origin of the chunk
  @location(3) m: vec4f,                              // turf, moss, bare, mud
  @location(4) k: vec4f,                              // wet, shoulder, s, d
  @location(5) @interpolate(flat) origin: vec2f,
  @location(6) @interpolate(flat) end: u32,           // 1, 2 = image behind an end of the stage
}
fn land_vertex(v: LandVertex, id: u32) -> LandIn {
  let end = id >> END_SHIFT; let chunk = id & ((1u << END_SHIFT) - 1u); let c = landChunks[chunk * 5u]; let e = landChunks[chunk * 5u + 4u]; let q = v.pos.xyz * c.w; var o: LandIn; o.rel = world_image((c.xyz - V.cam) + q, end); o.pix = V.viewProj * vec4f(o.rel, 1); o.normal = world_image_dir(oct_decode(v.nrm), end); o.end = end; o.xy = q.xy; o.origin = c.xy;
  o.m = vec4f(v.a, v.b.xy); o.k = vec4f(v.b.zw, mix(e.x, e.y, unpack2x16unorm(v.sd).x), unpack2x16snorm(v.sd).y * 160); return o;
}

@vertex fn land_vs(v: LandVertex, @builtin(instance_index) id: u32) -> LandIn { return land_vertex(v, id); }

struct WaterVertex { @location(0) pos: vec3f, @location(1) depth: f32, @location(2) sd: vec2f }                    // rows of water_vb in land.pack: world place, depth in metres, stage coordinates
struct WaterIn { @builtin(position) pix: vec4f, @location(0) rel: vec3f, @location(1) xy: vec2f, @location(2) k: vec3f }
fn water_vertex(v: WaterVertex, id: u32) -> WaterIn { var o: WaterIn; o.rel = world_image(v.pos - V.cam, id >> END_SHIFT); o.pix = V.viewProj * vec4f(o.rel, 1); o.xy = v.pos.xy; o.k = vec3f(v.depth, v.sd); return o; }

@vertex fn water_vs(v: WaterVertex, @builtin(instance_index) id: u32) -> WaterIn { return water_vertex(v, id); }
