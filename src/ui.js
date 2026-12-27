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
  let paused = false,
    dragId = null,
    lastX = 0,
    lastY = 0
  function release() {
    chase.dragging = false
    if (dragId !== null && canvas.hasPointerCapture(dragId)) canvas.releasePointerCapture(dragId)
    dragId = null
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
    if (e.code === 'Escape' && !e.repeat) pause(!paused)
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
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || paused || dragId !== null) return
    lastX = e.clientX
    lastY = e.clientY
    dragId = e.pointerId
    canvas.setPointerCapture(dragId)
    chase.dragging = true
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dragId) return
    chase.orbit -= ((e.clientX - lastX) * Math.PI * 2) / Math.min(760, innerWidth * 0.48)
    chase.tilt = Math.min(0.72, Math.max(-0.155, chase.tilt + (e.clientY - lastY) * 0.003))
    lastX = e.clientX
    lastY = e.clientY
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, (e) => {
      if (e.pointerId === dragId) release()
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
      if (state.contact && Math.abs(state.speed) < 1) {
        guide.textContent = 'S to reverse  ·  R to reset on road'
        guide.style.opacity = '1'
      } else if (state.odometer > 2 || chase.dragging) guide.style.opacity = '0'
    },
  }
}
