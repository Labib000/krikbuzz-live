// Fictional teams and players, in batting order. The last five are the bowlers.
export const TEAMS = {
  A: {
    name: 'Mumbai Meteors',
    players: ['A. Rao', 'K. Bedi', 'S. Pillai', 'R. Dsouza', 'V. Menon', 'J. Khanna', 'T. Bose', 'N. Gill', 'P. Sethi', 'M. Farooqi', 'D. Naik'],
  },
  B: {
    name: 'Chennai Comets',
    players: ['L. Iyer', 'H. Varma', 'B. Reddy', 'F. Ansari', 'G. Nair', 'O. Mathew', 'C. Prasad', 'W. Lobo', 'Y. Chauhan', 'E. Thomas', 'I. Kazi'],
  },
} as const;

/** Team A bats in odd innings, team B in even ones. */
export function teamsFor(innings: number) {
  return innings % 2 === 1
    ? { batting: TEAMS.A, bowling: TEAMS.B }
    : { batting: TEAMS.B, bowling: TEAMS.A };
}
