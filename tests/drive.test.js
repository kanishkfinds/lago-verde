import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Drive, Chase, angle } from '../src/drive.js'
import { frame, length, size, segments, road } from '../src/road.js'
import { World, land } from '../src/terrain.js'
import { controls } from '../src/ui.js'
import { supercar } from '../src/car.js'
import { materials } from '../src/materials.js'
const drive = (state, seconds, ...keys) => {
  const held = new Set(keys)
  for (let i = 0; i < 120 * seconds; i++) state.step(1 / 120, held)
}
test('W alone travels straight through a bend and never turns the car', () => {
  const car = new Drive(),
    initial = car.yaw
  const start = frame(0).point(car.lateral)
  drive(car, 2.4, 'KeyW')
  const displacement = frame(car.d).point(car.lateral).sub(start)
  assert(Math.abs(displacement.dot(frame(0).right)) < 0.001)
  assert(Math.abs(frame(car.d).yaw - initial) > 0.05)
  assert.equal(car.wheelAngle, 0)
  assert(Math.abs(angle(car.yaw - initial)) < 1e-9)
  drive(car, 2, 'KeyW')
  assert(car.contact && car.speed < 2)
  assert(Math.abs(angle(car.yaw - initial)) < 1e-9)
})

test('steer both ways, release to hold heading, then brake and reverse', () => {
  for (const [key, sign] of [
    ['KeyD', -1],
    ['ArrowLeft', 1],
  ]) {
    const car = new Drive()
    car.lateral = 0
    const yaw = car.yaw
    drive(car, 1.3, 'ArrowUp')
    assert(car.speed > 9)
    const x = car.lateral
    const start = frame(car.d).point(x)
    const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    drive(car, 0.27, key)
    assert(sign * angle(car.yaw - yaw) > 0.08)
    const movement = frame(car.d).point(car.lateral).sub(start)
    assert(sign * car.wheelAngle > 0 && -sign * movement.dot(right) > 0.05)
    drive(car, 0.7)
    assert(sign * (x - car.lateral) > 0)
    const held = car.yaw
    assert.equal(car.wheelAngle, 0)
    drive(car, 0.3)
    assert(Math.abs(angle(car.yaw - held)) < 1e-8)
    drive(car, 1, 'ArrowDown')
    assert.equal(car.speed, 0)
    drive(car, 0.1)
    drive(car, 0.5, 'KeyS')
    assert(car.speed < 0)
    drive(car, 0.5, 'Space')
    assert.equal(Math.abs(car.speed), 0)
  }
})
test('handbrake slip and manual recovery keep progress', () => {
  const car = new Drive()
  drive(car, 1.6, 'KeyW')
  drive(car, 0.25, 'KeyD', 'Space')
  assert(car.slip > 0 && car.brake)
  const { d, odometer } = car
  car.recover()
  assert.equal(car.speed, 0)
  assert.equal(car.d, d)
  assert.equal(car.odometer, odometer)
  assert.equal(car.yaw, frame(d).yaw)
})
test('all asphalt joins and the shoreline meet at the loop seam', () => {
  const m = materials()
  let last = road(segments - 1, m)
  for (let i = 0; i < segments; i++) {
    const next = road(i, m)
    const a = last.children[0].geometry.attributes.position,
      b = next.children[0].geometry.attributes.position
    for (let j = 0; j < 11; j++)
      assert(
        new T.Vector3()
          .fromBufferAttribute(a, a.count - 11 + j)
          .distanceTo(new T.Vector3().fromBufferAttribute(b, j)) < 0.001,
      )
    last = next
  }
  for (const x of [-10, -6, 5, 15, 40]) assert(Math.abs(land(0, x, 3) - land(length, x, 3)) < 0.0001)
  assert(frame(0).p.distanceTo(frame(length).p) < 1e-6)
  assert(frame(-0.01).f.angleTo(frame(0.01).f) < 0.001)
})
test('two laps using simulated manual key presses, streamed scenery and chase view', () => {
  const scene = new T.Scene(),
    world = new World(scene, materials())
  const d = new Drive(),
    chase = new Chase(),
    keys = new Set(['KeyW'])
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillRect() {},
        fillText() {},
        createRadialGradient() {
          return { addColorStop() {} }
        },
      }),
    }),
  }
  const car = supercar()
  car.traverse((mesh) => {
    if (mesh.geometry)
      for (const a of Object.values(mesh.geometry.attributes)) assert(a.array.every(Number.isFinite))
  })
  let prev = null,
    min = 100,
    max = -100,
    turns = [0, 0],
    count = 0
  while (d.d < 2 * length + 100) {
    // Test-only driver supplies the same discrete input as the keyboard.
    keys.clear()
    if (d.speed < 23) keys.add('KeyW')
    const target = frame(d.d + 9).p.sub(frame(d.d).point(d.lateral))
    const error = angle(Math.atan2(-target.x, -target.z) - d.yaw)
    if (Math.abs(error) > 0.012) keys.add(error > 0 ? 'KeyA' : 'KeyD')
    d.step(1 / 60, keys)
    assert(!d.contact)
    const f = d.pose(car)
    chase.update(1 / 60, d, car, f)
    world.update(d.d, chase.camera)
    assert.equal(world.active.size, 13)
    const carToCamera = chase.camera.position.clone().sub(car.position)
    assert(carToCamera.dot(f.f) < -6)
    assert.equal(car.rotation.y, d.yaw)
    for (const wheel of car.userData.wheels)
      assert.equal(wheel.rotation.y, wheel.position.z < 0 ? d.wheelAngle : 0)
    if (prev) {
      const angleDiff = angle(f.yaw - prev.yaw)
      assert(Math.abs(angleDiff) < 0.05)
      if (Math.abs(angleDiff) > 0.003) turns[angleDiff > 0 ? 1 : 0]++
      assert(f.p.distanceTo(prev.p) < 1.3)
    }
    prev = f
    min = Math.min(min, f.p.y)
    max = Math.max(max, f.p.y)
    assert(++count < 135000)
  }
  assert(max - min > 6 && turns.every((n) => n > 250))
  assert(car.userData.wheels.every((o) => o.children[0].rotation.x < -100000))
  assert.equal(Math.floor(d.d / length), 2)
})
test('pointer capture, 360° orbit, automatic return, key release, pause and resume', () => {
  const node = () => ({
    events: {},
    style: {},
    addEventListener(k, fn) {
      this.events[k] = fn
    },
    focus() {},
    blur() {},
    setPointerCapture() {},
    hasPointerCapture() {
      return true
    },
    releasePointerCapture() {},
  })
  globalThis.window = node()
  globalThis.innerWidth = 1200
  const elements = {}
  globalThis.document = { ...node(), getElementById: (id) => (elements[id] ??= node()) }
  const canvas = node(),
    chase = new Chase(),
    driver = new Drive(),
    ui = controls(canvas, chase, driver)
  const pointer = (clientX) => ({ clientX, clientY: 200, button: 0, pointerId: 1 })
  const f = frame(0),
    car = { position: f.p }
  chase.update(0.016, driver, car, f)
  const start = chase.camera.position.clone()
  canvas.events.pointerdown(pointer(100))
  canvas.events.pointermove(pointer(388))
  chase.update(0.016, driver, car, f)
  assert(chase.camera.position.clone().sub(f.p).dot(f.f) > 6)
  canvas.events.pointermove(pointer(676))
  chase.update(0.016, driver, car, f)
  assert(chase.camera.position.distanceTo(start) < 0.01)
  canvas.events.pointermove(pointer(222))
  canvas.events.pointerup(pointer(222))
  for (let i = 0; i < 150; i++) chase.update(1 / 60, driver, car, f)
  assert(chase.camera.position.distanceTo(start) < 0.01)
  driver.speed = 17
  window.events.keydown({ code: 'KeyR' })
  assert.equal(driver.speed, 0)
  window.events.keydown({ code: 'KeyW', preventDefault() {} })
  assert(ui.keys.has('KeyW'))
  window.events.keydown({ code: 'Escape' })
  assert(ui.paused && !ui.keys.size)
  elements.resume.onclick()
  assert(!ui.paused)
  elements.pause.onclick()
  window.events.keydown({ code: 'Escape' })
  assert(!ui.paused)
  driver.d = length + 2
  driver.odometer = driver.d
  driver.speed = 25
  ui.update(driver)
  assert.equal(elements.speed.textContent, '90')
  assert.equal(elements.distance.textContent, '24.37')
  assert.equal(elements.lap.textContent, '02')
})
