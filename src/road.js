import * as T from 'three'
const tau = Math.PI * 2,
  R = 5600
const wrap = (x, n) => ((x % n) + n) % n
export const rampRun = 16,
  rampRise = 2.2,
  rampHalfWidth = 3.15
export const segments = 480,
  extra = 9.72,
  edge = 4.86 + extra
export const finish = 6000,
  laneCenters = [-10, -6, -2, 2, 6, 10],
  breakerRun = 12
export let length, size, seed, ramps, breakers
let curve
export function configure(value) {
  seed = 2166136261
  for (const c of String(value)) seed = Math.imul(seed ^ c.codePointAt(0), 16777619) >>> 0
  let state = seed
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  // Integer frequencies close the lake loop. Fade the tight bends near the grid.
  const waves = [7, 14, 30, 56, 88, 134, 196].map((n, i) => [
    n + Math.floor(rand() * 5),
    rand() * tau,
    [212, 131, 66, 31, 15, 7, 2.6][i] * (0.75 + rand() * 0.45),
  ])
  const phase = rand() * tau
  const knots = Array.from({ length: 1440 }, (_, i) => {
    const a = (i * tau) / 1440
    const gate = T.MathUtils.smoothstep(Math.min(a, tau - a) * R, 100, 850)
    let r = R
    for (const [n, p, amp] of waves) r += amp * Math.cos(n * a + p) * (n < 25 ? 1 : gate)
    const h =
      2.35 +
      3.6 * (1 - Math.cos(21 * a + phase)) +
      1.25 * (1 - Math.cos(59 * a - phase)) +
      0.75 * Math.sin(97 * a)
    return new T.Vector3(r * Math.cos(a) - R, h, -r * Math.sin(a))
  })
  curve = new T.CatmullRomCurve3(knots, true, 'centripetal')
  curve.arcLengthDivisions = 56000
  length = curve.getLength()
  size = length / segments
  obstacles(rand)
}

// Each stretch contains both types. Shrink the spacing continuously toward
// the finish, then vary placement and order within the available space.
function obstacles(rand) {
  ramps = []
  breakers = []
  const boundary = (t) => 100 + (finish - 145) * (1.49 * t - 0.49 * t * t)
  for (let i = 0; i < 11; i++) {
    const start = boundary(i / 11),
      end = boundary((i + 1) / 11)
    const options = []
    for (let d = start + rand() * 5; d < end - 155; d += 5) {
      // Reserve space for a breaker before the ramp or after the landing.
      if (d - start < 65 && end - d < 220) continue
      const lip = frame(d + rampRun)
      const approach = frame(d)
      if (approach.f.angleTo(lip.f) > 0.14) continue
      const path = [30, 60, 90, 125].map((t) => [t, frame(d + rampRun + t)])
      for (const x of [-7, 0, 7]) {
        if (
          path.every(
            ([t, f]) => Math.abs(lip.point(x).addScaledVector(lip.f, t).sub(f.p).dot(f.right)) < edge - 2.4,
          )
        )
          options.push({ d, x })
      }
    }
    const ramp = options[Math.floor(rand() * options.length)]
    if (ramp) ramps.push(ramp)
    const before = ramp && ramp.d - start >= 65
    const after = ramp && end - ramp.d >= 220
    const first = after && (!before || rand() < 0.5)
    const low = first ? ramp.d + 155 : start
    const high = ramp && !first ? ramp.d - 65 : end - 65
    const lanes = [...laneCenters]
    const count = 1 + Math.floor(rand() * 4)
    for (let j = 0; j < count; j++) {
      const k = j + Math.floor(rand() * (lanes.length - j))
      ;[lanes[j], lanes[k]] = [lanes[k], lanes[j]]
    }
    breakers.push({ d: low + rand() * (high - low), lanes: lanes.slice(0, count) })
  }
}
export const V = T.Vector3
export function frame(d) {
  const t = wrap(d, length) / length,
    p = curve.getPointAt(t)
  const f = curve
    .getPointAt(wrap(d + 0.65, length) / length)
    .sub(curve.getPointAt(wrap(d - 0.65, length) / length))
    .normalize()
  const right = new V(-f.z, 0, f.x).normalize()
  return {
    p,
    f,
    right,
    yaw: Math.atan2(-f.x, -f.z),
    point: (x, h = 0) =>
      p
        .clone()
        .addScaledVector(right, x)
        .add(new V(0, h, 0)),
  }
}
configure('verde')
export function surface(pos, indices, colors, uvs) {
  const geo = new T.BufferGeometry()
  for (const [name, data, n] of [
    ['position', pos, 3],
    ['color', colors, 3],
    ['uv', uvs, 2],
  ])
    if (data) geo.setAttribute(name, new T.Float32BufferAttribute(data, n))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
export function strip(rows, mat, repeat = 1) {
  const pos = [],
    ind = [],
    col = [],
    uv = [],
    w = rows[0].length
  rows.forEach((row, i) =>
    row.forEach(([p, c, x], j) => {
      pos.push(...p)
      col.push(...new T.Color(c))
      uv.push(x, i * repeat)
      const k = i * w + j
      if (i && j) ind.push(k - w - 1, k - w, k, k - w - 1, k, k - 1)
    }),
  )
  const mesh = new T.Mesh(surface(pos, ind, col, uv), mat)
  mesh.receiveShadow = true
  return mesh
}
export function road(id, m) {
  const rows = [],
    paint = [],
    ind = []
  const line = (a, b, l, r) => {
    const i = paint.length / 3
    for (const v of [a.point(l, 0.014), a.point(r, 0.014), b.point(r, 0.014), b.point(l, 0.014)])
      paint.push(...v)
    ind.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  let last
  for (let j = 0; j <= 48; j++) {
    const f = frame(size * (id + j / 48))
    rows.push(
      [
        [-4.87, 0xaa9c79],
        [-4.31, 0xd1be94],
        [-4.29, 0x47463e],
        [-4.22, 0x585858],
        [-3.96, 0x696865],
        [0, 0x747374],
        [3.96, 0x696865],
        [4.22, 0x585858],
        [4.29, 0x47463e],
        [4.31, 0xd1be94],
        [4.87, 0xaa9c79],
      ].map(([x, c]) => [f.point(x * 3), c, x * 0.6]),
    )
    if (last) {
      line(last, f, -12.06, -11.9)
      line(last, f, 11.9, 12.06)
      if ((j - 1) % 6 < 3) for (const x of [-8, -4, 0, 4, 8]) line(last, f, x - 0.078, x + 0.078)
    }
    last = f
  }
  const group = new T.Group(),
    lines = new T.Mesh(surface(paint, ind), m.paint)
  lines.receiveShadow = true
  group.add(strip(rows, m.asphalt, 15 / 48), lines)
  return group
}
