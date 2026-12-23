import { useEffect, useRef } from 'react';

/**
 * Put inside a button (position: relative) to make the iPhone vibrate when it is tapped.
 * The tap lands on this label, bubbles to the button as usual, and then toggles a hidden
 * iOS "switch", which gives the haptic tick. Since iOS 26.5 the tap must be a real one, so
 * this can't be done from code. Calling preventDefault() in the button's onClick skips it.
 */
export function TapHaptic() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = input.current!;
    el.setAttribute('switch', '');
    // The switch's own click must not reach the button, or it would count as a second tap.
    const stop = (e: Event) => e.stopPropagation();
    el.addEventListener('click', stop);
    return () => el.removeEventListener('click', stop);
  }, []);
  return (
    <label className="tap-haptic" aria-hidden="true">
      <input ref={input} type="checkbox" />
    </label>
  );
}
