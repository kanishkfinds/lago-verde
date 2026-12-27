import { tireTrails } from './tires.js'
import * as T from 'three'
import { lake } from './water.js'
import { effects, pollen } from './effects.js'
import { Drive, Chase } from './drive.js'
import { supercar } from './car.js'
import { World } from './terrain.js'
import { materials } from './materials.js'
import { sky } from './sky.js'
import { controls } from './ui.js'

function start() {
  const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const canvas = renderer.domElement
  document.body.append(canvas)
  const scene = new T.Scene(),
    driver = new Drive(),
    chase = new Chase(),
    car = supercar()
  const ui = controls(canvas, chase, driver)
  chase.camera.layers.enable(1)
  const mats = materials(),
    lights = sky(scene),
    world = new World(scene, mats)
  const water = lake(),
    post = effects(renderer),
    time = pollen(scene)
  scene.add(car, water)
  const tires = tireTrails(scene)
  let quality = 1,
    redraw = true
  function resize() {
    const scale =
      quality * Math.min(Math.max(1, devicePixelRatio), 1.6, Math.sqrt(2400000 / (innerWidth * innerHeight)))
    const w = Math.round(innerWidth * scale),
      h = Math.round(innerHeight * scale)
    renderer.setSize(w, h, false)
    post.resize(w, h)
    chase.camera.aspect = innerWidth / innerHeight
    chase.camera.fov = Math.max(49, (2 * Math.atan(0.528 / chase.camera.aspect) * 180) / Math.PI)
    chase.camera.updateProjectionMatrix()
    redraw = true
  }
  resize()
  window.addEventListener('resize', resize)
  let then = 0,
    average = 0.016,
    frames = 0
  renderer.setAnimationLoop((now) => {
    const elapsed = then ? (now - then) * 0.001 : 0.016
    then = now
    if (ui.paused && !redraw) return
    const dt = ui.paused ? 0 : Math.max(0.001, Math.min(elapsed, 0.1))
    for (let remaining = dt; remaining > 0; remaining -= 1 / 120)
      driver.step(Math.min(remaining, 1 / 120), ui.keys)
    const f = driver.pose(car)
    tires.update(dt, car, driver, canvas.height)
    chase.update(dt, driver, car, f)
    mats.cutaway.value =
      5.7 * T.MathUtils.smoothstep(Math.abs(Math.sin(chase.orbit + driver.yaw - f.yaw)), 0.19, 0.7)
    world.update(driver.d, chase.camera)
    water.position.set(car.position.x, 0, car.position.z)
    water.material.uniforms.time.value = time.value += dt
    lights(car.position, f.f)
    const returning = !chase.freeLook && (Math.abs(chase.orbit) > 0.015 || Math.abs(chase.tilt) > 0.015)
    post.draw(scene, chase.camera, driver.speed, dt, chase.lookMoved || returning || redraw)
    chase.lookMoved = false
    ui.update(driver)
    if (redraw) {
      document.getElementById('loading').hidden = true
      redraw = false
    }
    // Adapt resolution slowly, leaving all lighting and material effects on.
    average += 0.04 * (Math.min(0.1, elapsed) - average)
    if (++frames % 140 === 0) {
      const next = T.MathUtils.clamp(
        quality + (average > 0.026 ? -0.12 : average < 0.0175 ? 0.06 : 0),
        0.58,
        1,
      )
      if (next !== quality) {
        quality = next
        resize()
      }
    }
  })
}
try {
  start()
} catch (error) {
  document.getElementById('loading').textContent =
    'Lago Verde could not start. Enable WebGL 2 and hardware acceleration in your browser, then reload.'
  console.error(error)
}
