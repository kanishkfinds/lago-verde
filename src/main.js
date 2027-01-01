import { fullscreenButton, protectGameSurface } from './display.js'
import { graphicsMenus, renderScale } from './graphics.js'
import { RaceAudio } from './audio.js'
import { tireTrails } from './tires.js'
import * as T from 'three'
import { lake } from './water.js'
import { effects, pollen } from './effects.js'
import { Chase } from './drive.js'
import { supercar } from './car.js'
import { World } from './terrain.js'
import { materials } from './materials.js'
import { sky } from './sky.js'
import { configure, finish } from './road.js'
import { Race, colors } from './race.js'
import { course } from './course.js'
import { controls, clock, finishMessage } from './ui.js'

function start() {
  const audio = new RaceAudio()
  const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const canvas = renderer.domElement
  document.body.append(canvas)
  const el = (id) => document.getElementById(id)
  fullscreenButton(document, el('fullscreen'), el('fullscreenNotice'))
  protectGameSurface(canvas, el('hud'), el('pad'))
  const randomize = () => (el('seed').value = String(Math.floor(Math.random() * 1e9)))
  let currentSeed = randomize()
  configure(currentSeed)
  const selectedRace = () => new Race(Number(el('bots').value), el('difficulty').value)
  const race = selectedRace()
  const scene = new T.Scene(),
    chase = new Chase(),
    car = supercar()
  const ui = controls(canvas, chase, race, audio)
  ui.setActive(false)
  const opponents = colors.map((color) => supercar(color))
  scene.add(...opponents)
  const tags = opponents.map(() => {
    const tag = document.createElement('span')
    tag.className = 'rival'
    el('hud').append(tag)
    return tag
  })
  function showNames() {
    const occupied = []
    opponents.forEach((model, i) => {
      const tag = tags[i]
      tag.hidden = true
      if (!model.visible) return
      const distance = model.position.distanceTo(car.position)
      if (distance > 65) return
      const point = model.position.clone()
      point.y += 1.95
      point.project(chase.camera)
      if (point.z < 0 || point.z > 1) return
      const x = ((point.x + 1) * innerWidth) / 2,
        y = ((1 - point.y) * innerHeight) / 2
      if (occupied.some((p) => Math.abs(p.x - x) < 65 && Math.abs(p.y - y) < 25)) return
      occupied.push({ x, y })
      tag.hidden = false
      tag.textContent = race.cars[i + 1].name
      tag.style.transform = 'translate(-50%,-100%) translate(' + x + 'px,' + y + 'px)'
    })
  }
  let mode = 'menu',
    updateCourse
  chase.orbit = -0.48
  chase.tilt = 0.1
  el('bots').oninput = () => {
    el('number').value = el('bots').value
    Object.assign(race, selectedRace())
    redraw = true
  }
  el('random').onclick = randomize
  el('settings').onclick = el('new').onclick = () => {
    mode = 'menu'
    ui.setActive(false)
    audio.pause(true)
    updateCourse?.dispose()
    updateCourse = null
    el('setup').hidden = false
    randomize()
    Object.assign(race, selectedRace())
    chase.pan = chase.tilt = chase.pull = 0
    chase.overhead = false
    chase.yaw = null
    chase.orbit = -0.48
    redraw = true
  }
  el('setup').onsubmit = (e) => {
    e.preventDefault()
    const value = el('seed').value.trim() || randomize()
    if (value !== currentSeed) {
      currentSeed = value
      configure(value)
      world.clear()
    }
    updateCourse = course(scene)
    el('setup').hidden = true
    el('track').textContent = el('summary').textContent =
      'Seed ' + value + ' · ' + (finish / 1000).toFixed(2) + ' km · ' + el('difficulty').value
    begin()
  }
  el('replay').onclick = begin
  el('view').onclick = () => {
    ui.release()
    chase.overhead = !chase.overhead
    el('view').textContent = chase.overhead ? 'Chase view' : 'Helicopter view'
  }
  el('scores').onclick = () => {
    el('board').hidden = !el('board').hidden
    el('scores').setAttribute('aria-expanded', String(!el('board').hidden))
    if (!el('board').hidden) results()
  }
  function begin() {
    Object.assign(race, selectedRace())
    mode = 'race'
    el('results').hidden = true
    el('board').hidden = el('actions').hidden = true
    el('scores').setAttribute('aria-expanded', 'false')
    el('view').textContent = 'Chase view'
    chase.overhead = false
    chase.pan = 0
    chase.orbit = chase.tilt = chase.pull = 0
    chase.yaw = null
    ui.setActive(true)
    audio.start()
    then = 0
    redraw = true
  }
  function results() {
    const order = race.standings

    el('standings').replaceChildren(
      ...order.map((c, i) => {
        const row = document.createElement('div')
        row.textContent = i + 1 + '.  ' + c.name
        const time = document.createElement('span')
        time.textContent = c.result == null ? Math.ceil(finish - c.d) + ' m left' : clock(c.result)
        row.append(time)
        if (c === race.player) row.style.background = 'var(--gold)'
        return row
      }),
    )
  }
  chase.camera.layers.enable(1)
  const mats = materials(),
    lights = sky(scene),
    world = new World(scene, mats)
  const water = lake(),
    post = effects(renderer),
    time = pollen(scene)
  const blur = el('motionBlur')
  const blurKey = 'lago-verde.motionBlur'
  try {
    blur.value = localStorage.getItem(blurKey) ?? blur.defaultValue
  } catch {
    // Storage may be blocked in private browsing.
  }
  function applyBlur() {
    post.blurStrength = blur.valueAsNumber / 100
    el('blurValue').value = blur.value + '%'
    blur.setAttribute('aria-valuetext', blur.value + '%')
  }
  applyBlur()
  blur.oninput = () => {
    applyBlur()
    try {
      localStorage.setItem(blurKey, blur.value)
    } catch {
      // Keep the current session's setting even without storage.
    }
  }
  scene.add(car, water)
  const tires = tireTrails(scene)
  let graphics
  let redraw = true
  function resize() {
    const gl = renderer.getContext()
    const limit = Math.min(renderer.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
    const scale = renderScale(graphics, devicePixelRatio, innerWidth, innerHeight, limit)
    const w = Math.round(innerWidth * scale),
      h = Math.round(innerHeight * scale)
    renderer.setSize(w, h, false)
    post.resize(w, h, graphics.samples)
    chase.camera.aspect = innerWidth / innerHeight
    chase.camera.fov = Math.max(49, (2 * Math.atan(0.528 / chase.camera.aspect) * 180) / Math.PI)
    chase.camera.updateProjectionMatrix()
    redraw = true
  }
  graphicsMenus([el('graphics'), el('pausedGraphics')], (preset) => {
    graphics = preset
    lights.shadow.mapSize.set(preset.shadow, preset.shadow)
    lights.shadow.map?.setSize(preset.shadow, preset.shadow)
    water.getRenderTarget().setSize(preset.reflection, (preset.reflection * 9) / 16)
    resize()
  })
  window.addEventListener('resize', resize)
  let then = 0,
    frames = 0
  renderer.setAnimationLoop((now) => {
    const elapsed = then ? (now - then) * 0.001 : 0.016
    then = now
    if ((mode === 'menu' || ui.paused) && !redraw) return
    // The stationary grid only needs a new WebGL frame if the view changes.
    if (
      mode === 'race' &&
      !ui.paused &&
      race.time < 0 &&
      !redraw &&
      !chase.lookMoved &&
      !chase.orbit &&
      !chase.tilt
    ) {
      race.time = Math.min(0, race.time + elapsed)
      ui.update(race.player)
      return
    }
    const driver = race.player
    const dt = mode === 'menu' || ui.paused ? 0 : Math.max(0.001, Math.min(elapsed, 0.1))
    for (let remaining = dt; remaining > 0; remaining -= 1 / 120)
      race.step(Math.min(remaining, 1 / 120), ui.keys)
    audio.update(race, ui.keys, chase.pan, dt)
    const f = driver.pose(car)
    opponents.forEach((model, i) => {
      const rival = race.cars[i + 1]
      model.visible = !!rival && Math.abs(driver.d - rival.d) < 420
      if (model.visible) rival.pose(model)
    })
    updateCourse?.(driver.d)
    tires.update(dt, car, driver, canvas.height)
    const crossed = driver.result != null && mode === 'race'
    if (crossed) {
      mode = 'finished'
      ui.release()
      chase.overhead = true
      el('winner').textContent = finishMessage(race.standings.indexOf(driver) + 1)
      el('results').hidden = false
      for (const tag of tags) tag.hidden = true
    }
    chase.update(dt, driver, car, f, dt && !crossed ? elapsed : 0)
    if (mode === 'finished') {
      if (chase.pan === 1) el('actions').hidden = false
      if (!el('board').hidden && frames % 10 === 0) results()
    }
    mats.cutaway.value =
      5.7 * T.MathUtils.smoothstep(Math.abs(Math.sin(chase.orbit + driver.yaw - f.yaw)), 0.19, 0.7)
    world.update(driver.d, chase.camera)
    water.position.set(car.position.x, 0, car.position.z)
    water.material.uniforms.time.value = time.value += dt
    lights.update(car.position, f.f)
    const returning = !chase.freeLook && (Math.abs(chase.orbit) > 0.015 || Math.abs(chase.tilt) > 0.015)
    post.draw(scene, chase.camera, driver.speed, dt, chase.lookMoved || returning || redraw || chase.pan > 0)
    chase.lookMoved = false
    if (mode === 'race') showNames()
    ui.update(driver)
    if (redraw) {
      document.getElementById('loading').hidden = true
      redraw = false
    }
    frames++
  })
}
try {
  start()
} catch (error) {
  document.getElementById('loading').textContent =
    'Lago Verde could not start. Enable WebGL 2 and hardware acceleration in your browser, then reload.'
  console.error(error)
}
