import { gamepad } from './gamepad.js'
import { finish } from './road.js'
const el = (id) => document.getElementById(id)
export function controls(canvas, chase, race, audio) {
  const keys = new Set(),
    overlay = el('overlay')
  const bindings = [
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'ShiftLeft',
    'ShiftRight',
  ]
  let paused = false
  let active = true
  let lockPending = false
  let hintUntil = 0
  function reset() {
    race.recover()
    chase.yaw = null
    chase.orbit = chase.tilt = 0
  }
  const keyboard = new Set()
  const pad = gamepad(el('pad'), keys, keyboard, () => active && !paused, reset)
  function release() {
    chase.freeLook = false
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
  function lockFailed() {
    lockPending = false
    if (paused || document.pointerLockElement === canvas) return
    hintUntil = performance.now() + 3200
    guide.textContent = 'Mouse lock unavailable. Click again or open the game in a desktop tab.'
    guide.style.opacity = '1'
  }
  function pause(value) {
    if (!active) return
    paused = value
    audio?.pause(value)
    pad.clear()
    release()
    overlay.hidden = !paused
    el('hud').hidden = paused
    if (paused) {
      el('pausePanel').scrollTop = 0
      el('resume').focus({ preventScroll: true })
    } else el('resume').blur()
  }
  el('pause').onclick = () => pause(true)
  el('resume').onclick = () => pause(false)
  window.addEventListener('keydown', (e) => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'Escape' && !e.repeat) {
      if (chase.freeLook || document.pointerLockElement === canvas) release()
      else pause(!paused)
      return
    }
    if (!paused && e.code === 'KeyR' && !e.repeat) {
      reset()
    }
    if (paused || !bindings.includes(e.code)) return
    e.preventDefault()
    keyboard.add(e.code)
    pad.refresh()
  })
  window.addEventListener('keyup', (e) => {
    keyboard.delete(e.code)
    pad.refresh()
  })
  window.addEventListener('blur', () => pause(true))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(true)
  })
  // Browser pointer lock hides the cursor and delivers relative motion even
  // past screen edges. Mouse buttons need not stay down while looking around.
  canvas.addEventListener('click', (e) => {
    if (e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents) return
    if (chase.pan > 0 || chase.overhead || !active || paused || e.button !== 0 || lockPending) return
    if (document.pointerLockElement === canvas) return release()
    if (!canvas.requestPointerLock) return lockFailed()
    lockPending = true
    try {
      canvas.requestPointerLock()?.catch(lockFailed)
    } catch {
      lockFailed()
    }
  })
  document.addEventListener('pointerlockerror', lockFailed)
  document.addEventListener('pointerlockchange', () => {
    lockPending = false
    if (paused || document.hidden || chase.overhead) return release()
    chase.freeLook = document.pointerLockElement === canvas
    if (chase.freeLook) {
      hintUntil = 0
      guide.style.opacity = '0'
    }
  })
  document.addEventListener('mousemove', (e) => {
    if (!chase.freeLook || document.pointerLockElement !== canvas || paused) return
    chase.orbit -= (e.movementX * Math.PI * 2) / 1100
    chase.tilt = Math.min(0.72, Math.max(-0.155, chase.tilt + e.movementY * 0.003))
    chase.lookMoved = true
  })
  const speed = el('speed'),
    dist = el('distance'),
    lap = el('lap'),
    bar = el('bar'),
    guide = el('guide')
  return {
    keys,
    release,
    setActive(value) {
      active = value
      paused = false
      release()
      pad.clear()
      overlay.hidden = true
      el('hud').hidden = !active
    },
    get paused() {
      return paused
    },
    update(state) {
      const kmh = Math.round(Math.abs(state.speed) * 3.6)
      speed.textContent = (state.speed < 0 ? 'R ' : '') + kmh
      dist.textContent = (Math.max(0, finish - state.d) / 1000).toFixed(2)
      el('remaining').hidden = state.result != null
      lap.textContent = race.standings.indexOf(state) + 1 + '/' + race.cars.length
      const effect = el('effect')
      effect.textContent = state.rampBoost ? 'RAMP BOOST' : state.slow ? 'SLOWED' : ''
      effect.style.color = state.rampBoost ? 'var(--gold)' : '#ff7363'
      bar.style.width = state.boost * 100 + '%'
      bar.style.background = state.boosting ? '#74faff' : ''
      el('progress').style.width = state.result != null ? 100 : Math.max(0, (state.d / finish) * 100) + '%'
      el('clock').textContent = clock(state.result ?? Math.max(0, race.time))
      el('count').textContent = race.time < 0 ? Math.ceil(-race.time) : race.time < 0.85 ? 'GO!' : ''
      if (hintUntil) {
        if (performance.now() < hintUntil) return
        hintUntil = 0
        guide.style.opacity = '0'
      }
      if (state.contact && Math.abs(state.speed) < 1) {
        guide.textContent = 'S to reverse  ·  R to reset on road'
        guide.style.opacity = '1'
      } else if (state.odometer > 2 || chase.freeLook) guide.style.opacity = '0'
    },
  }
}

export function clock(seconds) {
  const ms = Math.floor(seconds * 1000)
  return (
    Math.floor(ms / 60000) +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  )
}

export function finishMessage(place) {
  if (place === 1) return 'You win!'
  const suffix = place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'
  return 'You were ' + place + suffix + '!'
}
