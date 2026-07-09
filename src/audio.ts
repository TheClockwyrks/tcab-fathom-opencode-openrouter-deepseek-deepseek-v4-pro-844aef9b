let audioCtx: AudioContext | null = null;
let muted = false;
let started = false;

function ctx(): AudioContext | null {
  if (!audioCtx) {
    try {
      audioCtx = new AudioContext();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function initAudio(): void {
  if (!started) {
    started = true;
    // We need user interaction to start audio context
    const resume = () => {
      ctx()?.resume();
      document.removeEventListener("keydown", resume);
      document.removeEventListener("click", resume);
    };
    document.addEventListener("keydown", resume);
    document.addEventListener("click", resume);
  }
}

export function toggleMute(): boolean {
  muted = !muted;
  return muted;
}

export function isMuted(): boolean {
  return muted;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "sine",
  volume: number = 0.15,
  rampDown: boolean = true
): void {
  if (muted) return;
  const c = ctx();
  if (!c) return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, c.currentTime);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime);
  osc.connect(gain);
  gain.connect(c.destination);
  if (rampDown) {
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
  }
  osc.start(c.currentTime);
  osc.stop(c.currentTime + duration);
}

function playNoise(duration: number, volume: number = 0.08): void {
  if (muted) return;
  const c = ctx();
  if (!c) return;
  const bufferSize = c.sampleRate * duration;
  const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-3 * i / bufferSize);
  }
  const source = c.createBufferSource();
  source.buffer = buffer;
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, c.currentTime);
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(800, c.currentTime);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);
  source.start(c.currentTime);
  source.stop(c.currentTime + duration);
}

export function playEat(): void {
  playTone(880, 0.1, "sine", 0.12);
  setTimeout(() => playTone(1320, 0.08, "sine", 0.08), 50);
}

export function playSonar(): void {
  playTone(220, 0.35, "sine", 0.18);
  playNoise(0.15, 0.06);
}

export function playInk(): void {
  playNoise(0.4, 0.1);
  playTone(110, 0.3, "triangle", 0.08);
}

export function playPredatorPulse(): void {
  playTone(180, 0.3, "sine", 0.12);
}

export function playFlare(): void {
  playTone(440, 0.2, "sawtooth", 0.08);
  setTimeout(() => playTone(660, 0.15, "sawtooth", 0.06), 100);
}

export function playDeath(): void {
  playTone(220, 0.15, "sawtooth", 0.15);
  setTimeout(() => playTone(165, 0.2, "sawtooth", 0.12), 100);
  setTimeout(() => playTone(110, 0.3, "sawtooth", 0.1), 200);
}

export function playDescend(): void {
  playTone(330, 0.15, "sine", 0.12);
  setTimeout(() => playTone(440, 0.15, "sine", 0.12), 100);
  setTimeout(() => playTone(660, 0.2, "sine", 0.1), 200);
}

export function playTrenchCleared(): void {
  playTone(440, 0.15, "sine", 0.12);
  setTimeout(() => playTone(554, 0.15, "sine", 0.12), 120);
  setTimeout(() => playTone(660, 0.15, "sine", 0.12), 240);
  setTimeout(() => playTone(880, 0.25, "sine", 0.1), 360);
}