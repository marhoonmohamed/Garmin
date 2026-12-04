// Exercise pictures and steps from Free Exercise DB (public domain, Unlicense):
// https://github.com/yuhonas/free-exercise-db. Images are resized copies in /public/ex.
import data from './howto.json';

interface HowTo {
  img: string;
  steps: string[];
  primary: string[];
  secondary: string[];
}
const HOWTO = data as Record<string, HowTo>;

export const howTo = (exerciseId: string): HowTo | undefined => HOWTO[exerciseId];
export const exImage = (exerciseId: string, frame: 0 | 1 = 0) => {
  const h = HOWTO[exerciseId];
  return h ? `/ex/${h.img}-${frame}.jpg` : null;
};
