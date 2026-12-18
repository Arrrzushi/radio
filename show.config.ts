/**
 * The names are yours to choose. Change them here and they change everywhere:
 * on the site, in what the host says, and on the phone.
 * "The Call-In Show" and "Manju" are plain working names, not final ones.
 */
export const SHOW = {
  name: 'The Call-In Show',
  host: 'Manju',
  /** How the Hindi voice should say the host's name. */
  hostInHindi: 'मंजू',
  /** Used for "question of the day" and for times on the running order. */
  timeZone: 'Asia/Kolkata',
  /** Questions take turns, one a day, in this order. The ids are in src/questions.ts. */
  questions: ['ring', 'samosa', 'late'],
  /** Seconds between something being said on a call and anybody else hearing it. */
  delaySeconds: 5,
  /** How long a caller's name and opinion are kept after they last rang. */
  keepDays: 30,
};
