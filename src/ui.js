import { TOP_SPEED } from './drive.js'
import { length } from './road.js'
const el = (id) => document.getElementById(id)
export function controls(canvas, chase, driver) {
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
  ]
  let paused = false
  let lockPending = false
  let hintUntil = 0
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
    paused = value
    keys.clear()
    release()
    overlay.hidden = !paused
    el('hud').hidden = paused
    if (paused) el('resume').focus()
    else el('resume').blur()
  }
  el('pause').onclick = () => pause(true)
  el('resume').onclick = () => pause(false)
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.code === 'Escape' && !e.repeat) {
      if (chase.freeLook || document.pointerLockElement === canvas) release()
      else pause(!paused)
      return
    }
    if (!paused && e.code === 'KeyR' && !e.repeat) {
      driver.recover()
      chase.yaw = null
      chase.orbit = chase.tilt = 0
    }
    if (paused || !bindings.includes(e.code)) return
    e.preventDefault()
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => pause(true))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(true)
  })
  // Browser pointer lock hides the cursor and delivers relative motion even
  // past screen edges. Mouse buttons need not stay down while looking around.
  canvas.addEventListener('click', (e) => {
    if (paused || e.button !== 0 || lockPending) return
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
    if (paused || document.hidden) return release()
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
    get paused() {
      return paused
    },
    update(state) {
      const kmh = Math.round(Math.abs(state.speed) * 3.6)
      speed.textContent = (state.speed < 0 ? 'R ' : '') + kmh
      dist.textContent = (state.odometer / 1000).toFixed(2)
      lap.textContent = String(1 + Math.max(0, Math.floor(state.d / length))).padStart(2, '0')
      bar.style.width = Math.max(5, (100 * Math.abs(state.speed)) / TOP_SPEED) + '%'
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
