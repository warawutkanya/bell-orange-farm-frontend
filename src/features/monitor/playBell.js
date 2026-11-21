function playBell() {
  const audioContext = new window.AudioContext()
  const notes = [880, 1174]

  notes.forEach((frequency, index) => {
    const startTime = audioContext.currentTime + index * 0.13
    const oscillator = audioContext.createOscillator()
    const volume = audioContext.createGain()

    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    volume.gain.setValueAtTime(0.0001, startTime)
    volume.gain.exponentialRampToValueAtTime(0.12, startTime + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22)
    oscillator.connect(volume)
    volume.connect(audioContext.destination)
    oscillator.start(startTime)
    oscillator.stop(startTime + 0.23)
  })

  window.setTimeout(() => audioContext.close(), 600)
}

export default playBell
