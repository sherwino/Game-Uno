// The scoreboard: the only thing in the game that talks to another server.
// It sends a score when the player posts one, and a bare count of fights started.
// No cookies, ids or analytics. If it's unreachable, the game carries on without it.
import { SCOREBOARD } from './config.js';

const COUNT = 'last-action-hero.unsent';
// Local copies and forks can show the board but don't add to the count.
const live = () => !!SCOREBOARD && location.hostname === 'sherwino.github.io';
export const online = () => !!SCOREBOARD;

const call = async (path, data) => {
  const r = await fetch(`${SCOREBOARD}/api/${path}`, { method: data ? 'POST' : 'GET', body: data && JSON.stringify(data), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || 'unavailable'); return j;
};
export const getBoard = () => call('board');
export const postScore = (entry) => call('score', entry);

let sent = false;
const unsent = () => { try { return Math.min(50, +localStorage.getItem(COUNT) || 0); } catch { return 0; } };
const keep = (n) => { try { localStorage.setItem(COUNT, n); } catch { /* private mode */ } };
function flush() { const n = unsent(); if (n && navigator.sendBeacon(`${SCOREBOARD}/api/play`, JSON.stringify({ n }))) keep(0); }
// The first fight of a visit is sent straight away; the rest go together when you leave.
export function countPlay() { if (!live()) return; keep(unsent() + 1); if (!sent) { sent = true; flush(); addEventListener('pagehide', flush); } }
