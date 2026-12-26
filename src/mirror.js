// The one real mirror. A second camera stands behind the glass, its picture plane IS the glass: nothing behind the mirror gets into the picture,
// and every texel is spent on the glass. The picture is left and right swapped, as in every mirror.
import * as THREE from 'three'
import { MIRROR } from './data.js'
export const GLASS_Z = MIRROR.z + .045
const SIZE = [[320, 364], [448, 508], [640, 724]]
export function makeMirror(renderer) {
  const W = MIRROR.w, H = MIRROR.h, rt = new THREE.WebGLRenderTarget(...SIZE[2], { type: THREE.HalfFloatType, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.scissorTest = true
  const U = { t: { value: rt.texture }, uOn: { value: 1 }, uShake: { value: 0 }, uLamp: { value: 1 }, uS: { value: 1 } }, px = new THREE.Vector2()
  // age spots at the rim, a wiped smear across the middle, a thin bevel. Painted by the shader, no texture
  const mat = new THREE.ShaderMaterial({ uniforms: U, toneMapped: false, vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU=uv; vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `uniform sampler2D t; uniform float uOn,uShake,uLamp,uS; varying vec2 vU; varying vec3 vP; float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 e=min(vU,1.-vU)*vec2(${W.toFixed(2)},${H.toFixed(2)}); float d=min(e.x,e.y), bev=smoothstep(.034,.030,d); vec2 q=vU*vec2(${(W * 1).toFixed(2)},${(H * 1).toFixed(2)});
        vec2 uv=vec2(1.-vU.x,vU.y)+uShake*vec2(sin(vU.y*21.+uShake*90.),cos(vU.x*17.+uShake*70.))*.012; uv+=bev*(vU-.5)*.10; vec3 c=texture2D(t,clamp(uv,.003,.997)*uS).rgb;
        vec2 w=q+.034*vec2(n(q*17.),n(q*17.+9.)); w=mat2(.8,.6,-.6,.8)*w; float spots=smoothstep(.58,.86,n(w*31.)*.46+n(w*74.+3.)*.32+n(w*167.+5.)*.22-.17+.36*smoothstep(.22,.0,d)); float smear=n(vec2(q.x*3.+q.y*9.,q.y*2.-q.x*1.5)*2.2)*n(q*vec2(40.,5.));
        c*=vec3(.90,.945,.93); c=mix(c,c*.35+vec3(.012,.010,.008),spots*.7); c+=vec3(.020,.019,.016)*smear*(.25+uLamp); c*=1.-.35*smoothstep(.07,.0,d); c+=bev*vec3(.03,.035,.034)*(.2+uLamp); gl_FragColor=vec4(mix(vec3(.02,.028,.032),c,uOn),1.); }` })
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); glass.name = 'mirror_glass'; glass.position.set(0, MIRROR.y, GLASS_Z)
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false
  const box = new THREE.Box3(), fr = new THREE.Frustum(), mx = new THREE.Matrix4(), eye = new THREE.Vector3(); let skip = 0; const seen = new THREE.Vector4(0, 0, 0, 1)
  const M = { glass, U, rt, on: false, last: 0, setQuality(q) { const s = SIZE[Math.max(0, Math.min(2, q))]; if (rt.width !== s[0]) { rt.setSize(...s); rt.samples = q ? 4 : 2 } },
    // hide = what never shows in a mirror (the Count, Nana, my own hands), show = only in the mirror (my own figure)
    render(scene, camera, hide, show) {
      camera.getWorldPosition(eye); const x = glass.position.x, d = eye.z - GLASS_Z, far = Math.hypot(eye.x - x, d); box.min.set(x - W / 2, MIRROR.y - H / 2, GLASS_Z - .01); box.max.set(x + W / 2, MIRROR.y + H / 2, GLASS_Z + .01)
      fr.setFromProjectionMatrix(mx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); M.on = d > .03 && far < 11 && fr.intersectsBox(box); if (!M.on) return false
      // the picture in the glass depends on where the eye is, not on where it looks. Standing still, far away or from the other room it is drawn less often: puppets move 12 times a second
      const still = Math.abs(eye.x - seen.x) + Math.abs(eye.y - seen.y) + Math.abs(eye.z - seen.z) < .003 && x === seen.w, every = eye.x > 5.1 ? 3 : far > 5.5 || still ? 2 : 1; if (++skip < every) return false
      skip = 0; seen.set(eye.x, eye.y, eye.z, x)
      // only as many pixels as the glass covers on the screen, in steps, so nothing shimmers while walking
      const near = Math.hypot(Math.max(0, Math.abs(eye.x - x) - W / 2), d), tall = renderer.getDrawingBufferSize(px).y * camera.projectionMatrix.elements[5] * .5 * H / Math.max(near, .2), sc = Math.min(1, Math.max(.3, Math.ceil(tall / rt.height * 10) / 10)); U.uS.value = sc; rt.viewport.set(0, 0, Math.round(rt.width * sc), Math.round(rt.height * sc)); rt.scissor.copy(rt.viewport); M.share = sc
      cam.matrixWorld.makeRotationY(Math.PI).setPosition(eye.x, eye.y, GLASS_Z - d); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); const n = d + .004, k = n / d, l = (eye.x - x - W / 2) * k, b = (MIRROR.y - H / 2 - eye.y) * k
      cam.near = n; cam.far = n + 16; cam.projectionMatrix.makePerspective(l, l + W * k, b + H * k, b, cam.near, cam.far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.position.setFromMatrixPosition(cam.matrixWorld)
      const was = hide.map(o => o.visible), had = show.map(o => o.visible); hide.forEach(o => o.visible = false); show.forEach(o => o.visible = true); glass.visible = false
      const sh = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = sh; renderer.shadowMap.needsUpdate = need; glass.visible = true; hide.forEach((o, i) => o.visible = was[i]); show.forEach((o, i) => o.visible = had[i]); M.last++; return true
    } }
  return M
}
