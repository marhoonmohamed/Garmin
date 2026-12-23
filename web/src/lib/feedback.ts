// Haptic and sound feedback. Web pages on iPhone can't call vibrate(), but tapping
// the label of a hidden iOS "switch" checkbox gives a real haptic tick (iOS 18 to 26.4).
// From iOS 26.5 only a real finger tap on the label works: use <TapHaptic /> for buttons.
let label: HTMLLabelElement | null = null;

function ensureSwitch() {
  if (label) return label;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.id = 'haptic-switch';
  label = document.createElement('label');
  label.htmlFor = input.id;
  for (const el of [input, label]) {
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, { position: 'fixed', left: '-100px', top: '0', opacity: '0', pointerEvents: 'none' });
    document.body.appendChild(el);
  }
  return label;
}

/** One haptic tick. Must run inside a tap handler to work on iPhone. */
export function haptic() {
  try {
    if (navigator.vibrate) navigator.vibrate(30);
    ensureSwitch().click();
  } catch {
    /* not supported */
  }
}

/** Celebration for a personal record: three ticks and a rising chime. */
export function celebrate() {
  haptic();
  setTimeout(haptic, 140);
  setTimeout(haptic, 280);
  navigator.vibrate?.([80, 60, 80, 60, 160]);
  try {
    const ctx = new AudioContext();
    [660, 880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.12);
      o.stop(ctx.currentTime + i * 0.12 + 0.26);
    });
  } catch {
    /* audio not available */
  }
}
