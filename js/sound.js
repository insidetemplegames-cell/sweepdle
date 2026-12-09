/**
 * Web Audio API による外部アセット不要のサウンド演出（コンボ連動ペンタトニック音階）
 */
window.MS = window.MS || {};

window.MS.Sound = (() => {
  let ctx = null;
  let enabled = true;

  // Cメジャーペンタトニック（2オクターブ以上）でコンボが上がるほど心地よく音階が上昇
  const PENTA_FREQ = [
    261.63, 293.66, 329.63, 392.00, 440.00,
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51, 1567.98
  ];

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'sine', gainPeak = 0.14, delay = 0) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;

    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playReveal(combo = 1, openedCount = 1) {
    const idx = Math.min(Math.max(combo - 1, 0), PENTA_FREQ.length - 1);
    const freq = PENTA_FREQ[idx];
    playTone(freq, 0.13, 'triangle', 0.13);
    // 連鎖オープン時は軽いハーモニーを重ねる
    if (openedCount >= 4) {
      const chordIdx = Math.min(idx + 2, PENTA_FREQ.length - 1);
      playTone(PENTA_FREQ[chordIdx], 0.16, 'sine', 0.09, 0.035);
    }
  }

  function playChord(combo = 1, openedCount = 1) {
    const idx = Math.min(Math.max(combo - 1, 0), PENTA_FREQ.length - 1);
    playTone(PENTA_FREQ[idx], 0.14, 'triangle', 0.14);
    const nextIdx = Math.min(idx + 2, PENTA_FREQ.length - 1);
    playTone(PENTA_FREQ[nextIdx], 0.18, 'sine', 0.11, 0.03);
    if (openedCount >= 5) {
      const topIdx = Math.min(idx + 4, PENTA_FREQ.length - 1);
      playTone(PENTA_FREQ[topIdx], 0.22, 'sine', 0.08, 0.065);
    }
  }

  function playFlag(placed) {
    if (placed) {
      playTone(520, 0.07, 'square', 0.06);
      playTone(680, 0.07, 'square', 0.05, 0.03);
    } else {
      playTone(420, 0.06, 'square', 0.05);
    }
  }

  function playScanner() {
    playTone(440, 0.12, 'sine', 0.12, 0);
    playTone(659.25, 0.14, 'sine', 0.12, 0.07);
    playTone(987.77, 0.24, 'triangle', 0.11, 0.14);
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone(f, 0.26, 'triangle', 0.14, i * 0.08);
    });
  }

  function playBoom() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;

    // 低音インパクト
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.38);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function isEnabled() {
    return enabled;
  }

  return {
    playReveal,
    playChord,
    playFlag,
    playScanner,
    playWin,
    playBoom,
    setEnabled,
    isEnabled
  };
})();
