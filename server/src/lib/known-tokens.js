import { q } from '../db/index.js';

const TABLES = ['orders', 'custom_requests', 'bride_requests', 'sourcing_requests'];
/** Which of these tokens open something real. */
export function knownTokens(tokens) {
  if (!tokens.length) return [];
  const have = new Set(q.all("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r.name)); const marks = tokens.map(() => '?').join(',');
  return TABLES.filter((t) => have.has(t)).flatMap((t) => q.all(`SELECT track_token FROM ${t} WHERE track_token IN (${marks})`, tokens).map((r) => r.track_token));
}

