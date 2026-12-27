import * as T from 'three'
import { frame, V } from './road.js'
const { clamp, damp } = T.MathUtils
export const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
export class Drive {
  d = 0
  odometer = 0
  speed = 0
  steer = 0
  lateral = -1.65
  // Yaw is an absolute world angle. Only the steering wheel can change it.
  yaw = frame(0).yaw
  wheelAngle = 0
  reversing = false
  brakeHeld = false
  contact = false
  recover() {
    const { d, odometer } = this
    Object.assign(this, new Drive(), { d, odometer, yaw: frame(d).yaw })
  }
  roll = 0
  pitch = 0
  spin = 0
  brake = false
  slip = 0
  step(dt, keys) {
    const input =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    const gas = keys.has('KeyW') || keys.has('ArrowUp'),
      hand = keys.has('Space')
    const brakeKey = keys.has('KeyS') || keys.has('ArrowDown')
    // Holding the brake to a stop stays stopped. Press again to back out.
    if (brakeKey && !this.brakeHeld && this.speed <= 0.01) this.reversing = true
    if (!brakeKey || gas || hand) this.reversing = false
    this.brakeHeld = brakeKey
    this.brake = hand || (brakeKey && !this.reversing) || (gas && this.speed < 0)
    const speed = Math.abs(this.speed)
    const drag = 0.7 + 0.00135 * speed ** 2 + Math.max(0, Math.abs(this.lateral) - 3.15) * 3.6
    const throttle = gas ? 8.4 - speed * 0.028 : this.reversing ? -4.7 : 0
    if (this.brake || !throttle) {
      this.speed =
        Math.sign(this.speed) * Math.max(0, speed - dt * (drag + (hand ? 14 : this.brake ? 10.8 : 0)))
    } else {
      this.speed = clamp(this.speed + dt * (throttle - Math.sign(throttle) * drag), -7, 68)
    }
    this.steer = damp(this.steer, input, input === 0 ? 16 : this.steer * input < 0 ? 13 : 7.8, dt)
    if (Math.abs(this.steer) < 0.0001) this.steer = 0
    // Bicycle steering with a progressive keyboard rack. Smaller angles at
    // speed keep short taps useful without changing the driver's chosen yaw.
    const lock = Math.atan((2.88 * (0.38 + 0.62 / (1 + speed / 15))) / (speed + 3.5))
    this.wheelAngle = this.steer ? -this.steer * lock : 0
    this.slip = damp(this.slip, hand ? this.steer * Math.min(0.28, speed * 0.014) : 0, 5, dt)
    // A stopped car against the boundary must not creep with throttle held.
    const pushing = this.speed * this.lateral * Math.sin(frame(this.d).yaw - this.yaw) > 0
    if (this.contact && !speed && pushing && !input) this.speed = 0
    const travel = this.speed * dt
    const turn = ((travel * Math.tan(this.wheelAngle)) / 2.88) * (hand ? 1.48 : 1)
    if (travel !== 0) {
      const direction = this.yaw + turn * 0.5 + this.slip
      this.yaw = angle(this.yaw + turn)
      // Advance freely in world XZ. The nearest spline station supplies only
      // ground height, scenery, lap progress and shoulder collision geometry.
      const start = frame(this.d)
      const position = start.point(this.lateral)
      position.x -= Math.sin(direction) * travel
      position.z -= Math.cos(direction) * travel
      let road = start
      for (let i = 0; i < 3; i++) {
        const offset = (position.x - road.p.x) * road.right.z - (position.z - road.p.z) * road.right.x
        if (Math.abs(offset) < 1e-7) break
        this.d += offset
        road = frame(this.d)
      }
      const x = position.sub(road.p).dot(road.right)
      const relative = this.yaw - road.yaw
      const footprint = 1.08 * Math.abs(Math.cos(relative)) + 2.35 * Math.abs(Math.sin(relative))
      this.lateral = clamp(x, -4.86 + footprint, 4.86 - footprint)
      this.contact = this.lateral !== x
      let actual = travel
      if (this.contact) {
        // Dissipate impact energy without aligning the car with the road.
        const outward = Math.abs(Math.sin(relative))
        actual *= Math.abs(Math.cos(relative))
        this.speed *= Math.exp(-dt * (3 + 40 * outward))
        if (Math.abs(this.speed) < 1 && outward > 0.08 && !input) this.speed = 0
      }
      this.odometer += Math.abs(actual)
      this.spin -= actual / 0.369
    }
    this.roll = damp(this.roll, this.steer * 0.035 * Math.min(1, speed / 15), 6, dt)
    const acc = (Math.abs(this.speed) - speed) / dt
    this.pitch = damp(this.pitch, clamp(acc * 0.002, -0.023, 0.012) * Math.min(1, speed), 6, dt)
  }
  pose(car) {
    const f = frame(this.d)
    car.position.copy(f.point(this.lateral))
    const grade = Math.asin(f.f.y),
      relative = this.yaw - f.yaw
    car.rotation.set(grade * Math.cos(relative), this.yaw, grade * Math.sin(relative), 'YXZ')
    const { body, wheels } = car.userData
    body.rotation.set(this.pitch, 0, this.roll)
    body.position.y = 0.008 * Math.sin(this.d * 0.66) * Math.min(Math.abs(this.speed) * 0.08, 1)
    for (const wheel of wheels) {
      wheel.rotation.y = wheel.position.z < 0 ? this.wheelAngle : 0
      wheel.children[0].rotation.x = this.spin
    }
    car.userData.lamp.color.setHex(this.brake ? 0xff532a : 0xff1930)
    return f
  }
}
export class Chase {
  camera = new T.PerspectiveCamera(49, 1, 0.09, 2300)
  orbit = 0
  tilt = 0
  dragging = false
  yaw = null
  pitch = 0
  pull = 0
  update(dt, state, car, f) {
    if (!this.dragging) {
      this.orbit = damp(angle(this.orbit), 0, 5, dt)
      this.tilt = damp(this.tilt, 0, 5, dt)
    }
    const desired = state.yaw
    const slope = f.f.y * Math.cos(desired - f.yaw)
    if (this.yaw === null) {
      this.yaw = desired
      this.pitch = slope
    }
    this.yaw += angle(desired - this.yaw) * (1 - Math.exp(-6 * dt))
    this.pitch = damp(this.pitch, slope, 6, dt)
    this.pull = damp(this.pull, state.speed * 0.012 + state.pitch * 8, 4, dt)
    const a = this.yaw + this.orbit
    // Lift the orbit where it crosses the uphill verge, keeping the same target.
    const side = state.lateral + Math.sin(a - f.yaw) * (7.1 + this.pull)
    const lift = T.MathUtils.smoothstep(side, 4.6, 10.5) * 0.5
    const elevation = Math.max(this.tilt, lift - 0.155)
    const dist = (7.1 + this.pull) * Math.cos(elevation)
    const back = new V(Math.sin(a), 0, Math.cos(a)),
      p = car.position
    this.camera.position.copy(p).addScaledVector(back, dist)
    this.camera.position.y += 2.34 + Math.sin(elevation) * 6.3 - this.pitch * dist * Math.cos(this.orbit)
    const focus = p.clone().addScaledVector(back, -2.65)
    focus.y += 0.53 + this.pitch * 2.65 * Math.cos(this.orbit) - Math.sin(elevation) * 2.65
    this.camera.lookAt(focus)
  }
}
