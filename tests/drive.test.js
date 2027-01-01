import { Race } from '../src/race.js'
import { motionBlur, windStrength } from '../src/effects.js'
import { tireTrails } from '../src/tires.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Drive, Chase, angle, TOP_SPEED } from '../src/drive.js'
import { frame, finish, length, size, segments, road } from '../src/road.js'
import { World, land } from '../src/terrain.js'
import { controls } from '../src/ui.js'
import { supercar } from '../src/car.js'
import { materials } from '../src/materials.js'
const drive = (state, seconds, ...keys) => {
  const held = new Set(keys)
  for (let i = 0; i < 120 * seconds; i++) state.step(1 / 120, held)
}
test('W alone travels straight through a bend and never turns the car', () => {
  const car = new Drive()
  car.d = 300
  const initial = (car.yaw = frame(car.d).yaw)
  const start = frame(car.d).point(car.lateral)
  drive(car, 2.4, 'KeyW')
  const displacement = frame(car.d).point(car.lateral).sub(start)
  assert(Math.abs(displacement.dot(frame(300).right)) < 0.001)
  assert(Math.abs(frame(car.d).yaw - initial) > 0.05)
  assert.equal(car.wheelAngle, 0)
  assert(Math.abs(angle(car.yaw - initial)) < 1e-9)
  drive(car, 6, 'KeyW')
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
    assert(++count < length * 6)
  }
  assert(max - min > 6 && turns.every((n) => n > 250))
  assert(car.userData.wheels.every((o) => o.children[0].rotation.x < -100000))
  assert.equal(Math.floor(d.d / length), 2)
})
test('click to lock, hands-free 360° orbit, unlock, pause and resume', () => {
  const node = () => ({
    events: {},
    style: {},
    addEventListener(k, fn) {
      this.events[k] = fn
    },
    focus() {},
    blur() {},
  })
  globalThis.window = node()
  globalThis.innerWidth = 1200
  const elements = {}
  globalThis.document = { ...node(), getElementById: (id) => (elements[id] ??= node()) }
  const canvas = node(),
    chase = new Chase(),
    race = new Race(2),
    driver = race.player,
    ui = controls(canvas, chase, race)
  race.time = 1
  const click = () => canvas.events.click({ button: 0 })
  const move = (movementX, movementY = 0) => document.events.mousemove({ movementX, movementY, buttons: 0 })
  const lock = (target) => {
    document.pointerLockElement = target
    document.events.pointerlockchange()
  }
  canvas.requestPointerLock = () => lock(canvas)
  document.exitPointerLock = () => lock(null)
  const f = frame(0),
    car = { position: f.p }
  chase.update(0.016, driver, car, f)
  const start = chase.camera.position.clone()
  canvas.events.click({ button: 2 })
  move(50)
  assert.equal(chase.orbit, 0)
  click()
  assert(chase.freeLook)
  move(550)
  for (let i = 0; i < 60; i++) chase.update(1 / 60, driver, car, f)
  assert(chase.camera.position.clone().sub(f.p).dot(f.f) > 6)
  move(550)
  chase.update(0.016, driver, car, f)
  assert(chase.camera.position.distanceTo(start) < 0.01)
  move(180, 100)
  assert.equal(chase.tilt, 0.3)
  click()
  assert(!chase.freeLook && document.pointerLockElement === null)
  const released = chase.orbit
  move(200)
  assert.equal(chase.orbit, released)
  for (let i = 0; i < 150; i++) chase.update(1 / 60, driver, car, f)
  assert(chase.camera.position.distanceTo(start) < 0.01)
  click()
  window.events.keydown({ code: 'Escape' })
  assert(!ui.paused && !chase.freeLook)
  click()
  lock(null)
  assert(!chase.freeLook)
  click()
  window.events.blur()
  assert(!chase.freeLook && ui.paused && !document.pointerLockElement)
  elements.resume.onclick()
  canvas.requestPointerLock = () => {
    throw new Error('denied')
  }
  click()
  assert(!chase.freeLook)
  assert.match(elements.guide.textContent, /Mouse lock unavailable/)
  canvas.requestPointerLock = () => lock(canvas)
  click()
  assert(chase.freeLook)
  click()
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
  driver.d = finish - 1240
  driver.odometer = driver.d
  driver.speed = 25
  ui.update(driver)
  assert.equal(elements.speed.textContent, '90')
  assert.equal(elements.distance.textContent, '1.24')
  assert.equal(elements.lap.textContent, '1/3')
})

