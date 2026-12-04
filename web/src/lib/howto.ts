// Steps from Free Exercise DB (public domain): https://github.com/yuhonas/free-exercise-db
// Drawings from Everkinetic (CC BY-SA 4.0): https://github.com/everkinetic/data
// Each exercise has a start and end drawing in /public/ex/<id>-0.png and -1.png.
import data from './howto.json';
import drawings from './drawings.json';

interface HowTo {
  steps: string[];
  primary: string[];
  secondary: string[];
}
const HOWTO = data as Record<string, HowTo>;

export const howTo = (exerciseId: string): HowTo | undefined => HOWTO[exerciseId];
const DRAWINGS = drawings as Record<string, string>;
export const exImage = (exerciseId: string, frame: 0 | 1 = 0) => {
  const d = DRAWINGS[exerciseId];
  return d ? `/ex/${d}-${frame}.png` : null;
};
