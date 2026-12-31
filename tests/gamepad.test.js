import { fullscreenButton, protectGameSurface } from '../src/display.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gamepad } from '../src/gamepad.js'

function controller() {
  const handlers = {},
    keys = new Set(),
    keyboard = new Set()
  const root = {
    addEventListener(type, fn) {
      handlers[type] = fn
    },
  }
  let active = true,
    resets = 0
  const pad = gamepad(
    root,
    keys,
    keyboard,
    () => active,
    () => resets++,
  )
  const press = (drive, pointerId) => {
    const button = {
      dataset: { drive },
      classList: new Set(),
      closest() {
        return this
      },
      setPointerCapture(id) {
        assert.equal(id, pointerId)
      },
    }
    button.classList.remove = button.classList.delete
    handlers.pointerdown({ target: button, pointerId, button: 0, preventDefault() {} })
    return button
  }
  return {
    handlers,
    keys,
    keyboard,
    pad,
    press,
    get resets() {
      return resets
    },
    pause() {
      active = false
      pad.clear()
    },
  }
}

test('mobile steering, boost and throttle work simultaneously and release separately', () => {
  const { handlers, keys, press } = controller()
  const left = press('KeyA', 1)
  press('KeyW ShiftLeft', 2)
  press('KeyW', 3)
  assert.deepEqual(keys, new Set(['KeyA', 'KeyW', 'ShiftLeft']))
  handlers.pointercancel({ pointerId: 2 })
  assert.deepEqual(keys, new Set(['KeyA', 'KeyW']))
  handlers.lostpointercapture({ pointerId: 1 })
  assert(!left.classList.has('held'))
  assert.deepEqual(keys, new Set(['KeyW']))
  handlers.pointerup({ pointerId: 3 })
  assert.equal(keys.size, 0)
})

test('reset fires once, keyboard holds survive touch release, pause clears all sources', () => {
  const pad = controller()
  pad.keyboard.add('KeyS')
  pad.press('KeyS', 4)
  pad.handlers.pointerup({ pointerId: 4 })
  assert(pad.keys.has('KeyS'))
  pad.press('Space', 5)
  pad.press('KeyR', 6)
  assert.equal(pad.resets, 1)
  assert(pad.keys.has('Space'))
  pad.pause()
  pad.press('KeyD', 7)
  assert.equal(pad.keys.size, 0)
  assert.equal(pad.keyboard.size, 0)
})

test('long presses are blocked on the canvas and HUD without swallowing menu taps', () => {
  const canvas = new EventTarget(),
    hud = new EventTarget(),
    pad = new EventTarget()
  protectGameSurface(canvas, hud, pad)
  const allowed = (target, name) => target.dispatchEvent(new Event(name, { cancelable: true }))
  for (const target of [canvas, hud]) {
    for (const name of ['contextmenu', 'selectstart', 'dragstart']) assert(!allowed(target, name))
  }
  assert(!allowed(canvas, 'touchstart'))
  assert(!allowed(pad, 'touchstart'))
  assert(allowed(hud, 'touchstart'))
  assert(allowed(hud, 'click'))
})

test('fullscreen toggles the whole game and follows external exits', async () => {
  const doc = new EventTarget()
  doc.documentElement = {
    requestFullscreen() {
      doc.fullscreenElement = this
    },
  }
  doc.exitFullscreen = () => {
    doc.fullscreenElement = null
  }
  const button = {
    setAttribute(key, value) {
      this[key] = value
    },
  }
  fullscreenButton(doc, button, {})
  await button.onclick()
  assert.equal(doc.fullscreenElement, doc.documentElement)
  assert.equal(button['aria-label'], 'Exit fullscreen')
  await button.onclick()
  assert.equal(doc.fullscreenElement, null)
  await button.onclick()
  doc.exitFullscreen()
  doc.dispatchEvent(new Event('fullscreenchange'))
  assert.equal(button['aria-pressed'], 'false')
})
