// Steps from Free Exercise DB (public domain): https://github.com/yuhonas/free-exercise-db
// Pictures from TalktoFit 3D Exercises (MIT): https://github.com/cihataykas/talktofit-3d-exercises
// pictures.json maps our exercise ids to theirs. /public/ex3d holds, for each of those, a round
// thumbnail, a still picture (first frame) and the files of the moving 3D figure.
import data from './howto.json';
import pictures from './pictures.json';

interface HowTo {
  steps: string[];
  primary: string[];
  secondary: string[];
}
const HOWTO = data as Record<string, HowTo>;

export const howTo = (exerciseId: string): HowTo | undefined => HOWTO[exerciseId];

export const EX3D = '/ex3d';
const PICTURES = pictures.exercises as Record<string, string>;
const MUSCLES = pictures.muscles as Record<string, number[]>;
export const exThumb = (exerciseId: string) => {
  const id = PICTURES[exerciseId];
  return id ? `${EX3D}/thumb/${id}.webp` : null;
};
/** The still picture, the 3D clip, and how hard each of its muscles works (0 to 1). */
export const exPicture = (exerciseId: string) => {
  const id = PICTURES[exerciseId];
  return id ? { clip: id, still: `${EX3D}/poster/${id}.webp`, muscles: MUSCLES[id] ?? [] } : null;
};
