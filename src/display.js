// Keep the HUD and menus in the same fullscreen element as the WebGL canvas.
export function fullscreenButton(doc, button, notice) {
  const root = doc.documentElement
  const request = root.requestFullscreen || root.webkitRequestFullscreen
  const exit = doc.exitFullscreen || doc.webkitExitFullscreen
  const active = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement)
  let timer
  function sync() {
    const label = active() ? 'Exit fullscreen' : 'Enter fullscreen'
    button.title = label
    button.setAttribute('aria-label', label)
    button.setAttribute('aria-pressed', String(active()))
    notice.hidden = true
  }
  button.onclick = async () => {
    try {
      if (active()) await exit.call(doc)
      else if (request) await request.call(root)
      else throw new Error('Unsupported fullscreen API')
      sync()
    } catch {
      notice.hidden = false
      clearTimeout(timer)
      timer = setTimeout(() => (notice.hidden = true), 3000)
    }
  }
  doc.addEventListener('fullscreenchange', sync)
  doc.addEventListener('webkitfullscreenchange', sync)
  sync()
}

// Only cancel native touches on driving surfaces. Other buttons need their
// normal click events, and the seed editor needs selection and paste.
export function protectGameSurface(canvas, hud, pad) {
  const prevent = (event) => event.preventDefault()
  for (const surface of [canvas, hud]) {
    for (const name of ['contextmenu', 'selectstart', 'dragstart']) {
      surface.addEventListener(name, prevent)
    }
  }
  for (const surface of [canvas, pad]) {
    surface.addEventListener('touchstart', prevent, { passive: false })
  }
}
