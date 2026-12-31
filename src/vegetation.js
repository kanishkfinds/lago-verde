import * as T from 'three'
import { V, extra, seed, frame, size, surface } from './road.js'
import { random, land } from './terrain.js'
const { sin, cos, PI } = Math
// Small indexed meshes are combined by material before instancing.
class Batch {
  pos = []
  col = []
  ind = []
  point(v, c) {
    this.pos.push(...v)
    this.col.push(...c)
    return this.pos.length / 3 - 1
  }
  tri(a, b, c, shade, light = shade) {
    const k = this.point(a, shade)
    this.point(b, shade)
    this.point(c, light)
    this.ind.push(k, k + 1, k + 2)
  }
  tuft(p, w, h, c, rng, lod = 1) {
    const n = lod ? 8 : 5,
      rings = lod ? 5 : 3,
      base = this.pos.length / 3
    for (let i = 0; i <= rings; i++) {
      const a = (i / rings) * PI
      for (let j = 0; j < n; j++) {
        const b = (2 * PI * (j + 0.29 * i)) / n,
          rad = (0.86 + 0.27 * rng()) * w * sin(a)
        const pt = new V(cos(b) * rad, -cos(a) * h, sin(b) * rad).add(p)
        const shade = c.clone().multiplyScalar(0.48 + (i / rings) * 0.67 + rng() * 0.26)
        const k = this.point(pt, shade),
          m = base + i * n + ((j + 1) % n)
        if (i) this.ind.push(k - n, k, m, m, m - n, k - n)
      }
    }
  }
  beam(p, q, r, t, c) {
    const base = this.pos.length / 3
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3,
        x = cos(a),
        z = sin(a),
        k = base + 2 * i,
        l = base + 2 * ((i + 1) % 6)
      this.point(p.clone().add(new V(r * x, 0, r * z)), c)
      this.point(q.clone().add(new V(t * x, 0, t * z)), c)
      this.ind.push(k, k + 1, l, l, k + 1, l + 1)
    }
  }
  finish() {
    return surface(this.pos, this.ind, this.col)
  }
}
function tree(seed, type) {
  const b = new Batch(),
    rng = random(seed)
  const bark = new T.Color(0x58422f),
    c = new T.Color(0xffffff)
  const cypress = type === 1,
    bush = type === 2
  if (!bush) b.beam(new V(0, -0.12, 0), new V(0.027, 0.8, 0), cypress ? 0.018 : 0.034, 0.011, bark)
  const width = cypress ? 0.128 : bush ? 0.65 : 0.395,
    mid = cypress ? 0.57 : bush ? 0.37 : 0.71
  b.tuft(new V(0, mid, 0), width * 0.76, cypress ? 0.49 : bush ? 0.45 : 0.298, c, rng)
  for (let i = 0; i < (bush ? 9 : 15); i++) {
    const a = i * 2.4,
      r = width * (0.29 + rng() * 0.48),
      y = cypress ? 0.19 + i * 0.054 : mid + (rng() - 0.5) * (bush ? 0.35 : 0.34)
    const p = new V(r * cos(a), y, r * sin(a))
    if (!bush && i % 3 === 0) b.beam(new V(0, y - 0.26, 0), p, 0.014, 0.005, bark)
    const w = width * (0.32 + 0.34 * rng()) * (cypress ? 1.25 - 0.7 * y : 1)
    const shade = c.clone().multiplyScalar(0.53 + rng() * 0.52 + y * 0.22)
    b.tuft(p, w, w * (cypress ? 2 : 0.91), shade, rng, 0)
    // Irregular leaf silhouettes and small sunlit flecks break up the crowns.
    for (let j = 0; j < 23; j++) {
      const t = rng() * 6.283,
        u = rng() * 2 - 1,
        rad = w * Math.sqrt(1 - u * u),
        q = p.clone().add(new V(cos(t) * rad, u * w, sin(t) * rad))
      const sz = w * (0.1 + 0.27 * rng())
      b.tri(
        q,
        q.clone().add(new V(-sz * 0.84, sz * 0.46, sz * 0.31)),
        q.clone().add(new V(sz * 0.41, sz, sz * 0.45)),
        shade,
        shade.clone().multiplyScalar(1.45),
      )
    }
  }
  return b.finish()
}
function clump(seed, flower) {
  const b = new Batch(),
    rng = random(seed)
  for (let j = 0; j < 9; j++) {
    const a = 6.28 * rng(),
      p = new V(0.18 * cos(a), -0.09, 0.18 * sin(a)),
      s = 0.02 + 0.047 * rng()
    const top = p.clone().add(new V(cos(a) * 0.13, 0.45 + rng() * 0.77, sin(a) * 0.13))
    b.tri(
      p,
      p.clone().add(new V(s, 0, s * (rng() - 0.5) * 3)),
      top,
      new T.Color(0x9baf80),
      new T.Color(0xffffcd),
    )
    if (j === 0 && flower) {
      const petal = new T.Color(seed === 8 ? 0xffce33 : 0xfff4d5).multiplyScalar(1.7)
      b.tri(
        top.clone().add(new V(-0.052, 0.02, 0)),
        top.clone().add(new V(0.053, 0.03, 0)),
        top.clone().add(new V(0, 0.149, 0.03)),
        petal,
      )
    }
  }
  return b.finish()
}
let models
function vegetationModels() {
  const rock = new Batch()
  rock.tuft(new V(0, 0.18, 0), 0.67, 0.44, new T.Color(0xb1ad91), random(3), 0)
  return [
    tree(341, 0),
    tree(91, 0),
    tree(43, 1),
    tree(77, 2),
    rock.finish(),
    new T.BoxGeometry(0.13, 1, 0.14),
    clump(33),
    clump(22),
    clump(8, true),
    clump(9, true),
  ]
}
export function plant(id, m, detail) {
  models ??= vegetationModels()
  const rng = random(seed + id * 365 + (detail ? 193 : 0)),
    group = new T.Group()
  const batches = models.map(() => []),
    o = new T.Object3D()
  const samples = Array.from({ length: 49 }, (_, i) => frame((id + i / 48) * size))
  const location = (t, x) => {
    x += Math.sign(x)*extra
    const index = t * 48,
      j = Math.floor(index),
      f = samples[j],
      q = samples[j + 1]
    const p = f.p
      .clone()
      .lerp(q.p, index - j)
      .addScaledVector(f.right, x)
    p.y += land(size * (id + t), x, p.y)
    return p
  }
  function put(type, p, w, h, c, rot = rng() * 6.28) {
    o.position.copy(p)
    o.rotation.y = rot
    o.scale.set(w, h, w)
    o.updateMatrix()
    batches[type].push([o.matrix.clone(), new T.Color(c)])
  }
  const foliage = [0x427b36, 0x699333, 0x719e36, 0x346333, 0x8fac39, 0x517329, 0x446c29]
  const pick = () => foliage[Math.floor(rng() * foliage.length)]
  if (!detail) {
    if (id === 0) {
      for (const [d, x, h] of [
        [9, -6.56, 2.1],
        [10, -6.9, 2.7],
        [12, -6.4, 1.9],
        [17, -7, 1.5],
        [28, -6.5, 1.86],
        [33, -7, 2.9],
        [25, 5.9, 1.1],
        [5, 6.5, 1.71],
      ]) {
        put(3, location(d / size, x), h, h * 0.82, 0x77a847, d)
      }
    }
    for (let k = 0; k < 6; k++) {
      const t = (k + 0.6 + rng() * 0.35) / 6
      const x = 7.35 + rng() * 3
      const h = 7 + rng() * 5
      put(k % 2, location(t, x), h * 0.89, h, pick())
    }
    for (let i = 0; i < 50; i++) {
      const t = rng(),
        x = 7 + rng() ** 1.5 * 53
      if (x < 20 && sin(id * 1.7 + t * 4) > 0.72 && i % 3 !== 0) continue
      const type = rng() < 0.28 ? 2 : i % 2,
        h = 5 + rng() * 10
      put(type, location(t, x), h * (0.65 + rng() * 0.45), h, type === 2 ? 0x345838 : pick())
    }
    for (let i = 0; i < 3; i++) {
      const t = rng(),
        h = 4.7 + rng() * 4
      if (id % 4 !== 0 && rng() < 0.56) put(2, location(t, -6.9 - rng()), h * 0.9, h, 0x42652b)
    }
    for (let j = 0; j < 94; j++) {
      const x = j % 4 === 0 ? -6 - rng() * 4 : 5.8 + rng() ** 1.5 * 14,
        t = rng(),
        w = 0.55 + rng() * 2.5
      if (x < 0 && sin(5 * t + id) > -0.22) continue
      put(3, location(t, x), w, w * (0.46 + rng() * 0.53), pick())
    }
    for (let j = 0; j < 4; j++) {
      const t = (j + 0.58) / 4,
        p = location(t, 4.68),
        a = frame((id + t) * size).yaw
      put(5, p.clone().add(new V(0, 0.42, 0)), 1, 0.96, 0xf5edcc, a)
      put(5, p.clone().add(new V(0, 0.762, 0)), 1.042, 0.192, 0x242623, a)
      put(5, p.clone().add(new V(0, 0.775, 0)), 1.052, 0.064, 0xe05923, a)
    }
  } else {
    for (let i = 0; i < 130; i++) {
      const t = rng(),
        x = (i % 2 ? -1 : 1) * (4.73 + rng() ** 1.7 * 5),
        w = 0.05 + rng() ** 3 * 0.83
      put(4, location(t, x), w, w * 0.67, 0xc1baa2)
    }
    const shades = [0x6b9930, 0x8fad35, 0xb0c449, 0x4c792d, 0x7aa335, 0x4f8d32]
    for (let i = 0; i < 1950; i++) {
      const t = rng(),
        x = (i % 3 ? 1 : -1) * (4.67 + rng() ** 2 * 5),
        p = location(t, x)
      const h = (0.103 + 0.49 * rng()) * (Math.abs(x) < 5 ? 0.5 : 1),
        color = shades[i % 6]
      const flower = i % 9 === 0
      put(flower ? 8 + (i % 2) : 6 + (i % 2), p, 0.76 + 0.54 * rng(), h, flower ? 0xffffff : color)
    }
  }
  batches.forEach((batch, k) => {
    if (!batch.length) return
    const mesh = new T.InstancedMesh(models[k], k >= 6 ? m.grass : k === 5 ? m.posts : m.leaves, batch.length)
    batch.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    mesh.castShadow = k < 6
    mesh.receiveShadow = true
    if (detail) mesh.layers.set(1)
    group.add(mesh)
  })
  return group
}
