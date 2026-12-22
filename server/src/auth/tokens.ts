import jwt from 'jsonwebtoken';

const EXPIRES_IN = '7d';

/** The token holds only the user id. The role is read from the database on each request. */
export function signToken(userId: number, secret: string): string {
  return jwt.sign({}, secret, { algorithm: 'HS256', subject: String(userId), expiresIn: EXPIRES_IN });
}

/** Returns the user id, or null if the token is forged, expired or malformed. */
export function verifyToken(token: string, secret: string): number | null {
  try {
    // Only HS256 is accepted, so a token claiming "no signature" is refused.
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    const id = Number(payload.sub);
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}
