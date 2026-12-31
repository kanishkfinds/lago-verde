import * as T from 'three'
import { edge, extra, frame, V } from './road.js'
const { clamp, damp } = T.MathUtils
export const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
// The engine balances drag at 237 km/h. Use the same limit for the HUD and shutter.
export const TOP_SPEED = 237 / 3.6
export const BOOST_SPEED = 85
export class Drive {
  height = 0
  rampPitch = 0
  rampBoost = 0
  slow = 0
  boost = 1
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
  drift = 0
  rearSpin = 0
  tireLoad = 0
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
    const forward = T.MathUtils.smoothstep(this.speed, 5, 14)
    const counter = input * this.slip < -0.015
    const initiate = hand && input !== 0 && !brakeKey && !counter
    // A handbrake tap breaks rear traction. Power sustains the slide, while
    // lifting or steering into the skid restores grip more quickly.
    const sustain = gas && input * this.slip > 0.05 && !brakeKey && !hand
    const loss = initiate ? forward : sustain ? 0.87 * forward * this.drift : 0
    this.drift = damp(this.drift, loss, initiate ? 10 : counter ? 9 : sustain ? 3 : 3.6, dt)
    if (this.drift < 0.001 || this.speed <= 2) this.drift = 0
    const slideDrag = Math.abs(Math.sin(this.slip)) * (4 + speed * 0.24)
    const drag =
      0.7 + 0.00135 * speed ** 2 + Math.max(0, Math.abs(this.lateral) - extra - 3.15) * 3.6 + slideDrag
    const held = keys.has('ShiftLeft') || keys.has('ShiftRight')
    this.boosting = held && gas && !this.brake && this.speed >= 0 && this.boost > 0
    this.boost = clamp(this.boost + dt * (this.boosting ? -0.25 : held && gas ? 0 : 0.09), 0, 1)
    const throttle = gas ? (this.boosting ? 19 : 8.4) - speed * 0.028 : this.reversing ? -4.7 : 0
    const poweredSlide = hand && gas && this.drift > 0 && !brakeKey && this.speed > 0
    if (this.brake || !throttle) {
      const braking = hand ? 14 - (poweredSlide ? 12 : 5) * this.drift : this.brake ? 10.8 : 0
      this.speed = Math.sign(this.speed) * Math.max(0, speed - dt * (drag + braking))
    } else {
      this.speed = clamp(
        this.speed + dt * (throttle - Math.sign(throttle) * drag),
        -7,
        Math.max(this.boosting ? BOOST_SPEED : TOP_SPEED, speed - dt * (this.rampBoost ? 0 : 5)),
      )
    }
    this.steer = damp(this.steer, input, input === 0 ? 16 : this.steer * input < 0 ? 13 : 7.8, dt)
    if (Math.abs(this.steer) < 0.0001) this.steer = 0
    // Bicycle steering with a progressive keyboard rack. Smaller angles at
    // speed keep short taps useful without changing the driver's chosen yaw.
    const lock = Math.atan((2.88 * (0.38 + 0.62 / (1 + speed / 15))) / (speed + 3.5))
    this.wheelAngle = this.steer ? -this.steer * lock : 0
    // A stopped car against the boundary must not creep with throttle held.
    const pushing =
      this.contact && this.speed * this.lateral * Math.sin(frame(this.d).yaw - this.yaw - this.slip) > 0
    if (this.contact && !speed && pushing && !input) this.speed = 0
    const travel = this.speed * dt
    // The body yaws ahead of its velocity vector on loose rear tires. The
    // momentum angle lags steering and decays with the available lateral grip.
    const baseTurn = (travel * Math.tan(this.wheelAngle)) / 2.88
    let turn = baseTurn * (1 + this.drift * (counter ? 0.45 : 1.75))
    const oldSlip = this.slip
    const grip = 8.5 - 7.45 * this.drift + (counter ? 2 : 0)
    this.slip = clamp((oldSlip - turn * this.drift) * Math.exp(-grip * dt), -0.57, 0.57)
    if (Math.abs(this.slip) < 0.0001 || speed < 2) this.slip = 0
    // As grip returns, the rear catches up with the direction of travel.
    if (Math.abs(this.slip) < Math.abs(oldSlip) && speed > 2) {
      turn += (oldSlip - this.slip) * (counter ? 0.76 : 0.46)
    }
    if (travel !== 0) {
      const direction = this.yaw + (turn + oldSlip + this.slip) * 0.5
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
      this.lateral = clamp(x, -edge + footprint, edge - footprint)
      this.contact = this.lateral !== x
      let actual = travel
      if (this.contact) {
        // Dissipate impact energy without aligning the car with the road.
        const outward = Math.abs(Math.sin(relative + this.slip))
        actual *= Math.abs(Math.cos(relative + this.slip))
        this.speed *= Math.exp(-dt * (3 + 40 * outward))
        if (Math.abs(this.speed) < 1 && outward > 0.08 && !input) this.speed = 0
      }
      this.odometer += Math.abs(actual)
      this.spin -= actual / 0.369
      const rearRate = hand ? 0.08 : 1 + (gas ? 0.6 * this.drift : 0)
      this.rearSpin -= (rearRate * actual) / 0.369
    }
    const scrub = Math.abs(this.speed * Math.sin(this.slip))
    const lockup = hand && this.speed > 0 ? 0.42 + 0.22 * this.drift : 0
    this.tireLoad = T.MathUtils.smoothstep(this.speed, 2, 10) * Math.min(1, lockup + scrub / 7)
    this.roll = damp(this.roll, (this.steer * 0.035 + this.slip * 0.058) * Math.min(1, speed / 15), 6, dt)
    const acc = (Math.abs(this.speed) - speed) / dt
    this.pitch = damp(this.pitch, clamp(acc * 0.002, -0.023, 0.012) * Math.min(1, speed), 6, dt)
  }
  pose(car) {
    const f = frame(this.d)
    car.position.copy(f.point(this.lateral))
    car.position.y += this.height
    car.userData.ao.visible = this.height < 0.08
    const grade = Math.asin(f.f.y) + this.rampPitch,
      relative = this.yaw - f.yaw
    car.rotation.set(grade * Math.cos(relative), this.yaw, grade * Math.sin(relative), 'YXZ')
    const { body, wheels } = car.userData
    body.rotation.set(this.pitch, 0, this.roll)
    body.position.y = 0.008 * Math.sin(this.d * 0.66) * Math.min(Math.abs(this.speed) * 0.08, 1)
    for (const wheel of wheels) {
      wheel.rotation.y = wheel.position.z < 0 ? this.wheelAngle : 0
      wheel.children[0].rotation.x = wheel.position.z < 0 ? this.spin : this.rearSpin
    }
    car.userData.lamp.color.setHex(this.brake ? 0xff532a : 0xff1930)
    return f
  }
}
export const FINISH_PAN_SECONDS = 5
export class Chase {
  camera = new T.PerspectiveCamera(49, 1, 0.09, 2300)
  orbit = 0
  tilt = 0
  freeLook = false
  lookMoved = false
  yaw = null
  pitch = 0
  pull = 0
  pan = 0
  overhead = false
  update(dt, state, car, f, elapsed = dt) {
    // Use unpaused wall time for the lift even on frames with capped physics.
    this.pan = clamp(this.pan + (this.overhead ? elapsed / FINISH_PAN_SECONDS : -elapsed / 1.5), 0, 1)
    if (this.pan > 1 - 1e-9) this.pan = 1
    const liftMix = T.MathUtils.smootherstep(this.pan, 0, 1)
    if (!this.freeLook) {
      this.orbit = damp(angle(this.orbit), 0, 5, dt)
      this.tilt = damp(this.tilt, 0, 5, dt)
    }
    const desired = state.yaw + state.slip * 0.72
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
    const lift = T.MathUtils.smoothstep(side - extra, 4.6, 10.5) * 0.5
    const elevation = Math.max(this.tilt, lift - 0.155)
    const dist = (7.1 + this.pull) * Math.cos(elevation)
    const back = new V(Math.sin(a), 0, Math.cos(a)),
      p = car.position
    this.camera.position.copy(p).addScaledVector(back, dist)
    this.camera.position.y += 2.34 + Math.sin(elevation) * 6.3 - this.pitch * dist * Math.cos(this.orbit)
    const focus = p.clone().addScaledVector(back, -2.65)
    focus.y += 0.53 + this.pitch * 2.65 * Math.cos(this.orbit) - Math.sin(elevation) * 2.65
    if (this.pan > 0) {
      // Rise in a shallow arc, then move directly above the moving car.
      // Aim slightly ahead so the road stays visible in the direction of travel.
      const trail = dist * (1 - liftMix) + 9 * Math.sin(Math.PI * liftMix)
      this.camera.position.x = p.x + back.x * trail
      this.camera.position.z = p.z + back.z * trail
      this.camera.position.y = T.MathUtils.lerp(this.camera.position.y, p.y + 39, liftMix)
      focus.lerp(p.clone().addScaledVector(back, -3.8), liftMix)
    }
    this.camera.lookAt(focus)
  }
}
