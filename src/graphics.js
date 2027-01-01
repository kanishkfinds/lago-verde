export const presets = {
  Low: { scale: 0.6, maxRatio: 1, shadow: 512, reflection: 256, samples: 0 },
  Medium: { scale: 0.75, maxRatio: 1.5, shadow: 1024, reflection: 512, samples: 0 },
  High: { scale: 0.9, maxRatio: 2, shadow: 1536, reflection: 768, samples: 2 },
  Ultra: { scale: 1, maxRatio: Infinity, shadow: 2048, reflection: 1024, samples: 4 },
}

const storageKey = 'lago-verde.graphics'

export function graphicsMenus(menus, apply) {
  function select(name) {
    for (const menu of menus) menu.value = name
    apply(presets[name])
  }
  for (const menu of menus) {
    for (const name of Object.keys(presets)) menu.add(new Option(name, name))
    menu.onchange = () => {
      select(menu.value)
      try {
        localStorage.setItem(storageKey, menu.value)
      } catch {
        // The selection still works in browsers with storage disabled.
      }
    }
  }
  let saved
  try {
    saved = localStorage.getItem(storageKey)
  } catch {
    // Private and file-based sessions may deny access.
  }
  select(Object.hasOwn(presets, saved) ? saved : 'Medium')
}

export function renderScale(preset, ratio, width, height, limit) {
  return Math.min(preset.scale * Math.max(1, ratio), preset.maxRatio, limit / Math.max(width, height))
}
