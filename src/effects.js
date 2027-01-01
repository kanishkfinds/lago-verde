import * as T from 'three'
import { sunDirection } from './sky.js'
import { random } from './terrain.js'
import { TOP_SPEED } from './drive.js'

// Amount of the moving image blended into the sharp scenery, independent of FPS.
export function motionBlur(speed) {
  const ratio = T.MathUtils.clamp(Math.abs(speed) / TOP_SPEED, 0, 1)
  return 0.75 * ratio * (0.52 + 0.48 * ratio)
}

// Composite in scene-linear colour with a single output transfer at the end.
const fragmentShader = `
uniform sampler2D imageTex,zTex;
uniform vec2 pixel,lightUV;
uniform float sunlit,shutter,blurMix;
uniform mat4 previousFromClip;
varying vec2 coord;
float depth(vec2 p){return .09/(1.-texture2D(zTex,p).r*(1.-.09/2300.));}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
float carRadius(vec2 uv){return length((uv-vec2(.5,.365))*vec2(pixel.y/pixel.x,1.12));}
void main(){
  vec2 uv=coord;
  vec3 c=texture2D(imageTex,uv).rgb;
  float d=depth(uv);
  float g=grain(gl_FragCoord.xy);
  vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
  float a=depth(uv+dx),b=depth(uv-dx),e=depth(uv+dy),f=depth(uv-dy);
  float edge=max(abs(a+b-2.*d),abs(e+f-2.*d))/d;
  float outline=smoothstep(.012,.08,edge)*(1.-smoothstep(22.,154.,d));
  // Depth differences along a rotated sample ring approximate contact occlusion.
  float occ=0.;
  if(d<65.){
    vec2 dir=vec2(cos(g*6.28),sin(g*6.28));
    for(int i=1;i<=8;i++){
      float delta=d-depth(uv+dir*pixel*(1.+float(i)*clamp(15./d,.42,2.6)));
      occ+=smoothstep(.023,.19,delta)*(1.-smoothstep(.32,1.6,delta));
      dir=mat2(-.737,.676,-.676,-.737)*dir;
    }
  }
  // Keep the car and its contact shadow crisp. The HUD is drawn separately.
  float radius=carRadius(uv);
  float scenery=max(smoothstep(.215,.33,radius),smoothstep(10.8,14.,d));
  float blend=blurMix*scenery;
  if(blend>.002){
    vec4 prev=previousFromClip*vec4(uv*2.-1.,texture2D(zTex,uv).x*2.-1.,1.);
    vec2 v=(prev.xy/max(.001,prev.w)*.5+.5-uv)*shutter;
    // Limit long trails on nearby scenery while retaining the bend's direction.
    float extent=length(v);
    v*=min(1.,.165/max(extent,.00001));
    float motion=smoothstep(.0002,.004,extent);
    if(motion>0.){
      int count=int(clamp(4.+length(v/pixel)*.19,4.,20.));
      vec3 streak=vec3(0.);
      float samples=0.;
      for(int i=0;i<20;i++){
        if(i>=count) break;
        float t=(float(i)+.5+(g-.5)*.73)/float(count);
        vec2 sampleUV=uv+v*t;
        // Do not pull the tail lamps and bumper into the road below them.
        if(carRadius(sampleUV)<.268 && depth(sampleUV)<10.8) break;
        streak+=texture2D(imageTex,sampleUV).rgb;
        samples+=1.;
      }
      if(samples>0.)c=mix(c,streak/samples,blend*motion);
      outline*=1.-blend*motion;
    }
  }
  c*=1.-.043*occ;
  c=mix(c,vec3(.005,.006,.008),outline*(.72+.15*g));
  // Screen-space light scattering integrates sky visibility toward the sun.
  if(sunlit>0.){
    vec2 delta=lightUV-uv;
    float glow=0.;
    for(int i=0;i<16;i++){
      vec2 p=uv+delta*((float(i)+g)*.058);
      glow+=step(1500.,depth(clamp(p,0.,1.)));
    }
    c+=sunlit*vec3(1.,.79,.41)*glow*.007*exp(-length(delta)*3.5);
  }
  // Cool shaded ink and gentle amber in the sunlit half-tones.
  c=max(vec3(0.),(c-.18)*1.064+.176);
  c=c*vec3(1.017,1.009,.978)+vec3(.003,.005,.009);
  c*=1.-.13*dot(uv-.5,uv-.5);
  c+=min(c+.05,vec3(.56))*(g-.5)*.064;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`
export function effects(renderer) {
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
  })
  const screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const uniforms = {
    pixel: { value: new T.Vector2() },
    imageTex: { value: target.texture },
    zTex: { value: target.depthTexture },
    previousFromClip: { value: new T.Matrix4() },
    shutter: { value: 0 },
    blurMix: { value: 0 },
    sunlit: { value: 0 },
    lightUV: { value: new T.Vector2() },
  }
  screen.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader,
      }),
    ),
  )
  const prev = new T.Matrix4()
  return {
    resize(w, h, samples) {
      const supported = Math.min(samples, renderer.capabilities.maxSamples)
      if (target.samples !== supported) {
        target.dispose()
        target.samples = supported
      }
      target.setSize(w, h)
      uniforms.pixel.value.set(1 / w, 1 / h)
    },
    draw(scene, camera, speed, dt, orbit) {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      uniforms.previousFromClip.value
        .copy(prev)
        .multiply(camera.matrixWorld)
        .multiply(camera.projectionMatrixInverse)
      prev.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      const amount = orbit || dt <= 0 ? 0 : motionBlur(speed)
      uniforms.blurMix.value = amount * 0.2
      uniforms.shutter.value = (0.014 + 0.062 * amount) / Math.max(0.004, dt)
      const point = sunDirection.clone().add(camera.position).project(camera)
      uniforms.lightUV.value.set(0.5 + 0.5 * point.x, 0.5 + 0.5 * point.y)
      uniforms.sunlit.value =
        point.z < 1
          ? 1 - T.MathUtils.smoothstep(Math.max(Math.abs(point.x), Math.abs(point.y)), 0.85, 1.26)
          : 0
      renderer.setRenderTarget(null)
      renderer.render(screen, ortho)
    },
  }
}
export function pollen(scene) {
  const rng = random(975),
    v = new Float32Array(3 * 380)
  for (let i = 0; i < v.length; i++) v[i] = rng()
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(v, 3))
  const clock = { value: 0 }
  const sprites = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: clock },
      vertexShader: `
      uniform float time;
      varying float alpha;
      void main(){
        vec3 span=vec3(44.,9.,44.);
        vec3 p=position*span+vec3(.67*time,.32*sin(time+position.x*30.),time*.17);
        p=mod(p-cameraPosition,span)-span*.5;
        alpha=.56*(1.-smoothstep(8.,21.,length(p)));
        vec4 q=viewMatrix*vec4(cameraPosition+p,1.);
        gl_Position=projectionMatrix*q;gl_PointSize=clamp(14./-q.z,1.,3.);
      }`,
      fragmentShader:
        'varying float alpha; void main(){if(length(gl_PointCoord-.5)>.47) discard; gl_FragColor=vec4(1.,.93,.55,alpha);}',
    }),
  )
  sprites.frustumCulled = false
  scene.add(sprites)
  return clock
}
