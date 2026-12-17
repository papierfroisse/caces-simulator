let context: AudioContext | null = null
let noise: AudioBuffer | null = null

/** Shared by every sound. Browsers only let it start after a key press or a click. */
export function audioContext(): AudioContext {
  context ??= new AudioContext()
  void context.resume()
  return context
}

function noiseBuffer(audio: AudioContext) {
  if (noise) return noise
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return noise
}

const VOICES = {
  wood: { frequency: 900, q: 1.2, decay: 0.12 },
  carton: { frequency: 320, q: 0.7, decay: 0.16 },
  crack: { frequency: 2300, q: 2.5, decay: 0.07 },
  steel: { frequency: 1500, q: 9, decay: 0.7 },
} as const

/** s between two sounds of the same kind, so a pile of cartons does not turn into a drone */
const MIN_INTERVAL = 0.045
const last: Partial<Record<keyof typeof VOICES, number>> = {}

/** Short filtered burst of noise. `volume` 0..1 */
export function playKnock(kind: keyof typeof VOICES, volume: number) {
  if (!navigator.userActivation?.hasBeenActive) return
  const audio = audioContext()
  const now = audio.currentTime
  if (now - (last[kind] ?? -1) < MIN_INTERVAL) return
  last[kind] = now
  const { frequency, q, decay } = VOICES[kind]
  const source = audio.createBufferSource()
  source.buffer = noiseBuffer(audio)
  const filter = audio.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = frequency * (0.8 + Math.random() * 0.4)
  filter.Q.value = q
  const gain = audio.createGain()
  gain.gain.setValueAtTime(Math.min(1, volume) * 0.8, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + decay)
  source.connect(filter).connect(gain).connect(audio.destination)
  source.start(now, Math.random() * 0.5, decay)
}
