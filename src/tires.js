import * as T from 'three'
import { random } from './terrain.js'

// World-space trails with fixed GPU buffers. Only newly emitted particles
// need writing. The vertex shader advects older smoke and ballistic grit.
export function tireTrails(scene) {
  const rng = random(2947),
    clock = { value: 0 },
    scale = { value: 720 }
  const capacity = 640,
    strips = 480
  const particles = new T.BufferGeometry(),
    tracks = new T.BufferGeometry()
  function buffer(geo, name, count, width) {
    const attribute = new T.BufferAttribute(new Float32Array(count * width), width)
    attribute.setUsage(T.DynamicDrawUsage)
    geo.setAttribute(name, attribute)
    return attribute
  }
  const origins = buffer(particles, 'position', capacity, 3)
  const speeds = buffer(particles, 'velocity', capacity, 3)
  const life = buffer(particles, 'life', capacity, 4)
  const ribbon = buffer(tracks, 'position', strips * 6, 3)
  const fade = buffer(tracks, 'fade', strips * 6, 2)
  const spray = new T.Points(
    particles,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock, scale },
      vertexShader: `
      uniform float clock,scale;
      attribute vec3 velocity;
      attribute vec4 life;
      varying float opacity,kind,seed;
      void main(){
        float t=max(0.,clock-life.x);
        float age=t/max(.001,life.y);
        kind=life.z;
        seed=life.w;
        bool chip=kind>1.5;
        vec3 p=position+velocity*(chip?t:(1.-exp(-3.1*t))*.32258);
        if(chip) p.y-=4.9*t*t;
        else p.y+=t*(.46+.33*seed);
        vec4 cameraPos=modelViewMatrix*vec4(p,1.);
        float distanceToEye=-cameraPos.z;
        float size=chip?.018+.05*seed:(.24+.45*seed+age*1.49);
        gl_Position=projectionMatrix*cameraPos;
        gl_PointSize=clamp(size*scale*.5*projectionMatrix[1][1]/max(distanceToEye,.1),1.,210.);
        opacity=(1.-smoothstep(.12,1.,age))*smoothstep(.84,2.9,distanceToEye);
        if(age>=1. || life.y<=0. || distanceToEye<.84)gl_Position=vec4(2.,2.,2.,1.);
      }`,
      fragmentShader: `
      varying float opacity,kind,seed;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        if(kind>1.5){
          if(abs(p.x)+abs(p.y+p.x*(seed-.5))>1.)discard;
          gl_FragColor=vec4(mix(vec3(.024,.019,.017),vec3(.34,.23,.11),seed),opacity);
        }else{
          float a=atan(p.y,p.x)+seed*6.28;
          float r=length(p)+.065*sin(a*5.)+.036*sin(a*9.);
          float edge=1.-smoothstep(.39,1.,r);
          vec3 tint=mix(vec3(.83,.86,.87),vec3(.69,.47,.23),kind);
          tint*=.97-.12*p.y-.065*step(.62,r);
          gl_FragColor=vec4(tint,opacity*edge*(.18+.18*seed));
        }
      }`,
    }),
  )
  const rubber = new T.Mesh(
    tracks,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { clock },
      vertexShader: `
      attribute vec2 fade;
      uniform float clock;
      varying float strength;
      void main(){
        strength=fade.y*(1.-smoothstep(1.8,4.,clock-fade.x));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying float strength;
      void main(){gl_FragColor=vec4(.013,.011,.015,strength);}
    `,
    }),
  )
  for (const object of [rubber, spray]) {
    object.layers.set(1)
    object.frustumCulled = false
    object.geometry.setDrawRange(0, 0)
    scene.add(object)
  }
  spray.renderOrder = 2
  rubber.renderOrder = 1
  let emitted = 0,
    drawn = 0,
    remainder = 0,
    wasSkidding = false,
    stillTime = 0
  const current = [new T.Vector3(), new T.Vector3()],
    previous = current.map((v) => v.clone())
  const scratch = new T.Vector3(),
    right = new T.Vector3(),
    back = new T.Vector3()
  const width = new T.Vector3(),
    lastWidth = new T.Vector3()
  return {
    update(dt, car, state, height) {
      if (dt <= 0) return
      clock.value += dt
      scale.value = height
      const force = state.tireLoad
      if (force < 0.045) {
        wasSkidding = false
        remainder = 0
        stillTime += dt
        if (stillTime > 1.4) particles.setDrawRange(0, 0)
        if (stillTime > 4) tracks.setDrawRange(0, 0)
        return
      }
      stillTime = 0
      right.set(1, 0, 0).applyQuaternion(car.quaternion)
      back.set(0, 0, 1).applyQuaternion(car.quaternion)
      width.copy(right).multiplyScalar(0.127)
      // Interpolate across simulation frames, so the trails stay continuous at low FPS.
      remainder += dt * force * (92 + Math.min(140, state.speed * 4))
      const count = Math.floor(remainder)
      remainder -= count
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1
        const point = current[i]
          .copy(car.position)
          .addScaledVector(back, 1.48)
          .addScaledVector(right, side * 0.95)
        point.y += 0.024
        const last = previous[i]
        if (!wasSkidding || last.distanceToSquared(point) > 64) last.copy(point)
        const dusty = Math.abs(state.lateral + side * 0.95) > 12
        for (let j = 0; j < count; j++) {
          const idx = emitted++ % capacity,
            fraction = (j + rng()) / count
          const chip = rng() < 0.43
          scratch.lerpVectors(last, point, fraction).addScaledVector(right, (rng() - 0.5) * 0.25)
          origins.setXYZ(idx, scratch.x, scratch.y + 0.045, scratch.z)
          const spread = side * (0.35 + rng() * 3.6) - state.slip * 6
          scratch
            .copy(right)
            .multiplyScalar(spread)
            .addScaledVector(back, (chip ? 2 : 0) + rng() * 3 - state.speed * 0.23)
          speeds.setXYZ(idx, scratch.x, chip ? 1.3 + 3.6 * rng() : 0.42 + rng() * 2.35, scratch.z)
          life.setXYZW(
            idx,
            clock.value - (1 - fraction) * dt,
            chip ? 0.36 + rng() * 0.37 : 0.73 + rng() * 0.63,
            chip ? 2 : dusty ? 1 : 0,
            rng(),
          )
        }
        if (wasSkidding) {
          const start = (drawn++ % strips) * 6
          for (let j = 0; j < 6; j++) {
            const atEnd = j === 2 || j === 4 || j === 5
            scratch
              .copy(atEnd ? point : last)
              .addScaledVector(atEnd ? width : lastWidth, j === 1 || j === 2 || j === 4 ? 1 : -1)
            ribbon.setXYZ(start + j, scratch.x, scratch.y, scratch.z)
            fade.setXY(start + j, clock.value, 0.57 * force)
          }
        }
        last.copy(point)
      }
      wasSkidding = true
      lastWidth.copy(width)
      particles.setDrawRange(0, Math.min(capacity, emitted))
      tracks.setDrawRange(0, Math.min(strips, drawn) * 6)
      for (const a of [origins, speeds, life, ribbon, fade]) a.needsUpdate = true
    },
  }
}
