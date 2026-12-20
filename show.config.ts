/**
 * Change a name here and it changes everywhere: on the site, in what the host
 * says, and on the phone. Every call ends at the cooker's third whistle.
 */
export const SHOW = {
  name: 'Third Whistle',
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
