import { finishMessage } from '../src/ui.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { configure, finish, frame, ramps, breakers, laneCenters, edge, rampRun as run } from '../src/road.js'
import { Race, collide } from '../src/race.js'
import { Drive, TOP_SPEED, Chase } from '../src/drive.js'

const dt = 1 / 120,
  coast = new Set(),
  boost = new Set(['KeyW', 'ShiftLeft'])
test('seed reproduces course and ramps, with room for landings', () => {
  const layout = (value) => {
    configure(value)
    assert.equal(finish, 6000)
    for (const list of [ramps, breakers]) {
      assert(list.filter((f) => f.d >= 4000).length > list.filter((f) => f.d < 2000).length)
      assert(list.every((f) => f.d > 0 && f.d < finish))
    }
    for (const z of breakers) {
      assert(z.lanes.length >= 1 && z.lanes.length <= 4)
      assert.equal(new Set(z.lanes).size, z.lanes.length)
      assert(z.lanes.every((x) => laneCenters.includes(x)))
      assert(ramps.every((r) => r.d - z.d >= 65 || z.d - r.d >= 155))
    }
    return [finish, frame(1000).p, ramps, breakers]
  }
  const a = layout('lakeside')
  assert.notDeepEqual(a, layout('hill'))
  assert.deepEqual(a, layout('lakeside'))
  configure('verde')
})
for (const count of [2, 8]) {
  test(count + ' opponents stay on grid until GO and cannot be driven through at boost speed', () => {
    const race = new Race(count),
      [p, b] = race.cars
    assert.equal(race.cars.length, count + 1)
    for (let i = 0; i < 350; i++) race.step(dt, boost)
    assert.equal(p.speed, 0)
    assert.equal(b.d, 8)
    race.time = 0
    p.lateral = b.lateral
    p.speed = 85
    let peak = 0
    for (let i = 0; i < 60; i++) {
      race.step(dt, boost)
      peak = Math.max(peak, b.speed)
      // The AI can steer sideways out of a chain collision.
      assert(b.d > p.d)
      assert(!collide({ ...p }, { ...b }))
      if (Math.abs(p.lateral - b.lateral) < 1) assert(b.d - p.d > 4.7)
    }
    assert(peak > 30 && p.speed < 70)
    if (count === 8) assert(race.cars[7].speed > 15) // impact propagates through three rows
  })
  test(count + ' opponents resolve side impacts and AI contact', () => {
    const race = new Race(count),
      [p, a, b] = race.cars
    for (const [left, right] of [
      [p, a],
      [a, b],
    ]) {
      Object.assign(left, { d: 0, lateral: 0, yaw: frame(0).yaw - 0.1, speed: 40, push: 0 })
      Object.assign(right, { d: 0, lateral: 2.1, yaw: frame(0).yaw, speed: 40, push: 0 })
      assert(collide(left, right))
      assert(right.lateral - left.lateral > 2.3 && right.push > 0 && left.push < 0)
      assert(!collide(left, right))
    }
  })
}
test('boost exceeds normal speed, drains, and recovers without a speed reset', () => {
  const c = new Drive()
  c.speed = TOP_SPEED
  for (let i = 0; i < 480; i++) {
    c.d = 0
    c.lateral = 0
    c.step(dt, boost)
  }
  assert(c.speed > 80 && c.boost < 0.001)
  c.step(dt, coast)
  assert(c.speed > 80 && c.boost > 0)
})
test('ramp launches the car then returns it to the road', () => {
  const race = new Race(2),
    p = race.player,
    r = ramps[0]
  race.time = 0
  Object.assign(p, { d: r.d, lateral: r.x, yaw: frame(r.d).yaw, speed: 48 })
  let peak = 0
  for (let i = 0; i < 240; i++) {
    race.step(dt, coast)
    if (p.d > r.d + run) peak = Math.max(peak, p.height)
  }
  assert(peak > 3 && p.height === 0)
})
test('full AI field reaches finish and crossing times stay in order', () => {
  const race = new Race(8),
    p = race.player
  race.time = 0
  for (let i = 0; i < 120000 && race.cars.some((c) => c !== p && c.result == null); i++) race.step(dt, coast)
  assert(race.cars.slice(1).every((c) => c.result > 0))
  Object.assign(p, { d: finish - 0.1, speed: 35, yaw: frame(finish).yaw })
  race.step(dt, coast)
  assert(p.result > 0)
  assert.equal(race.standings.at(-1), p)
  const times = race.standings.map((c) => c.result)
  assert.deepEqual(
    times,
    [...times].sort((a, b) => a - b),
  )
})

test('outer ramp lanes have landing clearance at full boost', () => {
  for (const r of ramps) {
    const lip = frame(r.d + run)
    for (const t of [30, 60, 90, 125]) {
      const road = frame(r.d + run + t)
      const position = lip.point(r.x).addScaledVector(lip.f, t)
      assert(Math.abs(position.sub(road.p).dot(road.right)) < edge - 1.2)
    }
  }
})

test('only vertical clearance allows a car to pass overhead', () => {
  const [a, b] = new Race(2).cars
  Object.assign(a, { d: b.d, lateral: b.lateral, height: 2.2 })
  assert.equal(collide(a, b), false)
  a.height = 1
  assert.equal(collide(a, b), true)
})

test('ramp boost triggers only at the forward lip, independently of Shift', () => {
  const r = ramps[0],
    lip = r.d + run
  for (const sideExit of [false, true]) {
    const race = new Race(2),
      p = race.player
    race.time = 0
    Object.assign(p, { d: lip - 0.6, lateral: r.x, yaw: frame(lip).yaw, speed: 48, boost: 0 })
    race.step(dt, coast)
    assert(p.onRamp && !p.rampBoost && p.speed <= 48)
    if (sideExit) p.lateral += 4
    race.step(dt, coast)
    assert.equal(p.rampBoost > 0, !sideExit)
    assert.equal(p.speed > 65, !sideExit)
    assert(p.boost < 0.01)
    for (let i = 0; i < 150; i++) race.step(dt, coast)
    assert.equal(p.rampBoost, 0)
  }
})