test('scenery blur increases continuously to a 25% mix at maximum speed and stays capped during boost', () => {
  assert.equal(motionBlur(0), 0)
  for (let i = 1; i <= 237; i++) assert(motionBlur(i / 3.6) > motionBlur((i - 1) / 3.6))
  const car = new Drive()
  car.speed = TOP_SPEED - 0.0001
  drive(car, 0.05, 'KeyW')
  assert.equal(car.speed, TOP_SPEED)
  assert.equal(motionBlur(car.speed), 0.25)
  assert.equal(motionBlur(100), 0.25)
  assert.equal(motionBlur(TOP_SPEED, 0), 0)
  assert.equal(motionBlur(TOP_SPEED, 0.6), 0.6)
  assert.equal(motionBlur(100, 1), 1)
})

test('powered slides break rear grip in either direction, add drag and respond to countersteer', () => {
  for (const [steer, counter, sign] of [
    ['KeyD', 'KeyA', 1],
    ['ArrowLeft', 'ArrowRight', -1],
  ]) {
    const car = new Drive(),
      straight = new Drive()
    car.lateral = straight.lateral = 0
    car.speed = straight.speed = 25
    drive(car, 0.35, 'KeyW', steer, 'Space')
    drive(straight, 0.35, 'KeyW')
    assert(car.drift > 0.9 && sign * car.slip > 0.17 && car.tireLoad > 0.85)
    assert(car.speed < straight.speed && Math.abs(car.rearSpin) < Math.abs(car.spin) * 0.1)
    drive(car, 0.1, 'KeyW', steer)
    assert(car.drift > 0.8 && sign * car.slip > 0.24)
    const coasting = Object.assign(new Drive(), car),
      powered = Object.assign(new Drive(), car)
    drive(coasting, 0.2)
    drive(powered, 0.2, steer, 'KeyW')
    drive(car, 0.2, 'KeyW', counter)
    assert(Math.abs(car.slip) < Math.abs(coasting.slip))
    assert(Math.abs(coasting.slip) < Math.abs(powered.slip))
    drive(car, 0.1, 'KeyW', counter)
    assert(Math.abs(car.slip) < 0.06 && car.drift < 0.09)
    car.recover()
    assert.equal(car.tireLoad + car.slip + car.drift, 0)
  }
  const low = new Drive()
  low.speed = 4
  drive(low, 0.15, 'KeyW', 'KeyA', 'Space')
  assert.equal(low.drift, 0)
})

test('both back tires emit smoke, grit and bounded fading tracks, including across slow frames', () => {
  const scene = new T.Scene(),
    trails = tireTrails(scene),
    car = new T.Group()
  const spray = scene.children.find((o) => o.isPoints).geometry
  const tracks = scene.children.find((o) => o.isMesh).geometry
  const state = { speed: 28, tireLoad: 0, slip: 0.28, lateral: 0 }
  trails.update(0.05, car, state, 720)
  assert.equal(spray.drawRange.count, 0)
  state.tireLoad = 1
  for (let i = 0; i < 5; i++) {
    car.position.z -= 1.4
    trails.update(0.05, car, state, 720)
  }
  const count = spray.drawRange.count
  assert(count >= 100)
  const x = Array.from({ length: count }, (_, i) => spray.attributes.position.getX(i))
  assert(Math.min(...x) < -0.84 && Math.max(...x) > 0.84)
  const kinds = new Set(x.map((_, i) => spray.attributes.life.getZ(i)))
  assert(kinds.has(0) && kinds.has(2))
  assert.equal(tracks.drawRange.count, 48)
  for (let i = 0; i < 300; i++) {
    car.position.z -= 1.4
    trails.update(0.05, car, state, 720)
  }
  assert.equal(spray.drawRange.count, spray.attributes.position.count)
  assert.equal(tracks.drawRange.count, tracks.attributes.position.count)
  for (const g of [spray, tracks])
    for (const a of Object.values(g.attributes)) assert(a.array.every(Number.isFinite))
  state.tireLoad = 0
  for (let i = 0; i < 100; i++) trails.update(0.05, car, state, 720)
  assert.equal(spray.drawRange.count + tracks.drawRange.count, 0)
})

test('airflow builds at racing speed and peaks at top speed', () => {
  assert.equal(windStrength(-5), 0)
  assert.equal(windStrength(10), 0)
  assert(windStrength(40) > 0)
  assert(windStrength(TOP_SPEED) > windStrength(40))
  assert.equal(windStrength(TOP_SPEED), 1)
  assert.equal(windStrength(85), 1)
})
