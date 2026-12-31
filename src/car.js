import * as T from 'three'
import { V, surface } from './road.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export function supercar(color = 0xfffbee) {
  const car = new T.Group(),
    body = new T.Group(),
    wheels = []
  car.add(body)
  const enamel = (color, roughness = 0.6, metalness = 0.07) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide })
  const flat = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide })
  const white = enamel(color, 0.38),
    pearl = enamel(0xdadfdb),
    black = enamel(0x1b2026),
    rubber = enamel(0x1b1a20, 0.92),
    ink = flat(0x10121a),
    glass = enamel(0x263544, 0.19, 0.35),
    metal = enamel(0x8b908e, 0.4, 0.6),
    gold = enamel(0xffb633),
    red = flat(0x9c131e),
    lamp = flat(0xff1930),
    day = flat(0xfffee2)
  car.userData = { body, wheels, lamp }
  const parts = new Map()
  function add(g, m, group = body) {
    const o = new T.Mesh(g, m)
    if (group === body) {
      if (!parts.has(m)) parts.set(m, [])
      parts.get(m).push(o)
    } else group.add(o)
    return o
  }
  function box(m, x, y, z, w, h, d, group) {
    const b = add(new T.BoxGeometry(w, h, d), m, group)
    b.position.set(x, y, z)
    return b
  }
  function face(m, points) {
    const indices = []
    for (let i = 2; i < points.length; i++) indices.push(0, i - 1, i)
    return add(surface(points.flat(), indices), m)
  }
  function rod(m, p, q, r = 0.009, group) {
    const a = new V(...p),
      b = new V(...q),
      v = b.clone().sub(a)
    const o = add(new T.CylinderGeometry(r, r, v.length(), 6), m, group)
    o.position.lerpVectors(a, b, 0.5)
    o.quaternion.setFromUnitVectors(new V(0, 1, 0), v.normalize())
  }
  function line(m, points, r) {
    for (let i = 1; i < points.length; i++) rod(m, points[i - 1], points[i], r)
  }
  // Each station describes the outer fender, shoulder, greenhouse and roof.
  const sections = [
    [-2.33, 0.83, 0.494, 0.515, 0.56],
    [-2.15, 0.96, 0.55, 0.62, 0.65],
    [-1.89, 1.01, 0.68, 0.74, 0.73],
    [-1.66, 1.03, 0.78, 0.81, 0.76],
    [-1.38, 1.035, 0.81, 0.84, 0.79],
    [-1.12, 1, 0.79, 0.82, 0.84],
    [-0.9, 0.983, 0.73, 0.81, 0.92],
    [-0.42, 0.961, 0.7, 0.793, 1.13],
    [-0.18, 0.96, 0.705, 0.804, 1.205],
    [0.38, 0.993, 0.75, 0.861, 1.22],
    [0.77, 1.06, 0.783, 0.892, 1.165],
    [1.04, 1.095, 0.802, 0.925, 1.105],
    [1.39, 1.115, 0.84, 0.958, 1.032],
    [1.72, 1.11, 0.854, 0.966, 0.98],
    [1.96, 1.081, 0.828, 0.934, 0.965],
    [2.18, 1.016, 0.807, 0.921, 0.944],
    [2.25, 0.95, 0.79, 0.9, 0.926],
  ]
  const arch = (z) => {
    const delta = Math.abs(Math.abs(z) - 1.4)
    return delta < 0.465 ? 0.355 + Math.sqrt(0.43 ** 2 - Math.min(0.43, delta) ** 2) : 0.165
  }
  for (const s of [-1, 1]) {
    let prev
    for (let i = 0; i < sections.length; i++) {
      const [z, w, h, a, t] = sections[i],
        cab = i >= 5 && i <= 14
      const roof = i === 0 ? 0.435 : i === 1 ? 0.58 : cab ? 0.704 - 0.13 * (t - 0.8) : 0.66
      const row = [
        [0, t, z],
        [roof * s, t - 0.018, z],
        [(roof + 0.057) * s, t - 0.034, z],
        [s * (w - 0.177), a, z],
        [s * w, h, z],
        [s * (w - 0.018), Math.max(arch(z), h - 0.109), z],
        [s * (w - 0.06), arch(z), z],
      ]
      if (prev) {
        for (let j = 0; j < 6; j++) {
          const mat =
            (j === 0 && ((i >= 6 && i <= 8) || (i >= 11 && i <= 14))) || (j === 2 && i >= 6 && i <= 10)
              ? glass
              : j === 5
                ? pearl
                : white
          face(mat, [prev[j], prev[j + 1], row[j + 1], row[j]])
        }
        for (const j of [3, 4, 6]) rod(ink, prev[j], row[j], j === 6 ? 0.012 : 0.005)
        if (i >= 6 && i <= 14) rod(ink, prev[1], row[1], 0.009)
      }
      prev = row
    }
    const side = (m, points) =>
      face(
        m,
        points.map(([x, y, z]) => [x * s, y, z]),
      )
    const seam = (points, r = 0.008, m = ink) =>
      line(
        m,
        points.map(([x, y, z]) => [x * s, y, z]),
        r,
      )
    side(ink, [
      [0.988, 0.63, 0.13],
      [1.076, 0.755, 0.78],
      [1.051, 0.32, 0.94],
      [1.01, 0.205, 0.48],
      [0.974, 0.215, -0.21],
    ])
    side(white, [
      [0.989, 0.63, 0.13],
      [1.08, 0.731, 0.77],
      [1.059, 0.649, 0.635],
      [0.985, 0.535, 0.12],
    ])
    seam([
      [0.99, 0.742, -0.86],
      [0.968, 0.39, -0.73],
      [0.958, 0.25, -0.48],
      [0.984, 0.24, 0.28],
      [1.018, 0.737, 0.52],
    ])
    box(ink, s * 0.949, 0.156, 0, 0.163, 0.074, 1.92)
    box(white, s * 1.017, 0.201, -0.05, 0.055, 0.04, 1.75)
    box(ink, s * 0.997, 0.705, 0.18, 0.014, 0.027, 0.199)
    seam(
      [
        [0.853, 0.821, -0.77],
        [1.086, 0.826, -0.65],
      ],
      0.023,
      black,
    )
    box(ink, s * 1.098, 0.856, -0.659, 0.247, 0.095, 0.144).rotation.y = s * -0.25
    box(white, s * 1.098, 0.89, -0.668, 0.241, 0.052, 0.143).rotation.y = s * -0.25
    box(metal, s * 1.096, 0.856, -0.587, 0.174, 0.053, 0.013).rotation.y = s * -0.25
    // Shared stations for the bumper, intakes and splitter keep the mirrored
    // nose closed. Only convex panels are triangulated by face().
    const crest = [0, 0.56, -2.33],
      shoulder = [0.435, 0.542, -2.33],
      corner = [0.83, 0.494, -2.33]
    const lip = [0, 0.414, -2.399],
      rim = [0.366, 0.443, -2.38],
      edge = [0.868, 0.452, -2.303]
    const outer = [0.951, 0.398, -2.188],
      base = [0.95, 0.163, -2.196]
    const inlet = [
      [0.399, 0.408, -2.361],
      [0.837, 0.429, -2.309],
      [0.874, 0.327, -2.289],
      [0.822, 0.181, -2.306],
      [0.53, 0.19, -2.37],
    ]
    const center = [
      [0, 0.332, -2.388],
      [0.291, 0.333, -2.378],
      [0.426, 0.184, -2.393],
      [0, 0.174, -2.404],
    ]
    side(white, [crest, shoulder, rim, lip])
    side(white, [shoulder, [0.492, 0.526, -2.33], [0.653, 0.515, -2.33], corner, edge, rim])
    side(pearl, [corner, [0.96, 0.55, -2.15], outer, edge])
    side(pearl, [outer, [0.96, 0.55, -2.15], [0.9, 0.165, -2.15], base])
    side(white, [lip, rim, inlet[0], center[1], center[0]])
    side(white, [rim, edge, inlet[1], inlet[0]])
    side(pearl, [edge, outer, inlet[2], inlet[1]])
    side(white, [outer, base, inlet[3], inlet[2]])
    side(white, [center[1], inlet[0], inlet[4], center[2]])
    // Recessed mesh and narrow facets on the intake rims.
    function vent(points) {
      const inner = points.map(([x, y, z]) => [x, y, z + 0.047])
      side(ink, inner)
      for (let i = 0; i < points.length; i++) {
        const j = (i + 1) % points.length
        if (points[i][0] === 0 && points[j][0] === 0) continue
        side(black, [points[i], points[j], inner[j], inner[i]])
        seam([points[i], points[j]], 0.006)
      }
    }
    vent(inlet)
    vent(center)
    for (let i = 0; i < 4; i++) {
      const y = 0.207 + i * 0.033
      seam(
        [
          [0, y, -2.371],
          [0.387 - i * 0.029, y, -2.35],
        ],
        0.006,
        black,
      )
    }
    for (let i = 0; i < 5; i++) {
      const x = 0.55 + i * 0.058
      seam(
        [
          [x, 0.211, -2.347 + 0.14 * (x - 0.53)],
          [x - 0.04, 0.395, -2.345 + 0.14 * (x - 0.53)],
        ],
        0.006,
        black,
      )
    }
    side(pearl, [
      [0.524, 0.191, -2.379],
      [0.669, 0.405, -2.338],
      [0.705, 0.408, -2.333],
      [0.606, 0.19, -2.365],
    ])
    seam(
      [
        [0.606, 0.19, -2.365],
        [0.705, 0.408, -2.333],
      ],
      0.008,
    )
    const lower = [center[3], center[2], inlet[4], inlet[3], base, [0.9, 0.165, -2.15]]
    const splitter = [
      [0, 0.13, -2.453],
      [0.429, 0.124, -2.445],
      [0.54, 0.128, -2.418],
      [0.86, 0.13, -2.352],
      [0.988, 0.136, -2.219],
      [0.96, 0.14, -2.09],
    ]
    for (let i = 1; i < lower.length; i++) {
      side(black, [lower[i - 1], lower[i], splitter[i], splitter[i - 1]])
      side(ink, [splitter[i - 1], splitter[i], [0, 0.12, -2.07]])
    }
    seam(splitter, 0.015)
    seam([lip, rim, edge], 0.006)
    // Inset smoked lamp lenses with a continuous three-arm LED signature.
    const lens = (x, z, raise = 0) => [x, 0.58 + (z + 2.36) * 0.49 - 0.046 * (x - 0.43) + raise, z]
    const housing = [
      lens(0.407, -2.36),
      lens(0.814, -2.339),
      lens(0.907, -2.136),
      lens(0.901, -1.873),
      lens(0.73, -1.99),
    ]
    side(ink, housing)
    for (let i = 0; i < housing.length; i++) {
      const a = housing[i],
        b = housing[(i + 1) % housing.length]
      side(black, [a, b, [b[0], b[1] - 0.04, b[2]], [a[0], a[1] - 0.04, a[2]]])
    }
    seam([...housing, housing[0]], 0.008, black)
    side(glass, [lens(0.521, -2.337, 0.004), lens(0.71, -2.23, 0.004), lens(0.764, -2.324, 0.004)])
    const junction = lens(0.718, -2.209, 0.012)
    seam([lens(0.48, -2.329, 0.012), junction, lens(0.866, -1.957, 0.012)], 0.013, day)
    seam([junction, lens(0.805, -2.306, 0.012)], 0.013, day)
    for (let i = 0; i < 3; i++) {
      const z = -2.174 + i * 0.061
      seam([lens(0.813 + i * 0.013, z, 0.014), lens(0.861 + i * 0.008, z + 0.013, 0.014)], 0.011, metal)
    }
    seam(
      [
        [0.392, 0.552, -2.334],
        [0.47, 0.646, -2.152],
        [0.534, 0.721, -1.89],
        [0.63, 0.831, -1.12],
      ],
      0.005,
    )
    side(pearl, [
      [0.406, 0.565, -2.314],
      [0.641, 0.807, -1.26],
      [0.577, 0.777, -1.433],
    ])
    // Rear fascia, inset grille, Y LEDs and black lower aero surfaces
    side(black, [
      [0, 0.91, 2.251],
      [0.945, 0.899, 2.251],
      [1.043, 0.767, 2.167],
      [1.021, 0.29, 2.115],
      [0.82, 0.182, 2.113],
      [0, 0.18, 2.21],
    ])
    side(white, [
      [0, 0.938, 2.261],
      [0.959, 0.912, 2.261],
      [1.055, 0.817, 2.158],
      [0.977, 0.793, 2.258],
      [0, 0.842, 2.274],
    ])
    seam([
      [0, 0.94, 2.265],
      [0.958, 0.917, 2.264],
      [1.063, 0.82, 2.151],
    ])
    side(ink, [
      [0.22, 0.803, 2.267],
      [0.979, 0.781, 2.257],
      [0.889, 0.621, 2.26],
      [0.357, 0.652, 2.269],
    ])
    for (let j = 0; j < 3; j++) {
      const x = 0.367 + j * 0.192,
        y = 0.724 - j * 0.006
      const bar = (a, b) => {
        seam([a, b], 0.022, red)
        seam(
          [
            [a[0], a[1], 2.307],
            [b[0], b[1], 2.307],
          ],
          0.0115,
          lamp,
        )
      }
      bar([x - 0.04, y, 2.287], [x + 0.04, y, 2.287])
      for (let k of [-1, 1]) bar([x + 0.04, y, 2.287], [x + 0.129, y + k * 0.046, 2.287])
    }
    side(white, [
      [0.968, 0.774, 2.257],
      [1.057, 0.797, 2.167],
      [1.069, 0.456, 2.074],
      [1.012, 0.378, 2.187],
      [0.872, 0.414, 2.237],
      [0.927, 0.616, 2.258],
    ])
    side(pearl, [
      [0, 0.63, 2.265],
      [0.936, 0.612, 2.258],
      [0.949, 0.546, 2.256],
      [0.337, 0.535, 2.288],
      [0.236, 0.41, 2.292],
      [0, 0.414, 2.294],
    ])
    side(ink, [
      [0.346, 0.522, 2.277],
      [0.967, 0.537, 2.248],
      [0.846, 0.352, 2.252],
      [0.273, 0.355, 2.284],
    ])
    for (let j = 0; j < 4; j++)
      seam(
        [
          [0.338, 0.372 + j * 0.038, 2.284],
          [0.849 + j * 0.022, 0.379 + j * 0.038, 2.267],
        ],
        0.006,
        black,
      )
    side(white, [
      [0.224, 0.423, 2.3],
      [0.351, 0.33, 2.317],
      [0.838, 0.349, 2.3],
      [1.065, 0.492, 2.103],
      [1.03, 0.27, 2.137],
      [0.829, 0.22, 2.293],
      [0.353, 0.235, 2.341],
    ])
    seam([
      [0.318, 0.333, 2.331],
      [0.859, 0.351, 2.309],
      [1.049, 0.461, 2.137],
    ])
    seam(
      [
        [0.672, 0.293, 2.33],
        [0.841, 0.308, 2.311],
      ],
      0.018,
      red,
    )
    side(ink, [
      [0, 0.357, 2.32],
      [0.274, 0.362, 2.323],
      [0.393, 0.212, 2.342],
      [0.94, 0.22, 2.231],
      [0.902, 0.117, 2.23],
      [0, 0.118, 2.351],
    ])
    for (let j = 0; j < 4; j++) box(black, s * (0.32 + j * 0.15), 0.161, 2.26 - j * 0.014, 0.03, 0.151, 0.254)
    for (let x of [0.064, 0.189]) {
      const tube = (m, r, z) => {
        const pipe = add(new T.CylinderGeometry(r, r, 0.12, 8), m)
        pipe.rotation.x = Math.PI / 2
        pipe.position.set(s * x, 0.255, z)
      }
      tube(metal, 0.069, 2.319)
      tube(ink, 0.054, 2.324)
    }
    seam(
      [
        [0.663, 1.155, 0.739],
        [0.745, 0.977, 1.74],
        [0.93, 0.939, 2.163],
      ],
      0.014,
    )
    side(white, [
      [0.644, 1.18, 0.732],
      [0.754, 1.124, 0.876],
      [0.937, 0.955, 1.94],
      [0.7, 0.968, 1.93],
    ])
    for (const z of [-1.4, 1.4]) {
      const outer = new T.Group(),
        hub = new T.Group()
      car.add(outer)
      outer.add(hub)
      wheels.push(outer)
      outer.position.set(s * (z > 0 ? 0.95 : 0.884), 0.369, z > 0 ? 1.48 : z)
      function disc(m, r, depth, x) {
        const o = add(new T.CylinderGeometry(r, r, depth, 32), m, hub)
        o.rotation.z = Math.PI / 2
        o.position.x = x * s
      }
      disc(rubber, 0.369, 0.308, 0)
      disc(ink, 0.289, 0.026, 0.151)
      disc(metal, 0.27, 0.018, 0.167)
      disc(black, 0.254, 0.022, 0.17)
      disc(metal, 0.194, 0.018, 0.181)
      box(gold, 0.194 * s, 0, 0.146, 0.029, 0.183, 0.071, outer)
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5
        rod(
          black,
          [s * 0.207, 0.045 * Math.cos(a), 0.045 * Math.sin(a)],
          [s * 0.203, 0.266 * Math.cos(a + 0.22), 0.266 * Math.sin(a + 0.22)],
          0.023,
          hub,
        )
      }
      disc(black, 0.075, 0.021, 0.211)
      disc(gold, 0.038, 0.023, 0.215)
    }
  }
  box(ink, 0, 0.189, 0, 1.72, 0.128, 4.46)
  const crestPlate = (m, r, offset) =>
    face(m, [
      [-r, 0.535, -2.351 - offset],
      [0, 0.548, -2.347 - offset],
      [r, 0.535, -2.351 - offset],
      [r * 0.78, 0.483, -2.377 - offset],
      [0, 0.452, -2.39 - offset],
      [-r * 0.78, 0.483, -2.377 - offset],
    ])
  crestPlate(gold, 0.047, 0.006)
  crestPlate(ink, 0.037, 0.01)
  rod(gold, [-0.016, 0.509, -2.385], [0.016, 0.509, -2.385], 0.009)
  for (let i = 0; i < 6; i++) {
    const z = 0.819 + i * 0.171,
      y = 1.176 - 0.216 * (z - 0.79)
    box(black, 0, y, z, 1.33, 0.028, 0.064).rotation.x = 0.21
    box(metal, 0, y + 0.014, z + 0.032, 1.33, 0.012, 0.009)
  }
  box(ink, 0, 0.975, 1.831, 1.537, 0.021, 0.129)
  box(white, 0, 0.971, 2.146, 1.98, 0.037, 0.16)
  box(ink, 0, 0.951, 2.165, 1.94, 0.018, 0.15)
  box(lamp, 0, 0.879, 2.283, 0.452, 0.021, 0.014)
  const label = document.createElement('canvas')
  label.width = 512
  label.height = 128
  const ctx = label.getContext('2d')
  ctx.fillStyle = '#151820'
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#fff6de'
  ctx.font = 'bold italic 75px Georgia,serif'
  ctx.textAlign = 'center'
  ctx.fillText('Lamborghini', 256, 89, 485)
  const badge = flat(0xffffff)
  badge.map = new T.CanvasTexture(label)
  box(badge, 0, 0.733, 2.282, 0.48, 0.121, 0.01)
  box(ink, 0, 0.52, 2.304, 0.368, 0.134, 0.017)
  box(metal, 0, 0.52, 2.315, 0.31, 0.091, 0.01)
  box(ink, 0, 0.52, 2.321, 0.272, 0.061, 0.01)
  for (const [m, objects] of parts) {
    const g = mergeGeometries(
      objects.map((o) => {
        o.updateMatrix()
        return (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry)
          .applyMatrix4(o.matrix)
          .deleteAttribute('uv')
          .deleteAttribute('normal')
      }),
    )
    g.computeVertexNormals()
    if (m === badge) {
      body.add(...objects)
      continue
    }
    body.add(new T.Mesh(g, m))
  }
  car.traverse((o) => {
    if (o.isMesh) o.castShadow = true
  })
  const shadow = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < 128 * 128; i++) {
    const u = ((i % 128) - 63.5) / 64,
      v = (Math.floor(i / 128) - 63.5) / 64
    const r = Math.pow(u ** 4 + v ** 4, 0.25)
    shadow[i * 4 + 3] = Math.round(222 * (1 - T.MathUtils.smoothstep(r, 0.37, 0.92)))
  }
  const contact = new T.DataTexture(shadow, 128, 128)
  contact.needsUpdate = true
  contact.magFilter = T.LinearFilter
  const ao = new T.Mesh(
    new T.PlaneGeometry(3.42, 6.47),
    new T.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false }),
  )
  ao.rotation.x = -Math.PI / 2
  ao.position.y = 0.022
  car.add(ao)
  car.userData.ao = ao
  return car
}
