import * as T from 'three'
import { finish, frame, ramps, surface, breakers, breakerRun } from './road.js'
import { rampRun as run, rampRise as rise, rampHalfWidth as halfWidth } from './road.js'

function texture(draw) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  draw(canvas.getContext('2d'))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 16
  return map
}
const ink = '#142322',
  paper = '#fff9e7',
  gold = '#ffd34d'
function checker(ctx) {
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 8; j++) {
      ctx.fillStyle = (i + j) % 2 ? ink : paper
      ctx.fillRect(i * 32, j * 32, 32, 32)
    }
}
export function course(scene) {
  const dark = new T.MeshStandardMaterial({ color: ink })
  const stripe = new T.MeshBasicMaterial({ map: texture(checker) })
  const sign = new T.MeshBasicMaterial({
    map: texture((ctx) => {
      checker(ctx)
      ctx.fillStyle = ink
      ctx.fillRect(190, 0, 644, 256)
      ctx.fillStyle = gold
      ctx.font = 'italic 1000 152px Arial'
      ctx.textAlign = 'center'
      ctx.fillText('FINISH', 512, 182)
    }),
  })
  const deck = new T.MeshStandardMaterial({
    map: texture((ctx) => {
      ctx.fillStyle = ink
      ctx.fillRect(0, 0, 1024, 256)
      ctx.fillStyle = gold
      for (const x of [0, 960]) ctx.fillRect(x, 0, 64, 256)
      ctx.strokeStyle = gold
      ctx.lineWidth = 19
      for (let y = 38; y < 256; y += 62) {
        ctx.beginPath()
        ctx.moveTo(138, y)
        ctx.lineTo(512, y - 25)
        ctx.lineTo(886, y)
        ctx.stroke()
      }
    }),
    side: T.DoubleSide,
  })
  const gate = new T.Group(),
    end = frame(finish)
  gate.position.copy(end.p)
  gate.rotation.set(Math.asin(end.f.y), end.yaw, 0, 'YXZ')
  function box(x, y, w, h, d, m) {
    const part = new T.Mesh(new T.BoxGeometry(w, h, d), m)
    part.position.set(x, y, 0)
    part.castShadow = true
    gate.add(part)
  }
  for (const x of [-14.9, 14.9]) box(x, 4, 0.55, 8, 0.7, dark)
  box(0, 7, 30.4, 2.9, 0.5, sign)
  const line = new T.Mesh(new T.PlaneGeometry(29, 3.6), stripe)
  line.rotation.x = -Math.PI / 2
  line.position.y = 0.04
  gate.add(line)
  scene.add(gate)
  const jumps = ramps.map(({ d, x }) => {
    const pos = [],
      uv = [],
      indices = []
    for (let j = 0; j <= 8; j++) {
      const f = frame(d + (run * j) / 8)
      for (const side of [-1, 1]) {
        const offset = x + side * halfWidth
        pos.push(...f.point(offset, (rise * j) / 8 + 0.035), ...f.point(offset, -0.04))
        uv.push((side + 1) / 2, j / 8, (side + 1) / 2, 0)
      }
      const k = j * 4
      if (j) indices.push(k - 4, k - 2, k + 2, k - 4, k + 2, k)
    }
    const geo = surface(pos, indices, null, uv)
    geo.addGroup(0, indices.length, 0)
    const sides = [32, 34, 35, 32, 35, 33]
    for (let k = 0; k < 32; k += 4)
      for (const i of [k, k + 2]) sides.push(i, i + 1, i + 4, i + 4, i + 1, i + 5)
    geo.setIndex([...indices, ...sides])
    geo.addGroup(indices.length, sides.length, 1)
    dark.side = T.DoubleSide
    const mesh = new T.Mesh(geo, [deck, dark])
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    return { mesh, d }
  })
  // Sample along the road so the red rumble strips follow bends and hills.
  const red = new T.MeshBasicMaterial({
    map: texture((ctx) => {
      ctx.fillStyle = '#991529'
      ctx.fillRect(0, 0, 1024, 256)
      ctx.fillStyle = '#ff402e'
      ctx.fillRect(34, 0, 956, 256)
      ctx.fillStyle = paper
      for (let y = 9; y < 256; y += 43) ctx.fillRect(65, y, 894, 13)
    }),
    side: T.DoubleSide,
  })
  const strips = breakers.map(({ d, lanes }) => {
    const pos = [],
      uv = [],
      indices = []
    for (const x of lanes) {
      for (let j = 0; j <= 12; j++) {
        const f = frame(d + (breakerRun * j) / 12)
        const k = pos.length / 3
        pos.push(...f.point(x - 1.96, 0.05), ...f.point(x + 1.96, 0.05))
        uv.push(0, j / 12, 1, j / 12)
        if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
    const mesh = new T.Mesh(surface(pos, indices, null, uv), red)
    scene.add(mesh)
    return { mesh, d }
  })
  const features = [...jumps, ...strips]
  const update = (distance) => {
    gate.visible = Math.abs(distance - finish) < 450
    for (const { mesh, d } of features) mesh.visible = Math.abs(distance - d) < 450
  }
  update.dispose = () => {
    for (const object of [gate, ...features.map((feature) => feature.mesh)]) {
      scene.remove(object)
      object.traverse((child) => child.geometry?.dispose())
    }
    for (const material of [dark, stripe, sign, deck, red]) {
      material.map?.dispose()
      material.dispose()
    }
  }
  return update
}
