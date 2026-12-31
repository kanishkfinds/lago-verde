import { MathUtils, Vector3 } from 'three'
import { Drive, angle, BOOST_SPEED } from './drive.js'
import {
  edge,
  breakers,
  breakerRun,
  laneCenters,
  seed,
  finish,
  frame,
  ramps,
  rampRun as run,
  rampRise as rise,
  rampHalfWidth as halfWidth,
} from './road.js'
const { clamp, damp } = MathUtils
const names = ['Luna', 'Enzo', 'Kai', 'Alba', 'Nico', 'Mira', 'Teo', 'Iris']
export const colors = [0xe8402d, 0x1889ee, 0xffb618, 0x21b781, 0x9655da, 0xff6685, 0x263640, 0xf67922]

const profiles = {
  Easy: { reaction: 0.16, confidence: 0.19, look: 60, jumps: false, useBoost: false },
  Medium: { reaction: 0.1, confidence: 0.31, look: 80, jumps: false, useBoost: false },
  Hard: { reaction: 0.06, confidence: 0.44, look: 120, jumps: true, useBoost: true },
  Impossible: { reaction: 0.025, confidence: 0.55, look: 180, jumps: true, useBoost: true },
}

function obstacles(c, dt) {
  c.rampBoost = Math.max(0, c.rampBoost - dt)
  c.slow = Math.max(0, c.slow - dt)
  jump(c, dt)
  const zone = breakers.find((z) => c.d >= z.d && c.d < z.d + breakerRun)
  // Apply one hit per crossing, including drivers changing lanes inside a zone.
  if (!zone) c.hit = null
  else if (c.hit !== zone && c.height < 0.1 && zone.lanes.some((x) => Math.abs(c.lateral - x) < 2.85)) {
    c.hit = zone
    c.speed *= 0.56
    c.slow = 1
    c.rampBoost = 0
  }
}

function jump(c, dt) {
  const ramp = ramps.find((r) => c.d >= r.d && c.d < r.d + run && Math.abs(c.lateral - r.x) < halfWidth)
  const ground = ramp ? (rise * (c.d - ramp.d)) / run : 0
  const lip = c.onRamp && c.onRamp.d + run
  if (
    c.onRamp &&
    c.previous < lip &&
    c.d >= lip &&
    Math.abs(c.lateral - c.onRamp.x) < halfWidth &&
    c.speed > 0
  ) {
    c.vertical = Math.min(c.speed > 94 ? 6.2 : 7.8, (c.speed * rise) / run)
    c.speed = Math.min(BOOST_SPEED + 18, c.speed + 18)
    c.rampBoost = 1.15
  }
  c.vertical -= 18 * dt
  c.height += c.vertical * dt
  c.onRamp = false
  if (c.height <= ground || (ramp && c.vertical <= 0 && c.height - ground < 0.02)) {
    c.height = ground
    c.vertical = 0
    c.onRamp = ramp
  }
  c.rampPitch = damp(
    c.rampPitch,
    c.onRamp ? Math.atan(rise / run) : clamp(c.vertical / 55, -0.15, 0.15),
    14,
    dt,
  )
  if (c.height > 0) c.tireLoad = 0
}

function bounds(c) {
  const road = frame(c.d)
  const right = new Vector3(Math.cos(c.yaw), 0, -Math.sin(c.yaw))
  const forward = new Vector3(right.z, 0, -right.x)
  const extent = (n) => 1.12 * Math.abs(n.dot(right)) + 2.43 * Math.abs(n.dot(forward))
  return { road, right, forward, extent, p: road.point(c.lateral, c.height) }
}

