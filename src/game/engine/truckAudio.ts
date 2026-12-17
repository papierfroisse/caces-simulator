import { audioContext } from './sounds'

export interface TruckAudioState {
  active: boolean
  /** Signed forward speed, m/s */
  speedMs: number
  /** Positive = raising forks, m/s */
  liftVelocity: number
  loadKg: number
}

interface Synth {
  motorOsc: OscillatorNode
  motorGain: GainNode
  hydroOsc: OscillatorNode
  hydroGain: GainNode
  beepOsc: OscillatorNode
  beepGain: GainNode
}

let synth: Synth | null = null
let jointAccum = 0
let lastAudioTime = 0

function playSlabJoint(speedMs: number) {
  const audio = audioContext()
  const now = audio.currentTime
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(92, now)
  osc.frequency.exponentialRampToValueAtTime(38, now + 0.055)
  const vol = Math.min(0.08, 0.02 + Math.abs(speedMs) * 0.012)
  gain.gain.setValueAtTime(vol, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06)
  osc.connect(gain).connect(audio.destination)
  osc.start(now)
  osc.stop(now + 0.065)
}

function ensureSynth(): Synth | null {
  if (!navigator.userActivation?.hasBeenActive) return null
  if (synth) return synth
  const audio = audioContext()

  // Electric traction motor whine
  const motorOsc = audio.createOscillator()
  motorOsc.type = 'triangle'
  motorOsc.frequency.value = 180
  const motorFilter = audio.createBiquadFilter()
  motorFilter.type = 'lowpass'
  motorFilter.frequency.value = 900
  const motorGain = audio.createGain()
  motorGain.gain.value = 0
  motorOsc.connect(motorFilter).connect(motorGain).connect(audio.destination)
  motorOsc.start()

  // Hydraulic lift pump hum
  const hydroOsc = audio.createOscillator()
  hydroOsc.type = 'sawtooth'
  hydroOsc.frequency.value = 115
  const hydroFilter = audio.createBiquadFilter()
  hydroFilter.type = 'lowpass'
  hydroFilter.frequency.value = 340
  const hydroGain = audio.createGain()
  hydroGain.gain.value = 0
  hydroOsc.connect(hydroFilter).connect(hydroGain).connect(audio.destination)
  hydroOsc.start()

  // Reverse warning beeper
  const beepOsc = audio.createOscillator()
  beepOsc.type = 'sine'
  beepOsc.frequency.value = 1280
  const beepGain = audio.createGain()
  beepGain.gain.value = 0
  beepOsc.connect(beepGain).connect(audio.destination)
  beepOsc.start()

  synth = { motorOsc, motorGain, hydroOsc, hydroGain, beepOsc, beepGain }
  return synth
}

/** Updates continuous electric motor, hydraulic pump, and reverse beeper. */
export function updateTruckAudio({ active, speedMs, liftVelocity, loadKg }: TruckAudioState) {
  const s = ensureSynth()
  if (!s) return
  const audio = audioContext()
  const now = audio.currentTime

  if (!active) {
    s.motorGain.gain.setTargetAtTime(0, now, 0.05)
    s.hydroGain.gain.setTargetAtTime(0, now, 0.05)
    s.beepGain.gain.setTargetAtTime(0, now, 0.02)
    return
  }

  const absSpeed = Math.abs(speedMs)
  const motorLevel = absSpeed > 0.08 ? Math.min(0.038, 0.008 + absSpeed * 0.006) : 0
  s.motorOsc.frequency.setTargetAtTime(175 + absSpeed * 70, now, 0.06)
  s.motorGain.gain.setTargetAtTime(motorLevel, now, 0.06)

  const lifting = liftVelocity > 0.01
  const loadRatio = Math.min(1, loadKg / 2500)
  s.hydroOsc.frequency.setTargetAtTime(115 + loadRatio * 40, now, 0.05)
  s.hydroGain.gain.setTargetAtTime(lifting ? 0.045 + loadRatio * 0.025 : 0, now, 0.04)

  const reversing = speedMs < -0.12
  const pulseOn = reversing && now % 0.72 < 0.28
  s.beepGain.gain.setTargetAtTime(pulseOn ? 0.06 : 0, now, 0.01)

  // Concrete expansion joint thump every 4 m slab
  const dt = lastAudioTime > 0 ? Math.min(0.1, now - lastAudioTime) : 0
  lastAudioTime = now
  if (absSpeed > 0.4) {
    jointAccum += absSpeed * dt
    if (jointAccum >= 4) {
      jointAccum -= 4
      playSlabJoint(speedMs)
    }
  }
}

export function stopTruckAudio() {
  if (!synth) return
  const audio = audioContext()
  const now = audio.currentTime
  synth.motorGain.gain.setTargetAtTime(0, now, 0.03)
  synth.hydroGain.gain.setTargetAtTime(0, now, 0.03)
  synth.beepGain.gain.setTargetAtTime(0, now, 0.01)
}

/** Zebra-style barcode / WMS confirmation beep. */
export function playScanBeep(complete = false) {
  if (!navigator.userActivation?.hasBeenActive) return
  const audio = audioContext()
  const now = audio.currentTime
  const notes = complete ? [1760, 2349] : [2093]
  notes.forEach((freq, i) => {
    const start = now + i * 0.095
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0.09, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.085)
    osc.connect(gain).connect(audio.destination)
    osc.start(start)
    osc.stop(start + 0.09)
  })
}
