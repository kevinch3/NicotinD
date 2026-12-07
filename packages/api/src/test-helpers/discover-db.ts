import { Database } from 'bun:sqlite';
import { applySchema } from '../db.js';

/** A fresh in-memory database with the schema and two people, for the discover tests. */
export function discoverTestDb(): Database {
  const db = new Database(':memory:');
  db.run('PRAGMA foreign_keys=ON');
  applySchema(db);
  for (const [id, name] of [
    ['u1', 'ana'],
    ['u2', 'bo'],
  ]) {
    db.run(`INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, 'h', 'user')`, [
      id!,
      name!,
    ]);
  }
  return db;
}
