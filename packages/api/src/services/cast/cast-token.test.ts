import { describe, expect, it } from 'bun:test';
import { Database } from 'bun:sqlite';
import { applySchema } from '../../db.js';
import { CAST_TOKEN_TTL_MS, mintCastToken, verifyCastToken } from './cast-token.js';

function setup() {
  const db = new Database(':memory:');
  applySchema(db);
  db.run("INSERT INTO users (id, username, password_hash, role) VALUES ('u1', 'a', 'h', 'user')");
  const token = mintCastToken(db, 'secret', 'u1', '/api/stream/s1', 1000)!;
  return { db, token };
}

describe('cast token', () => {
  it('is valid for its user and path', () => {
    const { db, token } = setup();
    expect(verifyCastToken(db, 'secret', token, '/api/stream/s1', 2000)?.sub).toBe('u1');
  });

  it('is refused for another path, another secret, and after expiry', () => {
    const { db, token } = setup();
    expect(verifyCastToken(db, 'secret', token, '/api/stream/s2', 2000)).toBeNull();
    expect(verifyCastToken(db, 'other', token, '/api/stream/s1', 2000)).toBeNull();
    expect(
      verifyCastToken(db, 'secret', token, '/api/stream/s1', 1000 + CAST_TOKEN_TTL_MS),
    ).toBeNull();
  });

  it('dies with a password change or a disabled account', () => {
    const { db, token } = setup();
    db.run("UPDATE users SET password_hash = 'new'");
    expect(verifyCastToken(db, 'secret', token, '/api/stream/s1', 2000)).toBeNull();
    db.run("UPDATE users SET password_hash = 'h', status = 'disabled'");
    expect(verifyCastToken(db, 'secret', token, '/api/stream/s1', 2000)).toBeNull();
  });

  it('is not minted for an unknown user', () => {
    const { db } = setup();
    expect(mintCastToken(db, 'secret', 'nobody', '/api/stream/s1')).toBeNull();
  });
});
