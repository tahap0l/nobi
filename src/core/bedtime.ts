// When "good night" is the end of a day.

/** From this hour on; and until that one the day before hasn't ended for whoever is still up. */
const FROM = 18;
const UNTIL = 5;

export const isPastMidnight = (at: Date): boolean => at.getHours() < UNTIL;
export const isBedtime = (at: Date): boolean => at.getHours() >= FROM || isPastMidnight(at);
