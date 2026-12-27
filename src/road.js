import * as T from 'three'
const tau = Math.PI * 2,
  R = 3650
const wrap = (x, n) => ((x % n) + n) % n
// Periodic radial offsets keep the lake inside a simple loop. Shorter waves
// are gated so fast sweepers alternate with tighter S bends.
const knots = Array.from({ length: 920 }, (_, i) => {
  const a = (i * tau) / 920,
    sin = Math.sin,
    cos = Math.cos
  const r =
    R +
    158 * cos(5 * a) +
    96 * sin(9 * a) +
    48 * cos(20 * a) +
    21 * sin(37 * a + 0.7) +
    11 * cos(58 * a + 1.2) -
    (4.8 + 3.4 * cos(13 * a)) * cos(89 * a) +
    2.4 * sin(132 * a) * sin(17 * a)
  const h = 2.35 + 3.6 * (1 - cos(14 * a)) + 1.25 * (1 - cos(39 * a)) + 0.75 * sin(64 * a)
  return new T.Vector3(r * cos(a) - R, h, -r * sin(a))
})
const curve = new T.CatmullRomCurve3(knots, true, 'centripetal')
curve.arcLengthDivisions = 37000
export const length = curve.getLength()
export const segments = 320,
  size = length / segments
export const V = T.Vector3
export function frame(d) {
  d += 1865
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
      ].map(([x, c]) => [f.point(x), c, x * 0.2]),
    )
    if (last) {
      line(last, f, -4.04, -3.92)
      line(last, f, 3.92, 4.04)
      if ((j - 1) % 6 < 3) line(last, f, -0.078, 0.078)
    }
    last = f
  }
  const group = new T.Group(),
    lines = new T.Mesh(surface(paint, ind), m.paint)
  lines.receiveShadow = true
  group.add(strip(rows, m.asphalt, 15 / 48), lines)
  return group
}
