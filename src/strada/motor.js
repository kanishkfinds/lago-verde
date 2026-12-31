// Adapted from Strada src/audio.js. See LICENSE in this directory.
import { engineBank, motorWorklet, MotorSynth } from './engine.js'
const move = (param, to, now, seconds = 0.045) => param.setTargetAtTime(to, now, seconds)
function bus(ac, dest, gain = 1) {
  const node = ac.createGain()
  node.gain.value = gain
  if (dest) node.connect(dest)
  return node
}

// On non-secure hosts and browsers that deny worklet modules, schedule the
// same synth a few blocks ahead using finite AudioBuffers. There is no timer
// left running in a background tab or while the game is paused.
class BufferMotor {
  constructor(ac, bank, out) {
    this.ac = ac
    this.out = out
    this.synth = new MotorSynth(ac.sampleRate, bank)
    this.active = false
    this.queue = new Set()
    this.frames = Math.max(1024, Math.round((ac.sampleRate * 0.036) / 128) * 128)
    this.next = 0
  }
  set(packet) {
    this.synth.set(packet)
  }
  run(active) {
    if (active === this.active) return
    this.active = active
    if (active) {
      this.send = bus(this.ac, this.out, 0)
      move(this.send.gain, 1, this.ac.currentTime, 0.009)
      this.next = this.ac.currentTime + 0.006
      this.pump()
    } else {
      const t = this.ac.currentTime,
        send = this.send
      move(send.gain, 0, t, 0.004)
      let n = this.queue.size
      for (const src of this.queue) {
        src.onended = () => {
          src.disconnect()
          if (--n === 0) send.disconnect()
        }
        src.stop(t + 0.026)
      }
      this.queue.clear()
      this.synth.quiet()
    }
  }
  pump() {
    if (!this.active) return
    const ac = this.ac
    this.next = Math.max(this.next, ac.currentTime)
    while (this.next < ac.currentTime + 0.085 && this.queue.size < 4) {
      const samples = ac.createBuffer(2, this.frames, ac.sampleRate)
      const l = samples.getChannelData(0),
        r = samples.getChannelData(1)
      for (let i = 0; i < this.frames; i += 128)
        this.synth.process(l.subarray(i, i + 128), r.subarray(i, i + 128))
      const node = ac.createBufferSource()
      node.buffer = samples
      node.connect(this.send)
      node.onended = () => {
        node.disconnect()
        this.queue.delete(node)
        this.pump()
      }
      this.queue.add(node)
      node.start(this.next)
      this.next += samples.duration
    }
  }
}

export class Motor {
  constructor(ac, out) {
    this.ac = ac
    this.engine = out
    this.packet = new Float32Array(111)
    this.installMotor()
  }
  set(packet) {
    this.packet = packet
    this.motor?.port.postMessage(packet)
    this.simple?.set(packet)
  }
  syncMotor() {
    this.set(this.packet)
    this.simple?.run(true)
  }
  async installMotor() {
    const ac = this.ac
    this.bank = engineBank(ac.sampleRate)
    let url
    if (ac.audioWorklet && window.AudioWorkletNode) {
      try {
        url = URL.createObjectURL(new Blob([motorWorklet], { type: 'text/javascript' }))
        try {
          await ac.audioWorklet.addModule(url)
        } catch (error) {
          // Chromium can treat a blob created by a file page as a separate
          // opaque origin. The exact same standalone module works inline.
          if (location.protocol !== 'file:') throw error
          await ac.audioWorklet.addModule(
            'data:text/javascript;charset=utf-8,' + encodeURIComponent(motorWorklet),
          )
        }
        if (ac !== this.ac) return
        const node = (this.motor = new AudioWorkletNode(ac, 'verona', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { bank: this.bank },
        }))
        node.onprocessorerror = (event) => {
          if (node !== this.motor) return
          this.motorError = event.message || 'Audio worklet processor error'
          this.fallback()
        }
        node.connect(this.engine)
        this.motorActive = undefined
        this.syncMotor()
        return
      } catch (error) {
        this.motorError = String(error)
        // A non-secure origin or a strict CSP can block this module.
      } finally {
        if (url) URL.revokeObjectURL(url)
      }
    }
    if (ac === this.ac) this.fallback()
  }
  fallback() {
    if (this.simple) return
    if (this.motor) {
      this.motor.disconnect()
      this.motor.port.close()
      this.motor = null
    }
    this.simple = new BufferMotor(this.ac, this.bank, this.engine)
    this.motorActive = undefined
    this.syncMotor()
  }
}
