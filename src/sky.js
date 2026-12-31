import * as T from 'three'
import { random } from './terrain.js'
import { noise } from './materials.js'
export const sunDirection = new T.Vector3(-Math.sin(1.284), 0.144, -Math.cos(1.284)).normalize()
// Procedural high dynamic range equirectangular sky, also sampled by
// the environment prefilter for the bodywork and glazed surfaces.
export function sky(scene) {
  const w = 2048,
    h = 1024,
    n = w * h,
    data = new Uint16Array(n * 4),
    rng = random(721),
    cloud = new Float32Array(n),
    grain = noise(256, 991)
  const tau = Math.PI * 2,
    half = T.DataUtils.toHalfFloat
  function puff(cx, cy, r) {
    const size = Math.ceil(r * 1.29)
    for (let j = -size; j <= size; j++)
      for (let i = -size; i <= size; i++) {
        const x = (cx + i + w) % w,
          y = cy + j
        const k = y * w + x
        const p = i / r,
          q = j / r
        const l = 1 - p * p - q * q + 0.17 * (grain(x / 8, y / 8) - 0.5) + 0.076 * (grain(x / 3, y / 3) - 0.5)
        if (l <= 0 || y < cy - r * 0.83) continue
        const shade = 0.31 + 0.35 * Math.sqrt(l) + 0.31 * q - 0.21 * p + 0.048 * grain(x / 5, y / 5)
        cloud[k] = Math.max(cloud[k], shade + 0.14)
      }
  }
  function bank(x, y, s) {
    for (let j = 0; j < 30; j++) {
      const u = rng() * 2 - 1,
        r = s * (0.13 + 0.36 * rng()) * (1.21 - u * u * 0.7)
      puff(Math.floor(x + u * s), Math.floor(y + s * 0.12 + r * (0.13 + rng() * 0.87)), r)
    }
  }
  for (let i = 0; i < 39; i++)
    bank(Math.floor(rng() * w), Math.floor(523 + rng() ** 2 * 173), 12 + rng() * 54)
  bank(281, 547, 62)
  bank(158, 539, 25)
  bank(962, 573, 71)
  const sx = 0.5 + Math.atan2(sunDirection.z, sunDirection.x) / tau
  for (let y = 0; y < h; y++) {
    const el = (y / h - 0.5) * Math.PI,
      sy = Math.sin(el),
      a = Math.min(1, Math.max(0, sy) ** 0.56 * 1.58)
    for (let x = 0; x < w; x++) {
      const k = y * w + x
      let r = 0.73 * (1 - a) + 0.049 * a,
        g = 0.92 * (1 - a) + 0.447 * a,
        b = 0.935 * (1 - a) + 0.99 * a
      const dist = Math.hypot((((x / w - sx + 1.5) % 1) - 0.5) * tau, el - 0.142)
      const z = cloud[k]
      if (z > 0) {
        const fade = T.MathUtils.smoothstep(sy, 0.014, 0.096) * T.MathUtils.smoothstep(dist, 0.075, 0.16)
        const light =
          0.56 +
          0.12 * T.MathUtils.smoothstep(z, 0.5, 0.57) +
          0.35 * T.MathUtils.smoothstep(z, 0.72, 0.8) +
          0.12 * T.MathUtils.smoothstep(z, 0.96, 1.02)
        r += (light * 0.96 - r) * fade
        g += (light * 0.91 + 0.079 - g) * fade
        b += (light * 0.67 + 0.324 - b) * fade
      }
      const halo = 0.00052 / (dist * dist + 0.0008) + (dist < 0.034 ? 9 : 0)
      if (sy < 0) {
        r = 0.24
        g = 0.32
        b = 0.22
      }
      data[k * 4] = half(r + halo)
      data[k * 4 + 1] = half(g + 0.76 * halo)
      data[k * 4 + 2] = half(b + 0.44 * halo)
      data[k * 4 + 3] = half(1)
    }
  }
  const tex = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  tex.mapping = T.EquirectangularReflectionMapping
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  scene.background = scene.environment = tex
  scene.environmentIntensity = 0.42
  scene.fog = new T.Fog(0xc7e1de, 74, 410)
  const sun = new T.DirectionalLight(0xffedc6, 2.02)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { near: 1, far: 158, left: -37, right: 37, top: 37, bottom: -37 })
  sun.shadow.normalBias = 0.039
  sun.shadow.bias = -0.00019
  scene.add(sun, sun.target, new T.HemisphereLight(0xfffaff, 0xbec5ac, 1.37))
  function update(p, f) {
    sun.target.position.copy(p).addScaledVector(f, 13)
    sun.position.copy(sun.target.position).addScaledVector(sunDirection, 62)
    sun.position.y += 48
  }
  return { shadow: sun.shadow, update }
}
