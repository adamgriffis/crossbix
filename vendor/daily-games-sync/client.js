// The browser side of Daily Games Tracker sync: sends the days a signed-in player has finished that the tracker has not
// taken from this device yet. The game picks the days (usually today's only) and the text of each; this keeps the list
// of days the tracker has taken, per player, in the game's storage, so each day is sent once.
//
//   import { sendPendingResults } from '../vendor/daily-games-sync/client.js';
//   await sendPendingResults({ player: user.id, days, getToken, storageKey: 'mygame:dgt-sent' });
//
// `days` is [{ date, result }]. `getToken` returns the player's sign-in token, or null when there is none.

/** The days the tracker has taken from this device for this player. */
/** @param {KeyValueStorage} storage */
export function sentDays(storage, storageKey, player) {
  try {
    const kept = JSON.parse(storage.getItem(storageKey) ?? 'null');
    if (kept?.player === player && Array.isArray(kept.dates)) return new Set(kept.dates.filter((date) => typeof date === 'string'));
  } catch {
    // Nothing kept.
  }
  return new Set();
}

/**
 * Where the days taken are kept: the browser's localStorage, or any store with these three methods.
 * @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void }} KeyValueStorage
 */

/** How long a send may take before it is given up (a stuck request must not hold up the account's sync). */
export const SEND_TIMEOUT_MS = 15000;

/**
 * Sends the days not yet taken. Returns the dates the tracker took this time. Never throws and never hangs: a failure,
 * a refusal or a request that runs past `timeoutMs` returns what was taken so far (nothing), and the days are tried
 * again at the next call.
 *
 * @param {{ player: string, days: { date: string, result: string }[], getToken: () => Promise<string | null>, storageKey: string, storage?: KeyValueStorage, endpoint?: string, fetchImpl?: typeof fetch, timeoutMs?: number }} args
 * @returns {Promise<string[]>}
 */
export async function sendPendingResults({
  player,
  days,
  getToken,
  storageKey,
  storage = globalThis.localStorage,
  endpoint = '/api/dgt-result',
  fetchImpl = globalThis.fetch,
  timeoutMs = SEND_TIMEOUT_MS,
}) {
  try {
    const sent = sentDays(storage, storageKey, player);
    const pending = days.filter((day) => !sent.has(day.date));
    if (pending.length === 0) return [];
    const token = await getToken();
    if (!token) return [];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ days: pending }),
        signal: controller.signal,
      });
      if (!res.ok) return [];
      const { dates } = await res.json();
      if (!Array.isArray(dates)) return [];
      const took = dates.filter((date) => typeof date === 'string');
      for (const date of took) sent.add(date);
      try {
        storage.setItem(storageKey, JSON.stringify({ player, dates: [...sent] }));
      } catch {
        // Sent again next time.
      }
      return took;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Offline, timed out, or no sign-in: nothing taken, tried again at the next call.
    return [];
  }
}
