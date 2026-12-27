// Always draw the same stage mesh. This path needs no images, light probes,
// surface derivatives or mirror pass. It also supplies the small reflected views.
fn basic_light(normal: vec3f) -> vec3f {
  return vec3f(.25,.25,.25) * (.57+.43*normal.z)
    + vec3f(.21,.13,.065) * (F.sun * max(dot(normal,F.sunDir),0.));
}
fn gravel_noise(p: vec2f) -> f32 {
  let grid = bitcast<vec2u>(vec2i(floor(p*28.)));
  return hash1(grid.x + grid.y * 12109u);
}
@fragment fn road_basic(i: RoadIn) -> @location(0) vec4f {
  let p = i.p + vec2f(0,i.s0);
  let shoulder = smoothstep(-.08,.08,i.a.y);
  let line = 1.-smoothstep(.09,.24,abs(abs(p.x-i.a.w)-.78));
  let wet = smoothstep(-.003,.003,i.a.x);
  let grit = (gravel_noise(p)-.5) * (1.-smoothstep(5.,23.,length(i.rel)));
  let asphalt = vec3f(.082,.075,.068) * (.77+.23*smoothstep(-.02,.02,i.a.z)+.43*grit);
  let bank = mix(vec3f(.155,.088,.042),vec3f(.063,.102,.026),i.b.w);
  let pigment = mix(asphalt,bank,shoulder);
  let sheen = (.16+.49*wet+.24*line) * (1.-shoulder) * (1.-sat(dot(normalize(-i.rel),i.normal)));
  let delta = i.rel + V.cam - F.carPos;
  let car = vec2f(dot(delta,F.carX)/1.12,dot(delta,F.carY)/2.36);
  let shade = smoothstep(.72,1.25,length(car));
  let pool = (1.-shoulder) * smoothstep(-.0004,.0004,i.a.x-.001*line+.0006*grit);
  let stone = pigment * basic_light(i.normal) * (1.-.36*wet);
  let c = mix(stone,vec3f(.004),pool) + vec3f(.017,.018,.019)*sheen*sheen;
  return vec4f(c * (.24+.76*shade),1.);
}
@fragment fn land_basic(i: LandIn) -> @location(0) vec4f {
  let green = max(i.m.x,i.m.y) * (1.-max(i.m.z,i.k.y));
  let c = mix(vec3f(.13,.073,.027),vec3f(.063,.135,.03),green);
  return vec4f(c * basic_light(i.normal) * (.85+.30*gravel_noise(i.xy+i.origin)),1.);
}
@fragment fn water_basic(i: WaterIn) -> @location(0) vec4f {
  return vec4f(mix(vec3f(.034,.051,.063),vec3f(.011,.017,.018),sat(i.k.x*4.)),1.);
}
