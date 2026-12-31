// Track each finger independently. Boost shares the accelerator, so lifting
// either thumb must leave any other source of throttle intact.
export function gamepad(root, keys, keyboard, enabled, reset) {
  const fingers = new Map()
  function refresh() {
    keys.clear()
    for (const code of keyboard) keys.add(code)
    for (const button of fingers.values()) {
      for (const code of button.dataset.drive.split(' ')) keys.add(code)
    }
  }
  function release(id) {
    const button = fingers.get(id)
    if (!button) return
    fingers.delete(id)
    if (![...fingers.values()].includes(button)) button.classList.remove('held')
    refresh()
  }
  for (const name of ['contextmenu', 'selectstart', 'dragstart']) {
    root.addEventListener(name, (e) => e.preventDefault())
  }
  root.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('[data-drive]')
    if (!button || !enabled() || e.button !== 0) return
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, button)
    button.classList.add('held')
    if (button.dataset.drive === 'KeyR') reset()
    refresh()
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(name, (e) => release(e.pointerId))
  }
  function clear() {
    keyboard.clear()
    for (const id of fingers.keys()) release(id)
    keys.clear()
  }
  return { refresh, clear }
}
