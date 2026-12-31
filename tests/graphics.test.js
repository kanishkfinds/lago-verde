import test from 'node:test'
import assert from 'node:assert/strict'
import { graphicsMenus, presets, renderScale } from '../src/graphics.js'

test('graphics menus share one setting and tolerate unavailable storage', (t) => {
  const original = ['Option', 'localStorage'].map((name) => [
    name,
    Object.getOwnPropertyDescriptor(globalThis, name),
  ])
  t.after(() => {
    for (const [name, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor)
      else delete globalThis[name]
    }
  })
  globalThis.Option = class {
    constructor(name) {
      this.value = name
    }
  }
  const store = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => store.get(key),
      setItem: (key, value) => store.set(key, value),
    },
  })
  let applied
  const init = () => {
    const menus = [0, 1].map(() => ({
      options: [],
      add(option) {
        this.options.push(option.value)
      },
    }))
    graphicsMenus(menus, (preset) => {
      applied = preset
    })
    return menus
  }
  const [main, pause] = init()
  assert.equal(main.value, 'Ultra')
  assert.deepEqual(main.options, ['Low', 'Medium', 'High', 'Ultra'])
  assert.deepEqual(main.options, pause.options)
  main.value = 'Low'
  main.onchange()
  assert.equal(pause.value, 'Low')
  assert.equal(applied, presets.Low)
  pause.value = 'High'
  pause.onchange()
  assert.equal(main.value, 'High')
  assert.equal(init()[0].value, 'High')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw Error('disabled')
    },
  })
  const [a, b] = init()
  assert.equal(a.value, 'Ultra')
  b.value = 'Medium'
  b.onchange()
  assert.equal(a.value, 'Medium')
  assert.equal(applied, presets.Medium)
})

test('presets raise quality progressively while respecting device limits', () => {
  const list = Object.values(presets)
  for (const ratio of [1, 2, 3]) {
    const scales = list.map((p) => renderScale(p, ratio, 800, 600, 8192))
    assert(scales.every((v, i) => i === 0 || v > scales[i - 1]))
    assert.equal(scales.at(-1), ratio)
  }
  assert.equal(renderScale(presets.Ultra, 3, 4096, 2160, 8192), 2)
  for (const key of ['shadow', 'reflection', 'samples']) {
    assert(list.every((p, i) => i === 0 || p[key] >= list[i - 1][key]))
  }
})
