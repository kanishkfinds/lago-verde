import fearless from '../docs/music/DR MØB & Chris Linton - Fearless Funk.mp3?inline'
import favela from '../docs/music/MXZI, Deno - FAVELA.mp3?inline'
import montagem from '../docs/music/MXZI, SK3TCH01, X972 - Montagem Toma.mp3?inline'
import phonk from '../docs/music/apalonbeats-phonk-652004.mp3?inline'
import brazilian from '../docs/music/sosin-brazilian-phonk-phonk-music-656085.mp3?inline'
import hard from '../docs/music/sub_clair-phonk-hard-624946.mp3?inline'
import mountain from '../docs/music/the_mountain-phonk-phonk-music-496450.mp3?inline'
import { Motor } from './strada/motor.js'
import { makeContacts } from './strada/sonic-foley.js'
import { SoundState, Playlist } from './sound-state.js'

const tracks = {
  'Fearless Funk — DR MØB & Chris Linton': fearless,
  'FAVELA — MXZI & Deno': favela,
  'Montagem Toma — MXZI, SK3TCH01 & X972': montagem,
  'Phonk — Apalonbeats': phonk,
  'Brazilian Phonk — Sosin': brazilian,
  'Phonk Hard — Sub Clair': hard,
  'Phonk — The Mountain': mountain,
}
const titles = Object.keys(tracks)
const el = (id) => document.getElementById(id)
export class RaceAudio {
  muted = false
  paused = false
  constructor() {
    this.song = el('pausedSong')
    for (const title of titles) this.song.add(new Option(title, title))
    this.playlist = new Playlist(titles)
    this.song.value = this.playlist.next()
    this.player = new Audio()
    this.player.onended = () => this.next()
    // Music owns its own lifetime. Race resets only reset vehicle sounds.
    this.playTrack()
    const unlock = () => {
      if (!this.player.paused) return
      this.playTrack()
    }
    for (const event of ['pointerup', 'touchend', 'keydown', 'click']) {
      window.addEventListener(event, unlock, { capture: true })
    }
    document.addEventListener('visibilitychange', () => this.mix())
    const toggleMusic = el('toggleMusic')
    toggleMusic.onclick = () => {
      this.song.value = this.song.value ? '' : this.playlist.current
      this.playTrack()
    }
    this.song.onchange = () => {
      if (this.song.value) this.playlist.select(this.song.value)
      this.playTrack()
    }
    el('musicHint').onclick = () => this.playTrack()
    el('mute').onclick = () => this.toggle()
    el('music').oninput = el('effects').oninput = () => this.mix()
    window.addEventListener('keydown', (e) => {
      if (!this.ac || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyM') this.toggle()
      if (e.code === 'KeyN') this.next()
    })
  }
  start() {
    this.state = new SoundState()
    this.last = {}
    this.paused = false
    if (!this.ac) {
      const Context = window.AudioContext || window.webkitAudioContext
      if (!Context) return
      try {
        const ac = (this.ac = new Context({ latencyHint: 'interactive' }))
        this.master = ac.createGain()
        this.master.connect(ac.destination)
        this.fx = ac.createGain()
        this.fx.connect(this.master)
        this.motor = new Motor(ac, this.fx)
        this.contacts = makeContacts(ac)
      } catch (error) {
        console.warn('Game audio unavailable', error)
        this.ac?.close()
        this.ac = null
        return
      }
    }
    this.mix()
  }
  next() {
    this.song.value = this.playlist.next()
    this.playTrack()
  }
  playTrack() {
    el('toggleMusic').textContent = this.song.value ? 'Turn off music' : 'Turn on music'
    if (!this.song.value || this.muted || document.hidden) {
      el('musicHint').hidden = true
      this.player.pause()
      return
    }
    if (this.current !== this.song.value) {
      this.current = this.song.value
      this.player.src = tracks[this.current]
    }
    if (this.player.paused) {
      this.player
        .play()
        .then(() => {
          el('musicHint').hidden = true
        })
        .catch((error) => {
          if (error.name === 'NotAllowedError') el('musicHint').hidden = false
        })
    }
  }
  pause(value) {
    this.paused = value
    this.mix()
  }
  toggle() {
    this.muted = !this.muted
    el('mute').textContent = this.muted ? 'Sound off' : 'Sound on'
    el('mute').setAttribute('aria-pressed', String(this.muted))
    this.mix()
  }
  mix() {
    this.player.volume = el('music').value / 100
    this.playTrack()
    const ac = this.ac
    if (!ac) return
    this.master.gain.value = this.muted ? 0 : 0.8
    this.fx.gain.setTargetAtTime(el('effects').value / 100, ac.currentTime, 0.025)
    if (this.paused || this.muted || document.hidden) {
      ac.suspend().catch(() => {})
    } else {
      ac.resume().catch(() => {})
    }
  }
  cue(name, volume, rate = 1) {
    const node = this.ac.createBufferSource(),
      gain = this.ac.createGain()
    node.buffer = this.contacts[name]
    node.playbackRate.value = rate
    gain.gain.value = volume
    node.connect(gain).connect(this.fx)
    node.start()
  }
  update(race, keys, pan, dt) {
    if (!this.ac || this.paused || !dt) return
    const c = race.player,
      last = this.last,
      impact = c.impact
    c.impact = 0
    if (this.muted) return
    const packet = this.state.update(race, keys, pan, dt)
    this.motor.set(packet)
    if (impact > 1) this.cue('fold', Math.min(0.7, impact * 0.05))
    if (c.contact && !last.contact) this.cue('rail', Math.min(0.6, Math.abs(c.speed) * 0.013))
    if (c.slow && !last.slow) this.cue('joint', 0.55, 0.7)
    if ((c.boosting || c.rampBoost) && !last.boost) this.cue('actuator', 0.35)
    if (c.rampBoost && !last.ramp) this.cue('engage', 0.5)
    if (last.airborne && !c.height) this.cue('thud', 0.52)
    if (this.state.shift === 1) this.cue('lever', 0.17)
    this.last = {
      contact: c.contact,
      slow: c.slow,
      boost: c.boosting || c.rampBoost,
      ramp: c.rampBoost,
      airborne: c.height > 0 && !c.onRamp,
    }
  }
}