// Separating axes of both oriented chassis. Resolve along the shallowest
// overlap, then transfer closing velocity along that same normal.
export function collide(a, b) {
  if (Math.abs(a.d - b.d) > 9 || Math.abs(a.lateral - b.lateral) > 6) return false
  const A = bounds(a),
    B = bounds(b),
    delta = B.p.sub(A.p)
  if (Math.abs(delta.y) > 1.42) return false
  let depth = Infinity,
    normal
  for (const n of [A.forward, A.right, B.forward, B.right]) {
    const gap = delta.dot(n)
    const overlap = A.extent(n) + B.extent(n) - Math.abs(gap)
    if (overlap <= 0) return false
    if (overlap < depth) {
      depth = overlap
      normal = n.clone().multiplyScalar(gap < 0 ? -1 : 1)
    }
  }
  const velocity = (c, o) => c.speed * o.forward.dot(normal) + c.push * o.road.right.dot(normal)
  const impulse = Math.max(0, velocity(a, A) - velocity(b, B)) * 0.58
  for (const [c, o, sign] of [
    [a, A, -1],
    [b, B, 1],
  ]) {
    const side = normal.dot(o.road.right) * sign
    const limit = edge - o.extent(o.road.right)
    c.d += normal.dot(o.road.f) * sign * (depth + 0.002) * 0.5
    c.lateral = clamp(c.lateral + side * (depth + 0.002) * 0.5, -limit, limit)
    c.speed = clamp(c.speed + impulse * sign * normal.dot(o.forward), -7, BOOST_SPEED + 18)
    c.push = clamp(c.push + impulse * side, -9, 9)
  }
  return true
}

