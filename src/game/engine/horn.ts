let context: AudioContext | null = null
let stop: (() => void) | null = null

/** Two-tone electric horn, held for as long as the key is down. */
export function startHorn() {
  if (stop) return
  const audio = (context ??= new AudioContext())
  void audio.resume()
  const gain = audio.createGain()
  gain.gain.value = 0.12
  gain.connect(audio.destination)
  const tones = [415, 520].map((frequency) => {
    const oscillator = audio.createOscillator()
    oscillator.type = 'sawtooth'
    oscillator.frequency.value = frequency
    oscillator.connect(gain)
    oscillator.start()
    return oscillator
  })
  stop = () => {
    tones.forEach((t) => t.stop())
    gain.disconnect()
  }
}

export function stopHorn() {
  stop?.()
  stop = null
}
