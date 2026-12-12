import type { BookTurnSoundEvent } from './BookFlipEngine'

function hold(parameter: AudioParam, time: number): void {
  if (typeof parameter.cancelAndHoldAtTime === 'function') parameter.cancelAndHoldAtTime(time)
  else {
    const value = parameter.value
    parameter.cancelScheduledValues(time)
    parameter.setValueAtTime(value, time)
  }
}

/** One continuous paper bed for a journey, with an envelope for each real turn. */
export class BookTurnAudio {
  private context: AudioContext | null = null
  private noise: AudioBuffer | null = null
  private voice: { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null
  private clip: HTMLAudioElement | null = null

  unlock(): void {
    if (typeof window === 'undefined' || !window.AudioContext) return
    try {
      this.context ??= new AudioContext()
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      // Sound is optional; unsupported or blocked audio never blocks reading.
    }
  }

  play(turn: BookTurnSoundEvent, customSource?: string): void {
    try {
      this.playSound(turn, customSource)
    } catch {
      this.stop()
    }
  }

  private playSound(turn: BookTurnSoundEvent, customSource?: string): void {
    if (!turn.sequence && customSource && turn.kind === 'page') {
      this.stop()
      this.clip = new Audio(customSource)
      this.clip.volume = 0.45
      void this.clip.play().catch(() => {})
      return
    }
    this.unlock()
    const context = this.context
    if (!context || context.state === 'closed') return
    if (!turn.sequence) this.stop()
    if (!this.noise) {
      this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.5), context.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1
    }
    if (!this.voice) {
      const source = context.createBufferSource()
      const gain = context.createGain()
      const filter = context.createBiquadFilter()
      source.buffer = this.noise
      source.loop = true
      gain.gain.value = 0
      filter.Q.value = 0.55
      source.connect(filter).connect(gain).connect(context.destination)
      this.voice = { source, gain, filter }
      source.start()
    }
    const { gain, filter } = this.voice
    const now = context.currentTime
    const duration = Math.max(0.08, turn.duration / 1000)
    const velocity = turn.velocity
    let frequency = turn.kind === 'cover' ? 420 : turn.sequence ? 1250 : 1800
    let peak = turn.kind === 'cover' ? 0.09 : 0.13
    if (turn.kind === 'page' && velocity !== undefined && velocity > 1.1) {
      frequency = 2400
      peak = 0.2
    } else if (turn.kind === 'page' && velocity !== undefined && velocity < 0.6) {
      frequency = 880
      peak = 0.08
    }
    filter.type = turn.kind === 'cover' ? 'lowpass' : 'bandpass'
    filter.frequency.setTargetAtTime(frequency, now, 0.025)
    hold(gain.gain, now)
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.045, duration * 0.15))
    gain.gain.exponentialRampToValueAtTime(turn.sequence ? 0.012 : 0.0001, now + duration * 0.95)
  }

  /** Taking the case off the block: a soft leather lift with a little air. */
  playBookOpen(customSource?: string): void {
    if (customSource) {
      this.playClip(customSource, 0.5)
      return
    }
    this.cue(0.55, (context, now, destination) => {
      const noise = this.noiseSource(context)
      const filter = context.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 0.7
      filter.frequency.setValueAtTime(420, now)
      filter.frequency.exponentialRampToValueAtTime(1500, now + 0.34)
      const gain = context.createGain()
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.1, now + 0.08)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5)
      noise.connect(filter).connect(gain).connect(destination)
      noise.start(now)
      noise.stop(now + 0.55)
      this.thump(context, now, destination, 118, 68, 0.075, 0.42)
    })
  }

  /** Putting the case down: a firmer board thud with a short paper settle. */
  playBookClose(customSource?: string): void {
    if (customSource) {
      this.playClip(customSource, 0.55)
      return
    }
    this.cue(0.6, (context, now, destination) => {
      this.thump(context, now, destination, 82, 52, 0.14, 0.3)
      const noise = this.noiseSource(context)
      const filter = context.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 0.9
      filter.frequency.setValueAtTime(900, now)
      filter.frequency.exponentialRampToValueAtTime(300, now + 0.16)
      const gain = context.createGain()
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.linearRampToValueAtTime(0.11, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
      noise.connect(filter).connect(gain).connect(destination)
      noise.start(now)
      noise.stop(now + 0.26)
    })
  }

  private playClip(source: string, volume: number): void {
    try {
      this.stop()
      this.clip = new Audio(source)
      this.clip.volume = volume
      void this.clip.play().catch(() => {})
    } catch {
      // Optional: a blocked clip never affects reading.
    }
  }

  private cue(volume: number, build: (context: AudioContext, now: number, destination: AudioNode) => void): void {
    try {
      this.unlock()
      const context = this.context
      if (!context || context.state === 'closed') return
      const master = context.createGain()
      master.gain.value = volume
      master.connect(context.destination)
      build(context, context.currentTime, master)
    } catch {
      // Sound is optional.
    }
  }

  private noiseSource(context: AudioContext): AudioBufferSourceNode {
    if (!this.noise) {
      this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.5), context.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1
    }
    const source = context.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    return source
  }

  private thump(
    context: AudioContext,
    now: number,
    destination: AudioNode,
    from: number,
    to: number,
    peak: number,
    duration: number
  ): void {
    const oscillator = context.createOscillator()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(from, now)
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration)
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(peak, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    oscillator.connect(gain).connect(destination)
    oscillator.start(now)
    oscillator.stop(now + duration + 0.02)
  }

  stop(): void {
    if (this.clip) {
      this.clip.pause()
      this.clip.removeAttribute('src')
      this.clip.load()
      this.clip = null
    }
    const voice = this.voice
    const context = this.context
    this.voice = null
    if (!voice || !context) return
    const now = context.currentTime
    const disconnect = () => {
      voice.source.disconnect()
      voice.filter.disconnect()
      voice.gain.disconnect()
    }
    try {
      hold(voice.gain.gain, now)
      voice.gain.gain.linearRampToValueAtTime(0, now + 0.035)
      voice.source.onended = disconnect
      voice.source.stop(now + 0.04)
    } catch {
      disconnect()
    }
  }

  dispose(): void {
    this.stop()
    const context = this.context
    this.context = null
    this.noise = null
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
}
