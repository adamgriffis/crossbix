// A finished day kept until the tracker has taken it: its share text, saved when the day ends, and sent at the next sync
// while it is still today's puzzle. Storage is the game's own (the same one the other keys use).
import { sendPendingResults } from './client.js';

/**
 * @typedef {{ date: string, result: string }} PendingResult
 * @typedef {import('./client.js').KeyValueStorage} KeyValueStorage
 */

/**
 * Keeps the day's finished result. Returns false if the storage refused it.
 * @param {KeyValueStorage} storage
 * @param {string} pendingKey
 * @param {PendingResult} pending
 */
export function savePendingResult(storage, pendingKey, pending) {
  try {
    storage.setItem(pendingKey, JSON.stringify({ date: pending.date, result: pending.result }));
    return true;
  } catch {
    return false;
  }
}

/**
 * The kept result, or undefined when there is none or it is not a result.
 * @param {KeyValueStorage} storage
 * @param {string} pendingKey
 * @returns {PendingResult | undefined}
 */
export function loadPendingResult(storage, pendingKey) {
  try {
    const kept = JSON.parse(storage.getItem(pendingKey) ?? 'null');
    if (typeof kept?.date === 'string' && typeof kept.result === 'string') return { date: kept.date, result: kept.result };
  } catch {
    // Not a kept result.
  }
  return undefined;
}

/**
 * Sends the kept result if it is today's puzzle and not taken yet. Never throws. Returns the dates the tracker took.
 * @param {{ player: string, today: string, pendingKey: string, sentKey: string, storage: KeyValueStorage, getToken: () => Promise<string | null>, endpoint?: string, fetchImpl?: typeof fetch, timeoutMs?: number }} args
 * @returns {Promise<string[]>}
 */
export async function sendTodayResult({ player, today, pendingKey, sentKey, storage, getToken, endpoint, fetchImpl, timeoutMs }) {
  try {
    const pending = loadPendingResult(storage, pendingKey);
    if (!pending || pending.date !== today) return [];
    return await sendPendingResults({ player, days: [pending], getToken, storageKey: sentKey, storage, endpoint, fetchImpl, timeoutMs });
  } catch {
    return [];
  }
}
