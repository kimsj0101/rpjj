// 하늘, 뭉게구름, 먼 산, 해와 달. 시간에 따라 색이 흐른다.
import * as T from 'three';
import { NOISE, U } from './paint';
type Key = { t: number; up: string; mid: string; low: string; sun: string; sunI: number; amb: string; gnd: string; ambI: number; fog: string; night: number };
// 0 = 자정, 0.25 = 해 뜰 때, 0.5 = 한낮
const KEYS: Key[] = [
  { t: 0.0, up: '#16285c', mid: '#2c4a8a', low: '#5b7fb5', sun: '#a9c6ff', sunI: 1.25, amb: '#7f9fe0', gnd: '#4a5270', ambI: 1.35, fog: '#4a69a0', night: 1 },
  { t: 0.2, up: '#22386f', mid: '#4c67a4', low: '#a08fae', sun: '#b9c8ff', sunI: 1.1, amb: '#8fa6df', gnd: '#5d5a70', ambI: 1.3, fog: '#7f86ad', night: 0.8 },
  { t: 0.27, up: '#4d83c9', mid: '#a9c3dc', low: '#ffd9a8', sun: '#ffd1a0', sunI: 2.3, amb: '#b4c8f0', gnd: '#a88a66', ambI: 1.3, fog: '#ecd2b2', night: 0.1 },
  { t: 0.36, up: '#3f8fe0', mid: '#8cc4ee', low: '#e4f0ee', sun: '#ffe9c0', sunI: 2.95, amb: '#b5d3ff', gnd: '#b0935c', ambI: 1.35, fog: '#cfe2e6', night: 0 },
  { t: 0.62, up: '#3f8fe0', mid: '#8cc4ee', low: '#e9f0e6', sun: '#ffe7ba', sunI: 2.95, amb: '#b5d3ff', gnd: '#b0935c', ambI: 1.35, fog: '#d3e2e0', night: 0 },
  { t: 0.73, up: '#4a72b8', mid: '#e0a98a', low: '#ffc777', sun: '#ffb56b', sunI: 2.8, amb: '#b7b4e6', gnd: '#a8764a', ambI: 1.2, fog: '#f2bd8c', night: 0.05 },
  { t: 0.79, up: '#33488c', mid: '#8a6ea6', low: '#f09a78', sun: '#d9b8e0', sunI: 1.2, amb: '#9c9fdc', gnd: '#6c5a70', ambI: 1.3, fog: '#b98c9e', night: 0.55 },
  { t: 0.87, up: '#16285c', mid: '#2c4a8a', low: '#5b7fb5', sun: '#a9c6ff', sunI: 1.25, amb: '#7f9fe0', gnd: '#4a5270', ambI: 1.35, fog: '#4a69a0', night: 1 },
];
const mixK = (t: number) => { const i = KEYS.findIndex(k => k.t > t), b = KEYS[i < 0 ? 0 : i], a = KEYS[i < 0 ? KEYS.length - 1 : Math.max(0, i - 1)], span = i < 0 ? 1 - a.t : b.t - a.t; return { a, b, k: (t - a.t) / (span || 1) }; };
export class Sky {
  sun: T.DirectionalLight; hemi: T.HemisphereLight; fog: T.Fog; private dome: T.Mesh; private hills: T.Mesh; private clouds = new T.Group(); private u: Record<string, { value: unknown }>; private c1 = new T.Color(); private c2 = new T.Color();
  constructor(scene: T.Scene, r: T.WebGLRenderer, shadow: number) {
    const C = () => ({ value: new T.Color() }); this.u = { uUp: C(), uMid: C(), uLow: C(), uFog: C(), uCl: C(), uSh: C(), uSun: U.uSun, uSunCol: U.uSunCol, uTime: U.uTime, uNight: U.uNight };
    this.sun = new T.DirectionalLight('#fff', 3); this.sun.castShadow = shadow > 0; this.sun.shadow.mapSize.set(shadow || 512, shadow || 512); Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0004; this.hemi = new T.HemisphereLight(); this.fog = new T.Fog('#fff', 70, 620); scene.fog = this.fog; scene.add(this.sun, this.sun.target, this.hemi);
    const base = { uniforms: this.u, depthWrite: false, fog: false, side: T.BackSide };
    this.dome = new T.Mesh(new T.SphereGeometry(1500, 48, 32), new T.ShaderMaterial({ ...base, vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vD; uniform vec3 uUp,uMid,uLow,uSun,uSunCol; uniform float uNight,uTime; ${NOISE}
      void main(){ vec3 d=normalize(vD); float h=d.y; vec3 c=mix(uLow,uMid,smoothstep(-.02,.2,h)); c=mix(c,uUp,smoothstep(.14,.75,h));
      float br=fbm(vec2(atan(-d.x,-d.z)*7.,h*22.)); c*=1.+(br-.47)*.07; float s=max(0.,dot(d,normalize(uSun))); c+=uSunCol*(pow(s,6.)*.13+pow(s,60.)*.22)*(1.-uNight*.6); c=mix(c,uSunCol*1.15,smoothstep(.9988,.9992,s)*(1.-uNight)); 
      if(uNight>.05){ c=mix(c,vec3(.95,.97,1.),smoothstep(.99925,.9994,s)*uNight*(.8+.2*vn(d.xy*80.))); vec2 g=vec2(atan(d.x,d.z)*70.,asin(h)*70.); vec2 id=floor(g); float q=h21(id); vec2 f=fract(g)-.5-(vec2(h21(id+3.),h21(id+7.))-.5)*.6; float st=smoothstep(.09,.0,length(f))*step(.93,q)*(.6+.4*sin(uTime*2.+q*90.)); c+=vec3(.9,.95,1.)*st*uNight*smoothstep(.03,.25,h); }
      gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>

      }` })); this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    // 먼 산: 세 겹. 멀수록 하늘색에 묻힌다
    this.hills = new T.Mesh(new T.CylinderGeometry(1250, 1250, 420, 128, 1, true).translate(0, 180, 0), new T.ShaderMaterial({ ...base, transparent: true, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vP; uniform vec3 uFog,uMid,uUp,uSunCol,uSun; uniform float uNight; ${NOISE}
      float rid(float f,float s){ vec2 x=normalize(vP.xz)*12.5*f+s*7.3; float r=0.,a=.5; for(int i=0;i<5;i++){ r+=a*(1.-abs(vn(x)*2.-1.)); x=mat2(1.65,1.25,-1.25,1.65)*x+3.1; a*=.5; } return r; }
      void main(){ float a=atan(-vP.x,-vP.z)*1250./100.; vec2 pz=vec2(a,vP.y/100.); vec4 o=vec4(0.);
       float L=smoothstep(-.2,.9,cos(a*.08-.35))*.5+.5; // 북쪽 산이 가장 높다
       float h1=(.36+rid(.32,1.)*1.25*L-.35); if(pz.y<h1){ float dep=h1-pz.y; vec2 q=vec2(a*2.2+(dep*1.4+vn(vec2(a*3.,dep*4.))*.35),dep*1.6); float f=fbm(q*1.5); float snow=smoothstep(.62,.5,dep+ (f-.5)*.9)*smoothstep(.55,.95,h1); vec3 rock=mix(uUp,uFog,.62)*.92; vec3 sn=mix(vec3(1.),uFog,.35); float face=step(.5,fract(f*2.4+.2)); o=vec4(mix(rock*(.94+.09*face),sn*(.9+.13*face),snow),1.); o.rgb=mix(o.rgb,uFog,smoothstep(.55,1.5,dep)*.8+.12); }
       float h2=.26+rid(.55,5.)*.6-.22; if(pz.y<h2){ float dep=h2-pz.y, f=fbm(vec2(a*4.+dep*3.,dep*5.)); o=vec4(mix(mix(uUp,vec3(.42,.6,.52),.5),uFog,.55+dep*.6)*(.95+.12*f),1.); }
       float h3=.12+rid(.9,9.)*.26-.08+vn(vec2(a*42.,1.))*.02; if(pz.y<h3){ float dep=h3-pz.y, f=fbm(vec2(a*14.,dep*30.)); o=vec4(mix(vec3(.33,.52,.36)*(1.-uNight*.6),uFog,.5+dep*.9)*(.9+.2*f),1.); }
       if(o.a<.5) discard; gl_FragColor=o;
#include <colorspace_fragment>

      }` })); this.hills.renderOrder = -7; this.hills.frustumCulled = false; scene.add(this.dome, this.hills, this.clouds); this.makeClouds(r);
  }
  /** 뭉게구름 여섯 모양을 시작할 때 한 번 그려 둔다 */
  private makeClouds(r: T.WebGLRenderer) {
    const N = 6, rt = new T.WebGLRenderTarget(1024, 512 * 1, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), texs: T.Texture[] = []; void rt; const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new T.Scene(); let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < N; n++) { const t = new T.WebGLRenderTarget(1024, 512, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), puffs: T.Vector3[] = [], tall = 0.55 + rnd() * 0.45; for (let i = 0; i < 60; i++) { const x = (rnd() + rnd() + rnd()) / 1.5 - 1, env = Math.max(0.05, 1 - (Math.abs(x) / 0.88) ** 1.8), y = rnd() ** 1.25 * env * tall, rr = (0.045 + rnd() ** 2 * 0.17) * (0.55 + env * 0.7) * (1 - y * 0.3); puffs.push(new T.Vector3(x * 1.55, 0.14 + y * 0.72, rr * 1.35)); }
      const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { P: { value: puffs }, S: { value: n * 7.3 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 u; uniform vec3 P[60]; uniform float S; ${NOISE}
        void main(){ vec2 p=vec2((u.x*2.-1.)*2.,u.y*1.12); vec2 w=vec2(fbm(p*5.+S)-.47,fbm(p*5.+S+31.)-.47); vec2 w2=vec2(fbm(p*17.+S)-.47,fbm(p*17.-S)-.47); p+=w*.11+w2*.035; vec3 nn=vec3(0,0,.0001); float cover=0.;
         for(int i=0;i<60;i++){ vec2 d=p-P[i].xy; d.y*= d.y<0. ? 1.9:1.; float r=P[i].z, q=r*r-dot(d,d); if(q>0.){ float zz=sqrt(q)+r*.35; nn+=normalize(vec3(d*1.15,sqrt(q)))*exp(zz*26.)*smoothstep(0.,r*r*.35,q); cover=max(cover,smoothstep(0.,r*r*.16,q)); } }
         nn=normalize(nn); float l=dot(nn,normalize(vec3(-.42,.78,.45))); float lit=smoothstep(-.1,.18,l)*.5+smoothstep(.32,.6,l)*.5; lit=mix(lit,smoothstep(-.35,.95,l),.45); lit*=.55+.45*smoothstep(.04,.6,p.y); lit+= (fbm(p*9.+S)-.47)*.22; float base=smoothstep(.02,.16,u.y); gl_FragColor=vec4(clamp(lit,0.,1.),0.,0.,cover*base); }` })); sc.add(m); r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); r.render(sc, cam); r.setRenderTarget(null); sc.remove(m); texs.push(t.texture); }
    for (let i = 0; i < 26; i++) { const far = i < 15, a = (i / (far ? 15 : 11)) * Math.PI * 2 + rnd() * 0.3, d = 1180 - (i % 5) * 12, sz = far ? 190 + rnd() * 300 : 190 + rnd() * 220, y = far ? 70 + rnd() * 90 : 330 + rnd() * 330;
      const m = new T.Mesh(new T.PlaneGeometry(1, 0.5).translate(0, 0.2, 0), new T.ShaderMaterial({ uniforms: { ...this.u, M: { value: texs[i % N] }, F: { value: far ? 0.42 : 0.08 } }, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; uniform sampler2D M; uniform vec3 uCl,uSh,uFog; uniform float F; void main(){ vec4 t=texture2D(M,u); vec3 c=mix(uSh,uCl,t.r); c=mix(c,uFog,F*(1.-smoothstep(.05,.7,u.y))); gl_FragColor=vec4(c,t.a*.97);
#include <colorspace_fragment>

        }` })); m.position.set(Math.sin(a) * d, y, Math.cos(a) * d); m.scale.set((i % 2 ? 1 : -1) * sz * 1.25, sz * 1.1, 1); m.userData = { a, d, v: 0.0009 + rnd() * 0.0007 }; m.renderOrder = far ? -9 : -8; m.frustumCulled = false; this.clouds.add(m); }
  }
  update(time: number, dt: number, eye: T.Vector3, focus: T.Vector3) {
    const { a, b, k } = mixK(time), mix = (o: T.Color, x: string, y: string) => o.copy(this.c1.set(x)).lerp(this.c2.set(y), k), n = a.night + (b.night - a.night) * k; U.uNight.value = n;
    // 해는 동쪽에서 떠서 북쪽 하늘 옆을 지난다. 밤에는 같은 길을 달이 지난다
    const day = time > 0.235 && time < 0.8, p = day ? (time - 0.235) / 0.565 : (((time - 0.8 + 1) % 1) / 0.435), az = Math.PI * (0.12 + p * 0.62) + Math.PI * 0.35, el = Math.max(0.16, Math.sin(p * Math.PI) * 0.98); U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    mix(this.u.uUp.value as T.Color, a.up, b.up); mix(this.u.uMid.value as T.Color, a.mid, b.mid); mix(this.u.uLow.value as T.Color, a.low, b.low); mix(this.u.uFog.value as T.Color, a.fog, b.fog); this.fog.color.copy(this.u.uFog.value as T.Color); mix(U.uSunCol.value, a.sun, b.sun); this.sun.color.copy(U.uSunCol.value); this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k; mix(this.hemi.color, a.amb, b.amb); mix(this.hemi.groundColor, a.gnd, b.gnd); this.hemi.intensity = a.ambI + (b.ambI - a.ambI) * k;
    (this.u.uCl.value as T.Color).copy(U.uSunCol.value).lerp(this.c1.set('#ffffff'), 0.62 * (1 - n)).multiplyScalar(1 - n * 0.38); (this.u.uSh.value as T.Color).copy(this.u.uMid.value as T.Color).lerp(this.c1.set('#c9d3e8'), 0.5 * (1 - n)); U.uSkyUp.value.copy(this.u.uUp.value as T.Color); U.uSkyLow.value.copy(this.u.uLow.value as T.Color); U.uRim.value.copy(this.u.uMid.value as T.Color).lerp(this.c1.set('#ffffff'), 0.4);
    for (const o of [this.dome, this.hills]) o.position.set(eye.x, 0, eye.z); this.clouds.position.set(eye.x, 0, eye.z); for (const c of this.clouds.children) { const u = c.userData; u.a += u.v * dt; c.position.set(Math.sin(u.a) * u.d, c.position.y, Math.cos(u.a) * u.d); c.rotation.y = u.a + Math.PI; }
    // 그림자 칸은 조금씩 끊어 움직여 떨리지 않게 한다
    const s = 68 / this.sun.shadow.mapSize.x * 8, fx = Math.round(focus.x / s) * s, fz = Math.round(focus.z / s) * s; this.sun.target.position.set(fx, focus.y, fz); this.sun.position.copy(U.uSun.value).multiplyScalar(80).add(this.sun.target.position);
  }
}
