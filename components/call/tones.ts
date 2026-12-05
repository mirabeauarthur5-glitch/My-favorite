/*
  Sonneries des appels, jouées avec WebAudio (aucun fichier à télécharger).
  - ring() : sonnerie d'appel entrant, deux notes douces qui se répètent.
  - ringback() : tonalité « ça sonne » côté appelant, plus discrète.
  Les navigateurs exigent un geste avant de jouer du son : unlock() au premier toucher.
*/
export type Tones = { unlock: () => void; ring: () => void; ringback: () => void; stop: () => void };

export function createTones(): Tones {
  let ctx: AudioContext | null = null;
  let loop: ReturnType<typeof setInterval> | null = null;
  let gain: GainNode | null = null;

  const ensure = () => {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  };

  const note = (freq: number, at: number, dur: number, vol: number) => {
    const c = ensure();
    if (!c) return;
    if (!gain) {
      gain = c.createGain();
      gain.connect(c.destination);
    }
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    const t = c.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(gain);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  const stop = () => {
    if (loop) clearInterval(loop);
    loop = null;
  };

  return {
    unlock: () => {
      ensure();
    },
    ring: () => {
      stop();
      const play = () => {
        note(659, 0, 0.35, 0.22);
        note(784, 0.4, 0.5, 0.22);
        note(659, 1.0, 0.35, 0.18);
        note(784, 1.4, 0.6, 0.18);
      };
      play();
      loop = setInterval(play, 3200);
    },
    ringback: () => {
      stop();
      const play = () => {
        note(440, 0, 0.9, 0.06);
        note(480, 0, 0.9, 0.05);
      };
      play();
      loop = setInterval(play, 3000);
    },
    stop,
  };
}
