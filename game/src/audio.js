// Tiny synthesised sounds (Web Audio, no audio files): a blip for planting, a
// falling tone for watering, a two-note chime for harvest, a ding for coins.
// Everything is guarded: a browser without audio just stays silent.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      return null;
    }
    return context;
  }

  function tone(startFreq, endFreq, duration, type, volume, delay) {
    if (muted) return;
    const audio = ensure();
    if (audio === null) return;
    try {
      if (audio.state === 'suspended') void audio.resume();
      const at = audio.currentTime + (delay ?? 0);
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, at);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), at + duration);
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + duration + 0.02);
    } catch {
      // Audio is decoration; a failure never breaks the game.
    }
  }

  const sounds = {
    plant() { tone(240, 170, 0.12, 'triangle', 0.16); },
    water() { tone(620, 280, 0.28, 'sine', 0.14); },
    harvest() { tone(523, 523, 0.1, 'triangle', 0.16); tone(784, 784, 0.16, 'triangle', 0.16, 0.09); },
    coin() { tone(988, 988, 0.09, 'sine', 0.14); tone(1319, 1319, 0.14, 'sine', 0.14, 0.08); },
    buy() { tone(440, 440, 0.08, 'sine', 0.12); tone(660, 660, 0.12, 'sine', 0.12, 0.07); },
    error() { tone(150, 110, 0.14, 'square', 0.07); },
    day() { tone(392, 392, 0.12, 'sine', 0.1); },
    click() { tone(520, 520, 0.05, 'sine', 0.08); },
    season() { tone(523, 523, 0.1, 'triangle', 0.14); tone(659, 659, 0.1, 'triangle', 0.14, 0.1); tone(784, 784, 0.2, 'triangle', 0.14, 0.2); },
    clear() { tone(300, 420, 0.12, 'triangle', 0.12); },
  };

  return {
    play(name) {
      if (sounds[name]) sounds[name]();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
