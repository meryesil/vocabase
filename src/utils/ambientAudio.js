// Procedural Web Audio API ambient soundscape engine for Çalışma Odası.
// Zero external audio URLs — synthesizes smooth, infinite-loop rain, brown-noise focus,
// soft night wind, and fireplace crackle right in the browser.

class AmbientAudioEngine {
  constructor() {
    this.ctx = null
    this.masterGain = null
    this.masterVolume = 0.65
    this.channels = new Map()
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this.masterVolume
      this.masterGain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  createNoiseBuffer(type = 'pink', seconds = 4) {
    const ctx = this.ctx
    const length = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate)

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch)
      if (type === 'brown') {
        let lastOut = 0
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1
          lastOut = (lastOut + 0.02 * white) / 1.02
          data[i] = lastOut * 3.2
        }
      } else if (type === 'crackle') {
        for (let i = 0; i < length; i++) {
          const r = Math.random()
          if (r > 0.9991) {
            data[i] = (Math.random() * 2 - 1) * 0.7
          } else if (r > 0.9975) {
            data[i] = (Math.random() * 2 - 1) * 0.18
          } else {
            data[i] = 0
          }
        }
      } else {
        // Paul Kellet pink noise
        let b0 = 0
        let b1 = 0
        let b2 = 0
        let b3 = 0
        let b4 = 0
        let b5 = 0
        let b6 = 0
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1
          b0 = 0.99886 * b0 + white * 0.0555179
          b1 = 0.99332 * b1 + white * 0.0750759
          b2 = 0.969 * b2 + white * 0.153852
          b3 = 0.8665 * b3 + white * 0.3104856
          b4 = 0.55 * b4 + white * 0.5329522
          b5 = -0.7616 * b5 - white * 0.016898
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06
          b6 = white * 0.115926
        }
      }
    }
    return buffer
  }

  buildChannel(id, volume = 0.6) {
    const ctx = this.ctx
    const channelGain = ctx.createGain()
    channelGain.gain.setValueAtTime(0.0001, ctx.currentTime)
    channelGain.connect(this.masterGain)

    const sources = []
    const lfos = []

    if (id === 'rain') {
      const src = ctx.createBufferSource()
      src.buffer = this.createNoiseBuffer('pink', 5)
      src.loop = true

      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 180

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1350

      // Gentle rain intensity swell
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 0.07
      lfoGain.gain.value = 260
      lfo.connect(lfoGain)
      lfoGain.connect(lp.frequency)
      lfo.start()
      lfos.push(lfo)

      src.connect(hp)
      hp.connect(lp)
      lp.connect(channelGain)
      src.start()
      sources.push(src)

      channelGain.gain.linearRampToValueAtTime(volume * 0.55, ctx.currentTime + 0.6)
    } else if (id === 'focus') {
      const src = ctx.createBufferSource()
      src.buffer = this.createNoiseBuffer('brown', 6)
      src.loop = true

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 380

      src.connect(lp)
      lp.connect(channelGain)
      src.start()
      sources.push(src)

      channelGain.gain.linearRampToValueAtTime(volume * 0.48, ctx.currentTime + 0.6)
    } else if (id === 'wind') {
      const src = ctx.createBufferSource()
      src.buffer = this.createNoiseBuffer('pink', 6)
      src.loop = true

      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 420
      bp.Q.value = 1.4

      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.frequency.value = 0.09
      lfoGain.gain.value = 190
      lfo.connect(lfoGain)
      lfoGain.connect(bp.frequency)
      lfo.start()
      lfos.push(lfo)

      src.connect(bp)
      bp.connect(channelGain)
      src.start()
      sources.push(src)

      channelGain.gain.linearRampToValueAtTime(volume * 0.55, ctx.currentTime + 0.6)
    } else if (id === 'fire') {
      const rumble = ctx.createBufferSource()
      rumble.buffer = this.createNoiseBuffer('brown', 5)
      rumble.loop = true
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 170
      const rumbleGain = ctx.createGain()
      rumbleGain.gain.value = 0.72
      rumble.connect(lp)
      lp.connect(rumbleGain)
      rumbleGain.connect(channelGain)
      rumble.start()
      sources.push(rumble)

      const crackle = ctx.createBufferSource()
      crackle.buffer = this.createNoiseBuffer('crackle', 4)
      crackle.loop = true
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 1850
      bp.Q.value = 0.8
      const crackleGain = ctx.createGain()
      crackleGain.gain.value = 0.35
      crackle.connect(bp)
      bp.connect(crackleGain)
      crackleGain.connect(channelGain)
      crackle.start()
      sources.push(crackle)

      channelGain.gain.linearRampToValueAtTime(volume * 0.55, ctx.currentTime + 0.6)
    }

    return { gain: channelGain, sources, lfos, baseScale: id === 'focus' ? 0.48 : 0.55 }
  }

  start(id, volume = 0.6) {
    if (!this.ensureContext()) return
    if (this.channels.has(id)) {
      this.setChannelVolume(id, volume)
      return
    }
    const built = this.buildChannel(id, volume)
    this.channels.set(id, built)
  }

  stop(id) {
    const ch = this.channels.get(id)
    if (!ch || !this.ctx) return
    const now = this.ctx.currentTime
    ch.gain.gain.cancelScheduledValues(now)
    ch.gain.gain.setValueAtTime(ch.gain.gain.value, now)
    ch.gain.gain.linearRampToValueAtTime(0.0001, now + 0.35)
    this.channels.delete(id)

    setTimeout(() => {
      for (const s of ch.sources) {
        try {
          s.stop()
          s.disconnect()
        } catch {
          // ignore
        }
      }
      for (const l of ch.lfos) {
        try {
          l.stop()
          l.disconnect()
        } catch {
          // ignore
        }
      }
      try {
        ch.gain.disconnect()
      } catch {
        // ignore
      }
    }, 400)
  }

  setChannelVolume(id, volume) {
    const ch = this.channels.get(id)
    if (!ch || !this.ctx) return
    const now = this.ctx.currentTime
    ch.gain.gain.setTargetAtTime(Math.max(0.0001, volume * ch.baseScale), now, 0.08)
  }

  setMasterVolume(volume) {
    this.masterVolume = Math.min(1, Math.max(0, Number(volume) || 0))
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.06)
    }
  }

  stopAll() {
    for (const id of Array.from(this.channels.keys())) {
      this.stop(id)
    }
  }

  playCompletionChime() {
    const ctx = this.ensureContext()
    if (!ctx) return
    const now = ctx.currentTime
    const freqs = [528, 792]
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.14)
      gain.gain.setValueAtTime(0.0001, now + i * 0.14)
      gain.gain.linearRampToValueAtTime(0.14, now + i * 0.14 + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 1.8)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.14)
      osc.stop(now + i * 0.14 + 1.85)
    })
  }
}

export const ambientAudio = new AmbientAudioEngine()
