/** White letters are readable on all of these. */
const COLOURS = ['#1d5fa8', '#7a3fa0', '#a8471b', '#0e7068', '#a82b63', '#4f6414', '#5a55b8', '#7c5410']

/** A fan always gets the same colour, in the chat and on the leaderboard. */
export const fanColour = (userId: number) => COLOURS[userId % COLOURS.length]
