// Minimal Web Audio API alarm tone (only plays when user explicitly enables sound)
let audioCtx: AudioContext | null = null;

export function unlockAudio(): void {
  if (typeof window === 'undefined') return;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextClass) return;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
}

export function playAlarmTone(): void {
  if (!audioCtx) {
    unlockAudio();
  }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }

  const now = audioCtx.currentTime;
  // Three short industrial beeps
  for (let i = 0; i < 3; i += 1) {
    const start = now + i * 0.28;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, start);
    gain.gain.setValueAtTime(0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + 0.22);
  }
}
