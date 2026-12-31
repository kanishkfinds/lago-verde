// Translate Lago Verde controls into Strada's MotorSynth packet. The gearbox
// affects sound only. No audio code changes the car's speed or handling.
const ratios = [18, 30, 43, 57, 71, 87, 105]
const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x))
function gearbox(car, gear, gas) {
  const speed = Math.abs(car.speed)
  while (gear < ratios.length - 1 && speed > ratios[gear] * 0.96) gear++
  while (gear > 0 && speed < ratios[gear - 1] * 0.76) gear--
  const rpm = clamp(Math.max(920 + gas * 1200, (speed / ratios[gear]) * 8850), 920, 8900)
  return { gear, rpm }
}

export class SoundState {
  packet = new Float32Array(111)
  voices = Array(5).fill(null)
  gears = new WeakMap()
  shift = 0
  update(race, keys, pan, dt) {
    const c = race.player,
      p = this.packet
    p.fill(0)
    const gas = Number(race.time >= 0 && !c.brake && (keys.has('KeyW') || keys.has('ArrowUp') || c.reversing))
    const speed = Math.abs(c.speed),
      ground = c.height === 0 || c.onRamp
    const oldGear = this.gears.get(c) ?? 0
    const { gear, rpm } = gearbox(c, oldGear, gas)
    this.gears.set(c, gear)
    if (gear !== oldGear) {
      this.shift = 1
      this.down = gear < oldGear
    } else this.shift = Math.max(0, this.shift - dt * 7)
    p[0] = rpm
    p[1] = gas
    p[2] = gas * (c.boosting || c.rampBoost ? 1 : 0.82)
    p[3] = clamp(speed / 65, 0, 1.44)
    p[4] = ground ? c.tireLoad : 0
    p[6] = c.contact ? clamp(speed / 22) : 0
    p[7] = ground ? clamp(Math.abs(c.lateral) - 12) : 0
    p[8] = Math.sign(c.lateral)
    p[9] = Math.sin(this.shift * Math.PI)
    p[10] = p[44] = p[110] = 1
    p[13] = Number(c.speed < 0)
    p[16] = 0.5 + 0.2 * Math.sin(c.d * 0.21)
    p[18] = 0.6
    p[19] = 1 - 0.42 * pan
    p[29] = 1 // Strada's R engine
    p[31] = clamp(c.roll * 16, -0.67, 0.67)
    p[82] = c.speed < 0 ? -1 : gear + 1
    p[83] = this.shift
    p[84] = Number(this.shift > 0 && this.down)
    p[85] = Number(c.brake)
    p[86] = Number(keys.has('Space'))
    p[87] = p[88] = p[4]
    p[89] = p[90] = p[7]
    p[98] = clamp((Math.abs(c.slip) * speed) / 12)
    p[107] = p[108] = speed / (2 * Math.PI * 0.369)

    // Keep each of Strada's five stereo voices on the same car through passes.
    const near = race.cars
      .slice(1)
      .filter((b) => Math.abs(b.d - c.d) < 90)
      .sort((a, b) => Math.abs(a.d - c.d) - Math.abs(b.d - c.d))
      .slice(0, 5)
    this.voices = this.voices.map((b) => (near.includes(b) ? b : null))
    for (const b of near) {
      if (!this.voices.includes(b)) this.voices[this.voices.indexOf(null)] = b
      const i = this.voices.indexOf(b),
        k = i < 2 ? 21 + 4 * i : 50 + 4 * (i - 2),
        q = 62 + 4 * i
      const dx = b.lateral - c.lateral,
        dz = b.d - c.d,
        dist = Math.hypot(dx, dz)
      const load = Number(b.keys.has('KeyW'))
      const engine = gearbox(b, this.gears.get(b) ?? 0, load)
      this.gears.set(b, engine.gear)
      const approach = ((c.speed - b.speed) * dz) / Math.max(dist, 2)
      p[k] = (0.58 * clamp((90 - dist) / 36)) / (1 + (dist / 6.56) ** 1.62)
      p[k + 1] = ((engine.rpm * 10) / 120) * clamp(1 + approach / 343, 0.72, 1.28)
      p[k + 2] = clamp(dx / (Math.hypot(dx, dz * 0.32) + 0.826), -0.86, 0.86)
      p[k + 3] = clamp(Math.abs(approach) / 85 + Math.abs(b.speed) / 130)
      p[q] = 1
      p[q + 1] = load
      p[q + 2] = b.tireLoad
      p[q + 3] = race.cars.indexOf(b)
    }
    return p
  }
}

// Music shuffles independently of the track seed.
export class Playlist {
  constructor(titles, random = Math.random) {
    this.titles = titles
    this.random = random
    this.remaining = []
  }
  select(title) {
    this.current = title
    this.remaining = this.remaining.filter((item) => item !== title)
    return title
  }
  next() {
    if (!this.remaining.length) this.remaining = [...this.titles]
    // Skip the previous cycle's last song on the first draw only.
    const choices = this.remaining.filter((item) => item !== this.current)
    return this.select(choices[Math.floor(this.random() * choices.length)] ?? this.remaining[0])
  }
}
