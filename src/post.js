// Picture pipeline: scene into a float target, soft bloom from a mip chain, neutral tone curve, vignette, grain, and the stone look.
import * as THREE from 'three'
const V = 'varying vec2 vU; void main(){vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}'
export function makePost(r) {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; const sc = new THREE.Scene(); sc.add(mesh); const cam = new THREE.Camera()
  const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 vU;' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false })
  // one broken pixel (NaN) would spread through the bloom and turn the whole picture black, so the first step drops it
  const down = M(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o){vec3 c=min(texture2D(t,vU+o*px).rgb,vec3(30.)); if(first>.5){ if(!(c.r+c.g+c.b>=0.))c=vec3(0.); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,2.4,l);} return c;}
    void main(){ vec3 c=s(vec2(0))*.25+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625; gl_FragColor=vec4(max(c,vec3(0.)),1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } })
  const upm = M(`uniform sampler2D t,b; uniform vec2 px; void main(){ vec3 c=texture2D(t,vU).rgb*.25; for(int i=0;i<4;i++){float a=float(i)*1.5708; vec2 d=vec2(cos(a),sin(a)); c+=texture2D(t,vU+d*px).rgb*.125+texture2D(t,vU+vec2(d.x-d.y,d.x+d.y)*px).rgb*.0625;} gl_FragColor=vec4(texture2D(b,vU).rgb+c*.92,1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } })
  const U = { t: { value: null }, b: { value: null }, uBloom: { value: .085 }, uToe: { value: .35 }, uCool: { value: .8 }, uSplit: { value: 1 }, uExp: { value: 1 }, uTime: { value: 0 }, uFade: { value: 0 }, uFlash: { value: 0 }, uAsp: { value: 1.78 }, uRes: { value: new THREE.Vector2() }, uAb: { value: 0 },
    uStone: { value: 0 }, uGrey: { value: 0 }, uNight: { value: 0 }, uWarp: { value: 0 }, uLid: { value: 0 }, uStep: { value: 0 } }
  const comp = M(`uniform sampler2D t,b; uniform float uBloom,uToe,uCool,uSplit,uExp,uTime,uFade,uFlash,uAsp,uAb,uStone,uGrey,uNight,uWarp,uLid,uStep; uniform vec2 uRes; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    // distance to the border between two cells, gives the cracks in the stone
    float crack(vec2 p){ vec2 i=floor(p); float a=9.,c=9.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 g=i+vec2(x,y); vec2 q=g+vec2(h(g),h(g+7.3)); float d=length(q-p); if(d<a){c=a;a=d;}else c=min(c,d);} return c-a; }
    // neutral tone curve: painted colours stay as painted, only the brightest values roll off and lose colour slowly
    vec3 tone(vec3 c){ float x=min(c.r,min(c.g,c.b)); float off=(x<.08?x-6.25*x*x:.04)*uToe; c-=off; float pk=max(c.r,max(c.g,c.b)); if(pk<.76) return c; float d=.24; float np=1.-d*d/(pk+d-.76); c*=np/pk; float g=1.-1./(.10*(pk-np)+1.); return mix(c,vec3(np),g); } vec3 tosrgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
    void main(){ vec2 q=(vU-.5)*vec2(uAsp/1.78,1.); float len=length(q); vec2 uv=vU; if(uWarp>.001) uv+=normalize(q+1e-4)*sin(len*34.-uTime*46.)*.011*uWarp;
      vec2 o=q*uAb*.012; vec3 c=vec3(texture2D(t,uv+o).r,texture2D(t,uv).g,texture2D(t,uv-o).b); if(!(c.r+c.g+c.b>=0.))c=vec3(0.); c+=texture2D(b,uv).rgb*uBloom; c=max(c,vec3(0.))*uExp;
      c*=1.-.44*smoothstep(.32,1.0,len); c+=uFlash*vec3(1.,.9,.75);
      float l0=dot(c,vec3(.25,.6,.15)); c=mix(c,mix(c,l0*vec3(.80,.94,1.22),.30)+vec3(.0016,.0024,.0046)*(1.-smoothstep(0.,.1,l0)),uNight);
      { float s=1.-smoothstep(0.,.22,dot(c,vec3(.25,.6,.15))); c+=uCool*s*vec3(.0010,.0030,.0095); }     // dark corners lean to the blue of the night
      c*=mix(vec3(1.),mix(vec3(.72,.93,1.36),vec3(1.09,1.0,.87),smoothstep(.018,.34,dot(c,vec3(.25,.6,.15)))),uSplit*(1.-uNight));     // cold shadows, warm lamp light
      c=tone(c); float l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,1.06); float k=mix(.52,.35,uNight); c=c*c*(3.-2.*c)*k+c*(1.-k);
      // turning to stone: it creeps in from the edge, in puppet steps
      if(uStone>.003||uGrey>.003){ vec2 p=q*7.; p+=.35*vec2(n2(p*1.7),n2(p*1.7+9.)); float cr=crack(p), grain=n2(q*42.)*.5+n2(q*95.)*.5, edge=max(uGrey,smoothstep(-.12,.10,len-mix(.92,.12,uStone)+.10*(grain-.5)));
        vec3 st=vec3(l*.80+.035)*vec3(1.,.985,.95)*(.80+.34*grain); float line=smoothstep(.055,.0,cr)*smoothstep(.30,.75,len+uStone*.12); st*=1.-.72*line; c=mix(c,st,edge); c*=1.-.35*edge*smoothstep(.2,1.,len); }
      c*=mix(1.,smoothstep(0.,.10,1.02-uLid-abs(vU.y-.5)*2.*(1.+.25*q.x*q.x)),smoothstep(0.,.05,uLid));
      c=tosrgb(clamp(c,0.,1.)); c+=(h(vU*uRes+fract(uStep*.6180)*61.)-.5)*.018; c*=1.-uFade; gl_FragColor=vec4(c,1.); }`, U)
  let rt = null, ch = [], up = []; const size = new THREE.Vector2()
  const mk = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o })
  function resize(samples = 4) { r.getDrawingBufferSize(size); rt?.dispose(); ch.forEach(x => x.dispose()); up.forEach(x => x.dispose()); rt = mk(size.x, size.y, { depthBuffer: true, samples }); ch = []; up = []; let w = size.x, h = size.y; for (let i = 0; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); ch.push(mk(w, h)); if (i < 5) up.push(mk(w, h)) } U.uRes.value.copy(size); U.uAsp.value = size.x / size.y }
  const pass = (m, to) => { mesh.material = m; r.setRenderTarget(to); r.render(sc, cam) }
  function render(scene, camera) {
    r.setRenderTarget(rt); r.clear(); r.render(scene, camera); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
    let src = rt; ch.forEach((c, i) => { down.uniforms.t.value = src.texture; down.uniforms.px.value.set(1 / src.width, 1 / src.height); down.uniforms.first.value = i ? 0 : 1; pass(down, c); src = c })
    for (let i = 4; i >= 0; i--) { upm.uniforms.t.value = src.texture; upm.uniforms.b.value = ch[i].texture; upm.uniforms.px.value.set(1 / src.width, 1 / src.height); pass(upm, up[i]); src = up[i] }
    U.t.value = rt.texture; U.b.value = src.texture; pass(comp, null); r.shadowMap.autoUpdate = sh
  }
  return { U, resize, render, get target() { return rt } }
}
