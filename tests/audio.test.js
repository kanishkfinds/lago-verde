import test from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../src/race.js'
import { SoundState, Playlist } from '../src/sound-state.js'
import { engineBank, MotorSynth } from '../src/strada/engine.js'
import { makeContacts } from '../src/strada/sonic-foley.js'

test('driving audio follows throttle, airborne tires, and the nearest five rivals', () => {
  const race = new Race(8),
    state = new SoundState(),
    p = race.player
  const keys = new Set(['KeyW'])
  assert.equal(state.update(race, keys, 0, 0.016)[1], 0)
  race.time = 1
  p.speed = 45
  p.tireLoad = 0.5
  const packet = state.update(race, keys, 0, 0.016)
  assert.equal(packet[1], 1)
  assert.equal(packet[4], 0.5)
  assert(packet[0] > 3000 && packet[82] > 1)
  assert.equal(new Set(state.voices).size, 5)
  assert(packet[23] < 0 && packet[27] > 0)
  p.height = 3
  p.d = 400
  state.update(race, keys, 1, 0.016)
  assert.equal(packet[4], 0)
  assert(state.voices.every((v) => !v))
  assert(packet[19] < 1)
})

test('Strada motor and impact cues generate finite audible samples', () => {
  const race = new Race(2),
    state = new SoundState()
  const motor = new MotorSynth(48000, engineBank(48000))
  const l = new Float32Array(128),
    r = new Float32Array(128)
  let peak = 0
  for (let i = 0; i < 100; i++) {
    race.time = i
    race.player.speed = i
    motor.set(state.update(race, new Set(['KeyW']), 0, 0.016))
    motor.process(l, r)
    assert(l.every(Number.isFinite) && r.every(Number.isFinite))
    peak = Math.max(peak, ...l, ...r)
  }
  assert(peak > 0.01 && peak <= 1)
  const bank = makeContacts({
    createBuffer: (_, n) => {
      const data = new Float32Array(n)
      return { getChannelData: () => data }
    },
  })
  for (const name of ['thud', 'joint', 'fold', 'rail', 'actuator', 'engage', 'lever']) {
    const samples = bank[name].getChannelData(0)
    assert(samples.every(Number.isFinite) && samples.some((v) => Math.abs(v) > 0.2))
  }
})

test('every song can open the game and all seven play once per shuffle', () => {
  const titles = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  for (let i = 0; i < titles.length; i++) {
    const playlist = new Playlist(titles, () => (i + 0.5) / titles.length)
    let last
    for (let cycle = 0; cycle < 3; cycle++) {
      const songs = titles.map(() => playlist.next())
      if (cycle === 0) assert.equal(songs[0], titles[i])
      assert.notEqual(songs[0], last)
      assert.deepEqual(new Set(songs), new Set(titles))
      last = songs.at(-1)
    }
  }
})

test('a manually selected song counts as played in the current shuffle', () => {
  const playlist = new Playlist(['a', 'b', 'c'], () => 0)
  assert.equal(playlist.next(), 'a')
  playlist.select('c')
  assert.equal(playlist.next(), 'b')
})
