import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { sunDirection } from './sky.js'
export function lake() {
  const mirror = new Reflector(new T.PlaneGeometry(3650, 3650), {
    textureWidth: 1024,
    textureHeight: 576,
    multisample: 0,
    shader: {
      uniforms: {
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        color: { value: null },
        time: { value: 0 },
        sun: { value: sunDirection },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 mirrorUV;
        varying vec3 world;
        void main(){
          mirrorUV=textureMatrix*vec4(position,1.);
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float time;
        uniform vec3 sun;
        varying vec4 mirrorUV;
        varying vec3 world;
        float hash(vec2 p){return fract(sin(dot(mod(p,200.),vec2(12.23,72.71)))*12537.27);}
        float ripple(vec2 p){
          vec2 a=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
        }
        void main(){
          vec3 eye=cameraPosition-world;
          float range=length(eye);eye=normalize(eye);
          vec2 p=world.xz;
          float w=ripple(p*vec2(.51,2.9)+vec2(time*.32,time*.7))-.5;
          float w2=ripple(p*vec2(.25,1.1)-vec2(.18*time,.45*time))-.5;
          float s=(w+w2)*.5;
          vec2 uv=mirrorUV.xy/mirrorUV.w+vec2(s*.022,w*.04+w2*.055);
          vec3 reflected=texture2D(tDiffuse,uv).rgb;
          float t=smoothstep(17.,170.,range);
          float glint=pow(max(0.,dot(reflect(-eye,normalize(vec3(w*.22,1.,w2*.29))),sun)),160.);
          vec3 base=mix(vec3(.051,.49,.52),vec3(.048,.285,.44),t);
          vec3 lake=mix(base,min(reflected,vec3(1.6)),.23+.4*t)+vec3(.044,.086,.094)*s;
          lake+=vec3(.73,.88,.89)*(1.-t)*smoothstep(.255,.294,s)*.46;
          lake+=vec3(1.,.92,.66)*(.46*glint+.31*step(.58,glint));
          gl_FragColor=vec4(mix(lake,vec3(.68,.8,.8),smoothstep(235.,870.,range)),1.);
        }`,
    },
  })
  mirror.rotation.x = -Math.PI / 2
  return mirror
}