test('red lanes slow both drivers once while clear lanes and jumps are unaffected', () => {
  const z = breakers[0]
  const free = laneCenters.find((x) => !z.lanes.includes(x))
  for (const ai of [false, true])
    for (const [x, height, slow] of [
      [z.lanes[0], 0, true],
      [free, 0, false],
      [z.lanes[0], 2, false],
    ]) {
      const race = new Race(2, 'Impossible'),
        c = race.cars[Number(ai)]
      race.time = 0
      Object.assign(c, { d: z.d - 0.1, lateral: x, lane: x, yaw: frame(z.d).yaw, speed: 50, height })
      race.step(dt, coast)
      assert.equal(c.speed < 30, slow)
      for (let i = 0; i < 5; i++) race.step(dt, coast)
      assert(c.speed > 26)
    }
})

test('the first finisher gets faster with each difficulty on the same course', () => {
  let previous = Infinity
  for (const mode of ['Easy', 'Medium', 'Hard', 'Impossible']) {
    const race = new Race(2, mode)
    for (let i = 0; i < 50000 && !race.cars.some((c) => c.result); i++) race.step(dt, coast)
    const winner = race.standings[0]
    assert(winner.result > 0 && winner.result < previous, mode)
    previous = winner.result
  }
})

test('replaying each AI driver’s inputs as the player gives identical physics', () => {
  for (const mode of ['Easy', 'Medium', 'Hard', 'Impossible']) {
    const ai = new Race(2, mode),
      manual = new Race(0, mode)
    const bot = ai.cars[1],
      p = manual.player
    // Run the two cars separately so collisions cannot influence the replay.
    ai.cars = [bot]
    ai.time = manual.time = 0
    Object.assign(p, { d: bot.d, lateral: bot.lateral, yaw: bot.yaw })
    const fields = [
      'd',
      'lateral',
      'speed',
      'yaw',
      'steer',
      'brake',
      'boost',
      'boosting',
      'height',
      'rampBoost',
      'slow',
      'contact',
    ]
    const used = new Set()
    for (let i = 0; i < 3600; i++) {
      ai.step(dt, coast)
      for (const key of bot.keys) used.add(key)
      manual.step(dt, bot.keys)
      for (const field of fields) assert.equal(bot[field], p[field], mode + ' ' + field)
    }
    assert(used.has('KeyW') && used.has('KeyD') && used.has('KeyA'))
    if (mode === 'Impossible') assert(used.has('ShiftLeft'))
  }
})

test('finish locks position and time without taking the wheel or stopping the field', () => {
  const race = new Race(2)
  race.time = 95
  const [p, a, b] = race.cars
  Object.assign(p, { d: finish - 0.1, speed: 45, yaw: frame(finish).yaw })
  Object.assign(a, { d: finish + 3, lateral: -6, result: 94, yaw: frame(finish + 3).yaw })
  Object.assign(b, { d: finish - 5, lateral: 6, speed: 50, yaw: frame(finish - 5).yaw })
  race.step(dt, coast)
  const time = p.result
  assert(time > 95 && time < 95 + dt)
  const yaw = p.yaw
  for (let i = 0; i < 30; i++) race.step(dt, new Set(['KeyD', 'KeyS']))
  assert(p.yaw < yaw && p.speed < 45)
  assert(b.result > time)
  assert.equal(race.standings.indexOf(p), 1)
  race.recover()
  assert.equal(p.speed, 0)
  p.d = finish + 165
  p.yaw = frame(p.d).yaw
  for (let i = 0; i < 100; i++) race.step(dt, boost)
  assert(p.d > finish + 170 && p.boost < 1)
  assert.equal(p.result, time)
  assert.equal(race.standings.indexOf(p), 1)
})

test('finish messages cover every grid position', () => {
  assert.deepEqual(
    Array.from({ length: 9 }, (_, i) => finishMessage(i + 1)),
    [
      'You win!',
      'You were 2nd!',
      'You were 3rd!',
      'You were 4th!',
      'You were 5th!',
      'You were 6th!',
      'You were 7th!',
      'You were 8th!',
      'You were 9th!',
    ],
  )
})

test('helicopter camera follows the car over five unpaused seconds and can return', () => {
  const chase = new Chase(),
    p = new Drive(),
    f = frame(finish),
    car = { position: f.p.clone() }
  p.yaw = f.yaw
  chase.update(0, p, car, f)
  const start = chase.camera.position.clone()
  chase.overhead = true
  chase.update(0, p, car, f)
  assert(chase.camera.position.distanceTo(start) < 1e-8)
  for (let i = 1; i <= 50; i++) {
    car.position.addScaledVector(f.f, 4)
    chase.update(0.1, p, car, f)
    if (i === 25) {
      assert(Math.abs(chase.pan - 0.5) < 1e-6)
      const before = chase.camera.position.clone()
      chase.update(0, p, car, f)
      assert(chase.camera.position.distanceTo(before) < 1e-8)
    }
    if (i < 50) assert(chase.pan < 1)
  }
  assert.equal(chase.pan, 1)
  assert(Math.abs(chase.camera.position.y - car.position.y - 39) < 1e-6)
  assert(chase.camera.getWorldDirection(f.f.clone()).y < -0.99)
  chase.overhead = false
  chase.update(0.1, p, car, f, 1.5)
  assert.equal(chase.pan, 0)
  assert(chase.camera.position.y - car.position.y < 4)
})
