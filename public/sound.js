// Sonidos generados en el momento, sin descargar nada. Suaves, y según el volumen del teléfono.
let audio = null;

// Los teléfonos solo dejan sonar si el audio se activó con un toque.
export function wakeAudio() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { audio = null; }
  return audio;
}

function play(notes) {
  if (!wakeAudio()) return;
  try {
    const t = audio.currentTime + 0.01;
    for (const [type, from, to, at, length, volume] of notes) {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t + at);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + at + length * 0.6);
      gain.gain.setValueAtTime(0.0001, t + at);
      gain.gain.exponentialRampToValueAtTime(volume, t + at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + at + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + at); osc.stop(t + at + length + 0.02);
    }
  } catch { /* sin sonido, todo lo demás funciona igual */ }
}

const bell = (hz, at, length = 0.6, volume = 0.07) => [['sine', hz, hz, at, length, volume], ['triangle', hz * 2, hz * 2, at, length * 0.5, volume * 0.2]];

// Corazón: un "pop" y dos campanitas
export const chime = () => play([['sine', 260, 620, 0, 0.12, 0.16], ...bell(1046.5, 0.07, 0.45), ...bell(1568, 0.16)]);

// Reto cumplido: golpe de sello y arpegio; con todos cumplidos, uno más largo y un acorde final
export function fanfare(all) {
  const scale = all ? [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5, 1568] : [523.3, 659.3, 784, 1046.5];
  const notes = [['sine', 150, 55, 0.32, 0.2, 0.3], ...scale.flatMap((hz, i) => bell(hz, 0.45 + i * 0.11, 0.7, 0.08))];
  const end = 0.45 + scale.length * 0.11;
  play([...notes, ...(all ? [1046.5, 1318.5, 1568, 2093] : [1318.5, 1568]).flatMap((hz) => bell(hz, end, 1.4, 0.05))]);
}
