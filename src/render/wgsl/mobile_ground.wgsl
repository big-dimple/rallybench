// Separate fragment entries keep the desktop material, mirror and HDR probe
// lookups out of the phone pipelines, even before the first picture check.
fn forest_light(rel: vec3f, n: vec3f, sd: vec2f, pix: vec2f) -> vec3f {
  let diffuse = vec3f(.25,.28,.315) * (.65 + .35 * n.z);
  if (F.simpleLight > .5) { return diffuse; }
  let baked = safe_range(ground_light(sd, 0.), diffuse, .44);
  var light = mix(diffuse, baked, .53);
  if (F.sun > .001) {
    let visible = sun_visible_ground(world_fold(rel + V.cam) - V.cam, n, pix);
    light += F.sunColor * (F.sun * visible * max(dot(n,F.sunDir),0.) / PI);
  }
  return light * clamp(beside_sky(rel), .09, 1.);
}

@fragment fn road_mobile(i: RoadIn) -> @location(0) vec4f {
  let p = i.p + vec2f(0,i.s0);
  let sd = vec2f(p.y, baked_d(p.x));
  let n = normalize(i.normal);
  let grain = textureSample(aggColor, softRepeat, p / 1.5).rgb;
  let stone = textureSample(aggShape, softRepeat, p / 1.5);
  let noise = textureSample(noiseTex, softRepeat, p / 5.7, N_ROAD);
  let grit = textureSample(noiseTex, softRepeat, p / 1.13, N_ROAD);
  let cuts = textureSample(crackTex, softRepeat, p / vec2f(5.6,22.4) + vec2f(.5,.03));
  let onRoad = 1. - smoothstep(-.09,.09,i.a.y + .13*(grit.r-.5));
  let repair = 1. - smoothstep(-.016,.016,i.a.z);
  let worn = 1. - smoothstep(.08,.26,abs(abs(sd.y-i.a.w)-.78));
  let crack = (1.-smoothstep(.0,.025,cuts.x-.175*cuts.y*i.b.y)) * (1.-repair);
  let tracks = tyre_tracks(p) * max(i.hand,0.);

  // Keep a pigment under every texel. Texture data only modulates that
  // pigment, so even a constant white texture cannot turn the road white.
  let flecks = clamp(dot(grain,vec3f(3.,5.,2.)),0.,1.);
  let detail = (.62+.65*flecks) * (.77+.46*grit.g) * (.76+.48*noise.b);
  let asphalt = vec3f(.083,.077,.071) * detail * (1.-.32*repair-.43*crack);
  let gravel = mix(vec3f(.18,.094,.042),vec3f(.084,.116,.031),i.b.w) * (.56+.88*grit.b);
  let pigment = mix(gravel,asphalt,onRoad*(1.-.65*i.b.x)) * (1.-.38*tracks.z);
  let light = forest_light(i.rel,n,sd,i.pix.xy);
  let puddle = smoothstep(-.002,.003,i.a.x+.006*(noise.r-.5)+.002*(stone.a-.5));
  let wet = onRoad * clamp(.24+.52*puddle+.21*worn+.15*noise.g-tracks.x,0.,1.);
  let eye = normalize(-i.rel);
  let rim = 1.-sat(dot(n,eye));
  let sheen = wet * rim*rim * (.3+.7*grit.r) * (.3+.7*stone.a);
  let reflection = mix(vec3f(.052,.084,.123),vec3f(.19,.124,.071),evening());
  var c = pigment * light + reflection * (sheen * clamp(light.g*4.,.12,1.));
  if (F.simpleLight < .5) {
    let lamps = safe_range(beside_lamps(i.rel,n,.45),vec3f(0),1.);
    c += lamps * (pigment + vec3f(.06*sheen));
  }
  // Linear radiance, before the fixed mobile exposure. Leave headroom
  // for fog without clipping the contrast between asphalt and standing water.
  return vec4f(safe_range(c, pigment*.25, .155),1.);
}

@fragment fn land_mobile(i: LandIn) -> @location(0) vec4f {
  let p = i.xy + i.origin;
  let grain = textureSample(noiseTex, softRepeat, p*.28, N_FINE);
  let moss = textureSample(tileColor, softRepeat, p*.48, T_MOSS).rgb;
  let earth = textureSample(tileColor, softRepeat, p*.73, T_LITTER).rgb;
  let green = smoothstep(.1,.76,max(i.m.x,i.m.y)+.48*(grain.g-.5));
  let bare = smoothstep(.08,.82,max(max(i.m.z,i.m.w),i.k.y));
  let leaf = mix(vec3f(.156,.075,.027),vec3f(.063,.134,.029),green);
  let base = mix(leaf, vec3f(.15,.095,.054),bare);
  let detail = min(mix(earth,moss,green),vec3f(.26));
  let pigment = mix(base,detail,.36) * (.69+.62*grain.b) * (1.-.36*i.k.x);
  let lit = pigment * forest_light(i.rel,normalize(i.normal),i.k.zw,i.pix.xy);
  return vec4f(safe_range(lit,base*.22,.19),1.);
}
