// The one real mirror. A second camera stands behind the glass, its picture plane IS the glass: nothing behind the mirror gets into the picture,
// and every texel is spent on the glass. The picture is left and right swapped, as in every mirror.
import * as THREE from 'three'
import { MIRROR } from './data.js'
export const GLASS_Z = MIRROR.z + .045
const SHARP = [.75, 1, 1], STEP = 64     // pixels in the glass for one pixel on the screen, by quality. The target grows in steps, so it is not made new all the time
export function makeMirror(renderer) {
  const W = MIRROR.w, H = MIRROR.h, rt = new THREE.WebGLRenderTarget(640, 704, { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.scissorTest = true
  const U = { t: { value: rt.texture }, uOn: { value: 1 }, uShake: { value: 0 }, uLamp: { value: 1 }, uPart: { value: new THREE.Vector4(0, 0, 1, 1) }, uUse: { value: new THREE.Vector2(1, 1) } }, px = new THREE.Vector2()
  // clean glass: a thin ground edge, a few age spots right at the frame, a touch of silver. Nothing lies over the middle, so the picture stays sharp
  const mat = new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `uniform sampler2D t; uniform float uOn,uShake,uLamp; uniform vec4 uPart; uniform vec2 uUse; varying vec2 vU; varying vec3 vP; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 e=min(vU,1.-vU)*vec2(${W.toFixed(2)},${H.toFixed(2)}); float d=min(e.x,e.y), bev=smoothstep(.034,.030,d); vec2 q=vU*vec2(${(W * 1).toFixed(2)},${(H * 1).toFixed(2)});
        vec2 uv=vec2(1.-vU.x,vU.y)+uShake*vec2(sin(vU.y*9.+uShake*40.),cos(vU.x*7.+uShake*30.))*.006; uv+=bev*(vU-.5)*.05; vec3 c=texture2D(t,clamp((uv-uPart.xy)/uPart.zw,.001,.999)*uUse).rgb;
        float spots=smoothstep(.60,.86,n(q*31.)*.5+n(q*74.+3.)*.32+n(q*150.+5.)*.18-.30+.42*smoothstep(.10,.0,d));
        c*=vec3(.95,.985,.975); c=mix(c,c*.4+vec3(.012,.010,.008),spots*.6); c*=1.-.30*smoothstep(.05,.0,d); c+=bev*vec3(.03,.035,.034)*(.2+uLamp); gl_FragColor=vec4(mix(vec3(.02,.028,.032),c,uOn),1.); }` })
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); glass.name = 'mirror_glass'; glass.position.set(0, MIRROR.y, GLASS_Z)
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false
  const box = new THREE.Box3(), fr = new THREE.Frustum(), mx = new THREE.Matrix4(), back = new THREE.Matrix4(), eye = new THREE.Vector3(), poly = [], CORNER = [[-1, -1], [1, -1], [1, 1], [-1, 1]], SIDES = [['x', 1], ['x', -1], ['y', 1], ['y', -1], ['z', 1]]; let skip = 0
  let sharp = SHARP[2]
  const M = { glass, U, rt, on: false, last: 0, setQuality(q, dense = 1) { q = Math.max(0, Math.min(2, q)); sharp = SHARP[q]; const n = q && dense < 1.2 ? 4 : 2; if (rt.samples !== n) { rt.samples = n; rt.dispose() } },
    // hide = what never shows in a mirror (the Count, Nana, my own hands), show = only in the mirror (my own figure)
    render(scene, camera, hide, show) {
      camera.getWorldPosition(eye); const x = glass.position.x, d = eye.z - GLASS_Z, far = Math.hypot(eye.x - x, d); box.min.set(x - W / 2, MIRROR.y - H / 2, GLASS_Z - .01); box.max.set(x + W / 2, MIRROR.y + H / 2, GLASS_Z + .01)
      fr.setFromProjectionMatrix(mx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); M.on = d > .03 && far < 11 && fr.intersectsBox(box); if (!M.on) return false
      // new in every picture, so whoever moves in the glass moves as smoothly as in the room. Only from the back room, where it is small and far, every second one
      if (eye.x > 5.1 && ++skip % 2) return false
      // which part of the glass is on the screen: only that part is drawn, with as many pixels as it covers there
      let u0 = 1, u1 = 0, v0 = 1, v1 = 0; poly.length = 0; for (const [a, c] of CORNER) poly.push(new THREE.Vector4(x + a * W / 2, MIRROR.y + c * H / 2, GLASS_Z, 1).applyMatrix4(mx))
      let list = poly; for (const [ax, sg] of SIDES) { const out = []; for (let i = 0; i < list.length; i++) { const p = list[i], q = list[(i + 1) % list.length], a = p.w * 1.02 + sg * p[ax] + 1e-4, c = q.w * 1.02 + sg * q[ax] + 1e-4; if (a >= 0) out.push(p); if (a >= 0 !== c >= 0) out.push(p.clone().lerp(q, a / (a - c))) } list = out }
      if (list.length < 3) { M.on = false; return false }
      back.copy(mx).invert(); renderer.getDrawingBufferSize(px); let sx0 = 1, sx1 = -1, sy0 = 1, sy1 = -1; for (const p of list) { sx0 = Math.min(sx0, p.x / p.w); sx1 = Math.max(sx1, p.x / p.w); sy0 = Math.min(sy0, p.y / p.w); sy1 = Math.max(sy1, p.y / p.w); p.applyMatrix4(back); const u = 1 - ((p.x / p.w - x) / W + .5), v = (p.y / p.w - MIRROR.y) / H + .5; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v) }
      u0 = Math.max(0, u0 - .03); u1 = Math.min(1, u1 + .03); v0 = Math.max(0, v0 - .03); v1 = Math.min(1, v1 + .03); const pu = u1 - u0, pv = v1 - v0
      const fit = (n, top) => Math.max(STEP, Math.min(top, n)), w = Math.round(fit((sx1 - sx0) * .5 * px.x * sharp, px.x)), h = Math.round(fit((sy1 - sy0) * .5 * px.y * sharp, px.y))
      const tw = Math.ceil(w / STEP) * STEP, th = Math.ceil(h / STEP) * STEP; if (tw > rt.width || th > rt.height) rt.setSize(Math.max(tw, rt.width), Math.max(th, rt.height))
      U.uPart.value.set(u0, v0, pu, pv); U.uUse.value.set(w / rt.width, h / rt.height); rt.viewport.set(0, 0, w, h); rt.scissor.copy(rt.viewport); M.w = w; M.h = h
      cam.matrixWorld.makeRotationY(Math.PI).setPosition(eye.x, eye.y, GLASS_Z - d); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); const n = d + .004, k = n / d, l = (eye.x - x - W / 2 + u0 * W) * k, b = (MIRROR.y - H / 2 - eye.y + v0 * H) * k
      cam.near = n; cam.far = n + 16; cam.projectionMatrix.makePerspective(l, l + W * pu * k, b + H * pv * k, b, cam.near, cam.far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.position.setFromMatrixPosition(cam.matrixWorld)
      const was = hide.map(o => o.visible), had = show.map(o => o.visible); hide.forEach(o => o.visible = false); show.forEach(o => o.visible = true); glass.visible = false
      const sh = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = sh; renderer.shadowMap.needsUpdate = need; glass.visible = true; hide.forEach((o, i) => o.visible = was[i]); show.forEach((o, i) => o.visible = had[i]); M.last++; return true
    } }
  return M
}
