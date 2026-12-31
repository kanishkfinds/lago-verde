import * as T from 'three'
import { extra, frame, size, strip, surface, road, V, segments, length } from './road.js'
import { plant } from './vegetation.js'
const { sin, cos, PI } = Math
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
const wave = (d, n) => (d / length) * 2 * PI * n
// Keep the two banks continuous at the lap seam, including the soil colours.
export function land(d, x, y) {
  const t = Math.abs(x) - extra - 4.84
  if (t <= 0) return -0.025
  const lumps =
    0.14 * sin(wave(d, 744) + x * 0.62) + 0.22 * cos(wave(d, 331) - x * 0.37) + 0.09 * sin(wave(d, 1280) + x)
  if (x < 0) {
    const shore = 6 + 2.1 * sin(wave(d, 129)) + 1.05 * cos(wave(d, 291)) + 0.61 * y
    return -Math.pow(t / shore, 1.46) * (y + 0.38) + lumps * Math.min(1, t * 0.42)
  }
  const grade = 0.27 + 0.16 * sin(wave(d, 34) + 0.8) + 0.09 * cos(wave(d, 63) + 0.5)
  return Math.min(1, t * 0.48) * (lumps + grade * t + Math.min(t * 0.17, 5) * sin(wave(d, 98) + x * 0.25))
}
function terrain(id, m) {
  const group = road(id, m),
    left = [],
    right = [],
    wall = [],
    cap = []
  for (let j = 0; j <= 48; j++) {
    const d = (id + j / 48) * size,
      f = frame(d)
    const point = (x) => {
      x += Math.sign(x) * extra
      const h = land(d, x, f.p.y),
        color = new T.Color(0x92bd45)
      color.lerp(
        new T.Color(0x51813d),
        T.MathUtils.clamp(
          0.27 +
            0.24 * sin(x * 0.36 + wave(d, 461)) +
            0.19 * sin(wave(d, 176) - x * 0.7) +
            (x > 7 ? 0.16 : 0),
          0,
          0.97,
        ),
      )
      if (Math.abs(x) < extra + 5.04) color.set(0xa2ab4a)
      if (f.p.y + h < 0.57) color.set(0xbeb373)
      return [f.point(x, h), color, x * 0.15]
    }
    left.push([-26, -21, -18, -16, -14, -12, -11, -10, -9, -8, -7, -6, -5.4, -5, -4.84].map(point))
    right.push([4.84, 5, 5.55, 6, 7, 8, 9, 10, 12, 15, 19, 24, 31, 41, 54, 70, 90, 115].map(point))
    if (id % 5 !== 3) {
      wall.push(
        [
          [-5.27, -0.4, 0x515651],
          [-5.27, 0.42, 0xa7ab94],
          [-4.93, 0.42, 0x989681],
          [-4.93, -0.32, 0x62645a],
        ].map(([x, h, c]) => [f.point(x - extra, h), c, h]),
      )
      cap.push(
        [
          [-5.31, 0.41, 0x6b685e],
          [-5.31, 0.492, 0xc6c4ab],
          [-4.89, 0.492, 0xeee2c4],
          [-4.89, 0.41, 0x928e79],
        ].map(([x, h, c]) => [f.point(x - extra, h), c, x * 2]),
      )
    }
  }
  for (const row of [left, right]) group.add(strip(row, m.turf, 12 / 48))
  for (const row of [wall, cap])
    if (row.length) {
      const mesh = strip(row, m.stone, 32 / 48)
      mesh.castShadow = true
      group.add(mesh)
    }
  return group
}
// Distant ridgelines use a second, larger scale than the roadside mesh.
export function panorama() {
  const far = new T.Group()
  const random01 = random(179)
  for (let k = 0; k < 4; k++) {
    const pos = [],
      colors = [],
      indices = [],
      r = 1320 - 233 * k
    const base = new T.Color([0x92b5bc, 0x78a5a0, 0x588e78, 0x568151][k])
    const top = new T.Color([0xc7d9d0, 0x9abaad, 0x97b681, 0xb1c968][k])
    const count = 650
    for (let j = 0; j <= count; j++) {
      const a = (PI * 2 * j) / count,
        b = a + 1.7 * k
      const y =
        r *
        (0.089 -
          0.021 * k +
          0.016 * sin(6 * b) +
          0.013 * cos(12 * b) +
          0.01 * sin(25 * b) +
          0.005 * cos(34 * b) +
          0.002 * random01())
      for (let l = 0; l <= 5; l++) {
        const t = l / 5,
          alt = y * t + (l == 0 ? -20 : 3 * sin(a * 23) * sin(t * PI)),
          dist = r * (0.68 + t * 0.32)
        pos.push(sin(a) * dist, alt, cos(a) * dist)
        colors.push(...base.clone().lerp(top, t * (0.56 + 0.38 * sin(a * 12 + t * 3)) + 0.04 * random01()))
        const i = pos.length / 3 - 1
        if (j && l) indices.push(i - 7, i - 6, i, i - 7, i, i - 1)
      }
    }
    if (k > 0)
      for (let i = 0; i < 4100; i++) {
        const a = (2 * PI * i) / 4100,
          b = a + 1.7 * k,
          y =
            r *
            (0.089 -
              0.021 * k +
              0.016 * sin(6 * b) +
              0.013 * cos(12 * b) +
              0.01 * sin(25 * b) +
              0.005 * cos(34 * b))
        const t = 1 - random01() * 0.21,
          h = 2 + random01() * 5,
          w = h * 0.45,
          dist = r * (0.68 + t * 0.32)
        const p = new V(sin(a) * dist, y * t - 1, cos(a) * dist)
        const n = pos.length / 3
        pos.push(
          p.x - w * cos(a),
          p.y - 2,
          p.z + w * sin(a),
          p.x,
          p.y + h,
          p.z,
          p.x + w * cos(a),
          p.y - 2,
          p.z - w * sin(a),
        )
        colors.push(...base, ...base.clone().multiplyScalar(0.65 + random01() * 0.38), ...base)
        indices.push(n, n + 1, n + 2)
      }
    far.add(
      new T.Mesh(
        surface(pos, indices, colors),
        new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, fog: false }),
      ),
    )
  }
  return far
}
export class World {
  active = new Map()
  constructor(scene, m) {
    this.scene = scene
    this.m = m
    this.far = panorama()
    scene.add(this.far)
  }
  clear() {
    for (const chunk of this.active.values()) this.dispose(chunk)
    this.active.clear()
    this.last = null
  }
  dispose(chunk) {
    this.scene.remove(chunk)
    chunk.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      else o.geometry?.dispose()
    })
  }
  update(d, camera) {
    this.far.position.set(camera.position.x, 0, camera.position.z)
    const here = Math.floor(d / size)
    if (here === this.last) return
    this.last = here
    for (const [i, chunk] of this.active) {
      if (Math.abs(i - here) > 6) {
        this.dispose(chunk)
        this.active.delete(i)
      }
    }
    for (let i = here - 6; i <= here + 6; i++) {
      const id = ((i % segments) + segments) % segments,
        near = Math.abs(i - here) <= 2
      let chunk = this.active.get(i)
      if (!chunk) {
        chunk = terrain(id, this.m)
        chunk.add(plant(id, this.m, false))
        this.active.set(i, chunk)
        this.scene.add(chunk)
      }
      if (near && !chunk.userData.detail) {
        const detail = plant(id, this.m, true)
        chunk.userData.detail = detail
        chunk.add(detail)
      }
      if (chunk.userData.detail) chunk.userData.detail.visible = near
    }
  }
}
