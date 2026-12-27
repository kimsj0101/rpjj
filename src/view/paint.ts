// 손으로 칠한 듯한 재질. 빛은 세 덩어리로 나뉘고, 그늘은 파랗고, 가장자리에 하늘빛이 든다.
import * as T from 'three';
export const U = { uTime: { value: 0 }, uSun: { value: new T.Vector3(-0.45, 0.62, -0.5).normalize() }, uSunCol: { value: new T.Color('#ffe2ad') }, uRim: { value: new T.Color('#cfe6ff') }, uSkyUp: { value: new T.Color('#7db4ea') }, uSkyLow: { value: new T.Color('#e9dcb4') }, uWind: { value: new T.Vector2(0.82, 0.57) }, uNight: { value: 0 }, uFocus: { value: new T.Vector3(0, -999, 0) } };
export const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;
const ramp = (() => { const n = 64, d = new Uint8Array(n * 4), st = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, v = 0.02 + 0.5 * st(-0.08, 0.1, x) + 0.48 * st(0.38, 0.62, x); d.set([v * 255, v * 255, v * 255, 255], i * 4); }
  const t = new T.DataTexture(d, n, 1); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; })();
export interface PaintOpt { brush?: number; rim?: number; two?: boolean; vertex?: string; pars?: string; frag?: string; discard?: string; color?: string; silhouette?: { value: number }; alphaMap?: T.Texture; map?: T.Texture; alphaTest?: number; vertexColors?: boolean; key?: string; uniforms?: Record<string, { value: unknown }>; hasMat?: boolean; /** 풀잎처럼 얇은 것: 뒷면도 앞면과 같은 밝기 */ leafy?: boolean; /** 카메라와 나 사이를 가리면 비쳐 보인다 */ see?: boolean | number; fade?: { value: number } }
export function paintMat(o: PaintOpt = {}): T.MeshToonMaterial {
  const m = new T.MeshToonMaterial({ gradientMap: ramp, vertexColors: o.vertexColors ?? true, side: o.two ? T.DoubleSide : T.FrontSide, color: o.color ?? '#ffffff', map: o.map ?? null, alphaTest: o.alphaTest ?? 0 }); if (o.see) m.alphaToCoverage = true;
  m.customProgramCacheKey = () => 'paint' + (o.key ?? '') + JSON.stringify([o.brush, o.rim, o.hasMat, !!o.silhouette, !!o.fade, o.see, !!o.leafy, o.vertex, o.frag, o.discard, o.pars]);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms, o.silhouette ? { uSil: o.silhouette } : {}, o.fade ? { uFade: o.fade } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj; varying vec3 vWp; ${o.hasMat ? 'attribute vec2 aMat; varying vec2 vMat;' : ''}\nuniform float uTime; uniform vec2 uWind; uniform vec3 uFocus; ${NOISE}\n${o.pars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vObj = position; ${o.hasMat ? 'vMat = aMat;' : ''}\n${o.vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n { vec4 w_ = vec4(transformed,1.);\n#ifdef USE_INSTANCING\n w_ = instanceMatrix * w_;\n#endif\n vWp = (modelMatrix * w_).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj; varying vec3 vWp; ${o.hasMat ? 'varying vec2 vMat;' : ''}\nuniform float uTime,uNight; uniform vec3 uSun,uSunCol,uRim,uSkyUp,uSkyLow; uniform vec2 uWind; uniform vec3 uFocus; ${o.silhouette ? 'uniform float uSil;' : ''} ${o.fade ? 'uniform float uFade;' : ''}\n${NOISE}\n${o.pars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n ${o.discard ?? ''} ${o.see ? `float veil_=1.; { vec3 a_=uFocus-cameraPosition, b_=vWp-cameraPosition; float l_=length(a_), t_=dot(a_,b_)/l_; float r_=length(b_-a_/l_*t_); float k_=smoothstep(2.9,1.5,r_)*smoothstep(.2,1.2,l_-t_); veil_=1.-k_*${(typeof o.see === 'number' ? o.see : 0.84).toFixed(2)}; veil_=clamp(veil_+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.22*step(veil_,.99),0.,1.); if (veil_<.02) discard; }` : ''} ${o.fade ? 'if (uFade < .99) { vec2 q_=mod(gl_FragCoord.xy,4.); float d_=mod(q_.x*5.+q_.y*7.,16.)/16.; if (d_ > uFade) discard; }' : ''}
        { float b_ = fbm(vObj.xy*vec2(9.,23.)*${(o.brush ?? 1).toFixed(2)}+vObj.z*17.) ; float c_ = fbm(vObj.zy*vec2(5.,8.)*${(o.brush ?? 1).toFixed(2)}+vObj.x*3.); diffuseColor.rgb *= 1. + (b_-.47)*.34 + (c_-.47)*.26; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.08,.98,.88), smoothstep(.5,.7,c_)); }
        ${o.frag ?? ''}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${o.leafy ? 'normal = normalize(vNormal);' : ''}`)
      .replace('#include <opaque_fragment>', `
        { vec3 V_ = normalize(vViewPosition), N_ = normalize(normal), S_ = normalize((viewMatrix*vec4(uSun,0.)).xyz);
          float f_ = 1.-saturate(dot(N_,V_));
          ${o.hasMat ? `vec3 R_ = inverseTransformDirection(reflect(-V_,N_),viewMatrix);
          float e_ = smoothstep(-.12,.02,R_.y); vec3 env_ = mix(uSkyLow*.36, mix(uSkyLow,mix(uSkyUp,vec3(dot(uSkyUp,vec3(.34))+.12),.62),smoothstep(0.,.65,R_.y))*1.05, e_);
          float sp_ = smoothstep(.86,.985,dot(reflect(-V_,N_),S_)*.5+.5) ;
          outgoingLight = mix(outgoingLight, outgoingLight*.5 + diffuseColor.rgb*env_*(.8-.4*uNight) , vMat.x*.8);
          outgoingLight += uSunCol*sp_*sp_*vMat.x*.13*(.6+.8*fbm(vObj.xy*vec2(30.,8.)));
          outgoingLight = mix(outgoingLight, diffuseColor.rgb*1.6, vMat.y);` : ''}
          outgoingLight += uRim * pow(f_,2.6) * (.35+.65*smoothstep(-.3,.6,dot(N_,S_))) * ${(o.rim ?? 0.42).toFixed(2)};
          ${o.silhouette ? 'outgoingLight = mix(outgoingLight, vec3(.045,.05,.075), uSil);' : ''} }
        #include <opaque_fragment>
 ${o.see ? 'gl_FragColor.a *= veil_;' : ''}`);
  };
  return m;
}
