import { useEffect, useRef, useState } from 'react';
import { EX3D, exPicture } from '../lib/howto';

/**
 * The exercise as a moving 3D figure: swipe sideways to turn it. The still picture shows until the
 * 3D files are in, and stays when they can't load (weak signal in the gym, no WebGL).
 */
export function ExercisePicture({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const picture = exPicture(id);
  const clip = picture?.clip;

  useEffect(() => {
    const el = canvas.current;
    if (!clip || !el) return;
    let gone = false;
    let stop = () => {};
    setReady(false);
    void (async () => {
      try {
        const { ExercisePlayer } = await import('../player3d');
        if (gone) return;
        const player = new ExercisePlayer(el, { data: EX3D });
        stop = () => player.dispose();
        const shown = await player.load(clip, 'male', exPicture(id)?.muscles);
        if (shown && !gone) setReady(true);
      } catch {
        // The still picture stays.
      }
    })();
    return () => {
      gone = true;
      stop();
    };
  }, [id, clip]);

  if (!picture) return null;
  return (
    <div className="ex-picture">
      <img src={picture.still} alt="" />
      {/* A canvas can't be used again after its player is gone, so each exercise gets its own. */}
      <canvas key={clip} ref={canvas} className={ready ? 'on' : ''} />
    </div>
  );
}