// AI controls are keyboard requests. Only Drive.step moves the car.
function botKeys(c, cars, dt) {
  const { skill, keys } = c
  c.think -= dt
  if (c.think > 0) return keys
  c.think = skill.reaction
  keys.clear()
  const f = frame(c.d)
  const zone = breakers.find((z) => z.d + breakerRun + 3 > c.d && z.d - c.d < skill.look)
  const safe = (x) => !zone || zone.lanes.every((l) => Math.abs(l - x) > 2.85)
  const traffic = cars.filter((b) => b !== c && b.d - c.d > -12 && b.d - c.d < 42)
  const occupied = (x) => traffic.some((b) => Math.abs(b.lateral - x) < 2.9)
  const blocker = traffic
    .filter((b) => b.d > c.d && Math.abs(b.lateral - c.lateral) < 2.6)
    .sort((a, b) => a.d - b.d)[0]
  const passing = blocker && blocker.speed < c.speed + 1 && blocker.d - c.d < skill.look * 0.25
  const ramp = ramps.find((r) => r.d + run > c.d && r.d - c.d < skill.look)
  if ((zone && (!safe(c.lane) || c.plan !== zone)) || (passing && occupied(c.lane))) {
    const score = (x) => Math.abs(x - c.lateral) + (occupied(x) ? 16 : 0)
    c.lane = laneCenters.filter(safe).sort((a, b) => score(a) - score(b))[0]
    c.plan = zone
  } else if (!zone && ramp && skill.jumps && !occupied(ramp.x)) {
    c.lane = ramp.x
  } else if (skill === profiles.Impossible && !zone && !ramp && !passing) {
    // Set up for the apex early while leaving room for traffic.
    const bend = angle(frame(c.d + 55).yaw - f.yaw)
    const inside = clamp(-bend * 21, -5, 5)
    if (!occupied(inside)) c.lane = inside
  } else if (!zone && !ramp && !passing && Math.abs(c.lane) > 7 && !occupied(c.lane * 0.6)) {
    c.lane *= 0.6
  }

  // Aim through a point ahead on the chosen lane, allowing for the time
  // the steering rack takes to straighten after a key is released.
  const aim = frame(c.d + Math.max(9, c.speed * 0.44))
    .point(c.lane)
    .sub(f.point(c.lateral))
  const error = angle(Math.atan2(-aim.x, -aim.z) - c.yaw) + c.steer * 0.036
  if (Math.abs(error) > 0.009) keys.add(error > 0 ? 'KeyA' : 'KeyD')

  // Estimate a braking point from the bends ahead. Cautious drivers
  // lift earlier and leave more room when following other cars.
  let previous = f,
    target = Infinity
  for (let d = 20; d <= skill.look; d += 20) {
    const next = frame(c.d + d)
    const turn = Math.abs(angle(next.yaw - previous.yaw))
    const corner = skill.confidence / (turn / 20 + 0.001)
    target = Math.min(target, Math.sqrt(corner ** 2 + 2 * 11 * (d - 20)))
    previous = next
  }
  if (skill === profiles.Easy && Math.sin(c.d / 48 + c.phase) > 0.7) target *= 0.65
  if (passing && blocker.d - c.d < 10) target = Math.min(target, Math.max(5, blocker.speed - 1))
  if (c.speed > target + 3) keys.add('KeyS')
  else if (c.speed < target || c.speed < 8) keys.add('KeyW')

  if (c.boost < 0.02) c.recharging = true
  if (c.boost > 0.55) c.recharging = false
  if (
    skill.useBoost &&
    keys.has('KeyW') &&
    !c.recharging &&
    !c.rampBoost &&
    !passing &&
    (!zone || safe(c.lateral)) &&
    Math.abs(error) < 0.14 &&
    target > c.speed + 5 &&
    (skill === profiles.Impossible || c.speed > 35)
  ) {
    keys.add('ShiftLeft')
  }
  return keys
}
export class Race {
  time = -3
  constructor(count, difficulty = 'Medium') {
    this.difficulty = difficulty
    const skill = profiles[difficulty]
    this.cars = Array.from({ length: count + 1 }, (_, i) => {
      const d = i ? 8 + 8 * Math.floor((i - 1) / 3) : 0
      const lane = i ? [-5, 5, 0][(i - 1) % 3] : 0
      return Object.assign(new Drive(), {
        d,
        lateral: lane,
        lane,
        yaw: frame(d).yaw,
        name: i ? names[i - 1] : 'You',
        skill,
        phase: (seed % 541) + i * 13,
        keys: new Set(),
        think: 0,
        stuck: 0,
        push: 0,
        vertical: 0,
      })
    })
    this.player = this.cars[0]
  }
  recover(p = this.player) {
    if (this.time < 0 || p.result != null) return
    const lane = [0, -4, 4, -8, 8, -12, 12].find((x) =>
      this.cars.every((b) => b === p || Math.abs(b.d - p.d) > 7 || Math.abs(b.lateral - x) > 4),
    )
    if (lane === undefined) return
    const boost = p.boost
    p.recover()
    Object.assign(p, { boost, lateral: lane, push: 0, vertical: 0, onRamp: false, stuck: 0, lane, think: 0 })
  }
  get standings() {
    return [...this.cars].sort((a, b) => (a.result ?? Infinity) - (b.result ?? Infinity) || b.d - a.d)
  }
  step(dt, keys) {
    this.time += dt
    if (this.time < 0) return
    for (const c of this.cars) {
      c.previous = c.d
      if (c.result != null && c.d > finish + 160) continue
      const manual = c === this.player && c.result == null
      if (!manual) {
        c.stuck = c.speed < 2 && this.time > 2 ? c.stuck + dt : 0
        if (c.stuck > 1.5) this.recover(c)
      }
      c.step(dt, manual ? keys : botKeys(c, this.cars, dt))
      if (c.d < -35) {
        c.d = -35
        c.speed = 0
      }
      if (c.push) {
        const relative = c.yaw - frame(c.d).yaw
        const limit = edge - 1.08 * Math.abs(Math.cos(relative)) - 2.35 * Math.abs(Math.sin(relative))
        c.lateral = clamp(c.lateral + c.push * dt, -limit, limit)
        c.push *= Math.exp(-5 * dt)
        if (Math.abs(c.push) < 0.001) c.push = 0
      }
      obstacles(c, dt)
    }
    for (let pass = 0; pass < 6; pass++) {
      let hit = false
      for (let i = 1; i < this.cars.length; i++)
        for (let j = 0; j < i; j++) {
          const a = this.cars[i],
            b = this.cars[j]
          if (a.d < finish + 160 && b.d < finish + 160 && collide(a, b)) hit = true
        }
      if (!hit) break
    }
    for (const c of this.cars)
      if (c.result == null && c.d >= finish) {
        c.result = this.time - (dt * (c.d - finish)) / (c.d - c.previous)
        c.lane = c.lateral
      }
  }
}
