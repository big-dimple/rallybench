// The mirror is rendered once by Probes. Sample it directly instead of
// tracing the multi-lobe desktop material. Use the same projected view for
// the car, its wheels and trees, including the moving horizon and jitter.
fn wet_view(pix: vec2f, ripple: vec2f, level: f32, fallback: vec3f) -> vec3f {
  if (F.simpleLight > .5 || textureDimensions(mirrorTex).x < 2u) { return fallback; }
  let uv = mirror_uv(pix * V.size.zw - V.jitter.xy + ripple);
  let light = textureSampleLevel(mirrorTex, linearClamp, uv, level).rgb;
  let edge = min(uv, 1.-uv);
  return mix(fallback, safe_range(light, fallback, 1.5), smoothstep(0.,.024,min(edge.x,edge.y)));
}

fn forest_light(rel: vec3f, n: vec3f, sd: vec2f, pix: vec2f) -> vec3f {
  let diffuse = vec3f(.245,.245,.245) * (.65 + .35 * n.z);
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
  let asphalt = vec3f(.068,.064,.059) * detail * (1.-.32*repair-.43*crack);
  let gravel = mix(vec3f(.18,.094,.042),vec3f(.084,.116,.031),i.b.w) * (.56+.88*grit.b);
  let pigment = mix(gravel,asphalt,onRoad*(1.-.65*i.b.x)) * (1.-.38*tracks.z);
  let light = forest_light(i.rel,n,sd,i.pix.xy);
  // Height of the water relative to the worn stone surface in millimetres.
  // The vehicle pushes water out of the wheel tracks onto their edges.
  let dx = dpdx(i.p); let dy = dpdy(i.p);
  let waves = textureSample(noiseTex, softRepeat, p/11.3, N_WAVE);
  let ripple = textureSample(noiseTex, softRepeat, p*.5+F.time*vec2f(.038,.099), N_WATER);
  let height = max(i.a.x*1000.,i.a.x*360.);
  let depth = height + 1.9*(grit.r-.5) + .8*(grit.b-.5) + 1.7*(waves.z-.5)
    - 1.45*worn + .5*(.62-stone.a) + 1.4*tracks.w - tracks.x*clamp(.5*(height+5.),2.,14.);
  let pool = onRoad * smoothstep(-.25,.32,depth) * (1.-.7*tracks.y);
  let damp = onRoad * smoothstep(-5.,-.8,depth+1.6*(noise.g-.5));
  let eye = normalize(-i.rel);
  let cosine = sat(dot(eye, normalize(mix(n,vec3f(0,0,1),pool))));
  let rim = 1.-cosine;
  let fresnel = .021 + .94*rim*rim*rim*rim*rim;
  var offset = (ripple.xy-.5)*.008;
  if (pool > .01 && F.rain > 0. && length(i.rel)<12.) {
    let ring = rain_rings(vec2f(p.x,p.y-64.*floor(i.s0/64.)),dx,dy,F.time,F.rain);
    offset += ring.xy * (1.-smoothstep(5.,12.,length(i.rel)));
  }
  let grainSlope = (stone.xy-.5)*.048 + (grit.rg-.5)*.018;
  let distortion = mix(grainSlope,offset,pool) * vec2f(.5,1.) / max(V.tanY,.2);
  let reflected = wet_view(i.pix.xy,distortion,mix(3.6-.8*damp,.15,pool),light*.24);
  let under = mix(pigment*(1.-.43*damp),vec3f(.009,.009,.008),pool);
  let coat = onRoad * (.08+.46*damp+.18*worn) * (.45+.55*stone.a);
  let weight = mix(coat*(.055+.32*fresnel),fresnel,pool);
  var c = mix(under*light,reflected,weight);
  if (F.simpleLight < .5) {
    let waterN = normalize(vec3f(-offset,1));
    let lamps = beside_lamps_ground(i.rel,eye,n,under,n,coat,.31,waterN,pool,.055);
    c += clamp(lamps,vec3f(0),vec3f(.34));
  }
  // Keep detail in dark reflections and roll off sky and lamp highlights.
  let peak = max(c.r,max(c.g,c.b));
  c /= 1.+max(0.,peak-.11)*4.;
  return vec4f(safe_range(c,pigment*.25,.26),1.);
}

@fragment fn water_mobile(i: WaterIn) -> @location(0) vec4f {
  let wave = textureSample(noiseTex,softRepeat,i.xy*.5+F.time*vec2f(.038,.099),N_WATER);
  let n = normalize(vec3f((wave.xy-.5)*.02,1));
  let ray = reflect(normalize(i.rel),n);
  let sky = vec3f(.085,.093,.10);
  var reflection = sky;
  if (F.simpleLight < .5 && textureDimensions(aroundCube).x > 1u) {
    reflection = safe_range(textureSampleLevel(aroundCube,linearClamp,ray,1.2).rgb,sky,.65);
  }
  let rim = 1.-sat(dot(-normalize(i.rel),n));
  let bed = mix(vec3f(.016,.013,.008),vec3f(.003,.004,.004),sat(i.k.x*5.));
  return vec4f(min(mix(bed,reflection,.025+.85*rim*rim*rim*rim*rim),vec3f(.22)),1.);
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
