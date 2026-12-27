// No material images or storage textures. Keep the same mesh and use the
// existing mirror in the main view only. Secondary views see a 1x1 dummy.
fn earth_noise(p: vec2f) -> f32 {
  let cell = bitcast<vec2u>(vec2i(floor(p)));
  let h = cell.x + cell.y * 12109u;
  let a = fract(p); let w = a*a*(3.-2.*a);
  return mix(mix(hash1(h),hash1(h+1u),w.x),mix(hash1(h+12109u),hash1(h+12110u),w.x),w.y);
}
fn bank_light(p: vec2f, n: vec3f) -> vec3f {
  let open = earth_noise(p*.17)*.7 + earth_noise(p*.54)*.3;
  let ambient = vec3f(.123,.129,.126) * (.48+.52*n.z) * (.45+open);
  return F.sky*ambient + F.sunColor * (F.sun * max(dot(n,F.sunDir),0.) *
    (.04+.25*smoothstep(.36,.72,open)));
}
fn standing_light(pix: vec2f, rel: vec3f, bump: vec2f, level: f32) -> vec3f {
  let dir = reflect(normalize(rel),normalize(vec3f(-bump,1)));
  var far = mix(vec3f(.025,.032,.022),vec3f(.40,.43,.46),smoothstep(.12,.74,dir.z));
  if (V.kind != 0.) { return far*.28; }
  if (textureDimensions(aroundCube).x > 1u) {
    far = textureSampleLevel(aroundCube,linearClamp,dir,min(level+1.,5.)).rgb;
  }
  var c = far;
  if (textureDimensions(mirrorTex).x > 1u) {
    let uv = mirror_uv(pix*V.size.zw - V.jitter.xy + bump*vec2f(.46,1.)/max(V.tanY,.2));
    let edge = min(uv,1.-uv);
    c = mix(far,textureSampleLevel(mirrorTex,linearClamp,uv,level).rgb,smoothstep(0.,.018,min(edge.x,edge.y)));
  }
  let invalid = any((bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u));
  return select(clamp(c,vec3f(0),vec3f(3.)),vec3f(.16),invalid);
}
@fragment fn road_basic(i: RoadIn) -> @location(0) vec4f {
  let p = i.p + vec2f(0,i.s0);
  let range = length(i.rel);
  let mottled = earth_noise(p*1.6);
  let coarse = earth_noise(p*5.2);
  let grain = (earth_noise(p*42.)-.5)*(1.-smoothstep(4.,22.,range));
  let line = 1.-smoothstep(.08,.25,abs(abs(p.x-i.a.w)-.78));
  let shoulder = smoothstep(-.08,.12,i.a.y+.18*(coarse-.5));
  let seam = smoothstep(-.024,.024,i.a.z+.03*grain);
  let pigment = mix(vec3f(.054,.052,.049)*(.76+.24*seam),
                    mix(vec3f(.126,.085,.056),vec3f(.066,.076,.026),i.b.w),shoulder);
  let base = pigment*(.43+.61*mottled+.48*coarse+.53*grain);
  let depth = max(i.a.x*1000.,i.a.x*360.) + 1.45*(mottled-.5)+.85*(coarse-.5)+.6*grain-1.45*line;
  let pool = (1.-shoulder)*smoothstep(-.36,.28,depth);
  let damp = (1.-shoulder)*smoothstep(-5.5,-.9,depth);
  let eye = normalize(-i.rel);
  let n = normalize(i.normal);
  let grazing = 1.-sat(dot(eye,normalize(mix(n,vec3f(0,0,1),pool))));
  let fresnel = .021 + .94*grazing*grazing*grazing*grazing*grazing;
  let drops = vec2f(earth_noise(p*9.+F.time*.63),earth_noise(p.yx*11.-F.time*.82))-.5;
  let bump = mix(vec2f(coarse-.5,grain)*.042,drops*(.002+.007*F.rain),pool);
  let reflection = standing_light(i.pix.xy,i.rel,bump,mix(3.5-.72*damp,.2,pool));
  let delta = i.rel + V.cam - F.carPos;
  let car = vec2f(dot(delta,F.carX)/1.12,dot(delta,F.carY)/2.36);
  let shade = .2+.8*smoothstep(.72,1.25,length(car));
  let diffuse = base*bank_light(p,n)*shade*(1.-.46*damp)*(1.-.7*pool);
  let gloss = (1.-shoulder)*(.03+.30*damp+.12*line)*(.04+.48*fresnel);
  var c = mix(diffuse,reflection,mix(gloss,fresnel,pool));
  let beam = smoothstep(1.4,2.5,car.y*2.36)*exp(-abs(car.y)*.36);
  c += vec3f(1.,.87,.66)*F.lamps.x*beam*.09*exp(-car.x*car.x*.39);
  return vec4f(min(c,vec3f(1.6)),1.);
}
@fragment fn land_basic(i: LandIn, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let p = i.xy+i.origin;
  let leaf = earth_noise(p*5.3);
  let grit = earth_noise(p*31.);
  let green = smoothstep(.14,.79,max(i.m.x,i.m.y)+.56*(leaf-.5));
  let bare = smoothstep(.08,.81,max(max(i.m.z,i.m.w),i.k.y)+.32*(grit-.5));
  let base = mix(mix(vec3f(.105,.054,.019),vec3f(.048,.067,.018),green),vec3f(.118,.082,.053),bare);
  let c = base * bank_light(p,normalize(i.normal))*(.26+.86*leaf+.61*grit)*(1.-.4*i.k.x);
  return vec4f(c,select(-1.,1.,front || V.kind != 1.));
}
@fragment fn water_basic(i: WaterIn) -> @location(0) vec4f {
  let bump = (vec2f(earth_noise(i.xy*5.+F.time*.31),earth_noise(i.xy*8.-F.time*.25))-.5)*.012;
  let rim = 1.-sat(-normalize(i.rel).z);
  let reflection = standing_light(i.pix.xy,i.rel,bump,.75);
  return vec4f(mix(vec3f(.008,.007,.004),reflection,.025+.84*rim*rim*rim*rim*rim),1.);
}
