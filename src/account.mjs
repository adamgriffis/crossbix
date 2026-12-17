// The shared Griffis account (login.adamgriffis.me) in the page, as a browser bundle (scripts/build.js -> dist/account.js).
// It finds out who is signed in, draws the Sign in chip, keeps each day's first result with the account (`game_stats` row `crossbix`: { v: 1, results: { date: { moves, par } }, summary }), and sends today's finished result to Daily Games Tracker through /api/dgt-result.
// Without VITE_ACCOUNT_SUPABASE_URL and VITE_ACCOUNT_SUPABASE_KEY at build time the account is off: no chip, no network calls.
import { createClient } from '@supabase/supabase-js';
import { sendTodayResult, savePendingResult } from '../vendor/daily-games-sync/pending.js';

export const GAME_ID = 'crossbix';
const URL_ = typeof __SUPABASE_URL__ === 'string' ? __SUPABASE_URL__ : '';
const KEY = typeof __SUPABASE_KEY__ === 'string' ? __SUPABASE_KEY__ : '';
const LOGIN_URL = 'https://login.adamgriffis.me';
const PROVIDERS = ['google', 'discord'];
const STATE_KEY = 'crossbix.signin_state', SYNCED_KEY = 'crossbix.synced-with', RESULTS_KEY = 'crossbix.results';
const PENDING_KEY = 'crossbix.dgt-pending', SENT_KEY = 'crossbix.dgt-sent';

// ---- Results: one per day, the first finished result of that day ----
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T12:00:00Z'));
const count = n => Number.isInteger(n) && n >= 0 && n < 10000;
export function validResult(r) {
  return !!r && typeof r === 'object' && Number.isInteger(r.moves) && r.moves >= 1 && r.moves < 1000 && Number.isInteger(r.par) && r.par >= 1 && r.par < 1000 && r.moves >= r.par;
}
const cleanResult = r => ({ moves: r.moves, par: r.par });
export function cleanResults(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [d, r] of Object.entries(raw)) if (isDate(d) && validResult(r)) out[d] = cleanResult(r);
  return out;
}
export const mergeResults = (first, second) => ({ ...second, ...first });
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export function streakSummary(all) {
  const days = Object.keys(all).sort();
  let run = 0, best = 0, prev = null;
  for (const d of days) { run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return { streak: run, best, lastDate: prev };
}
const switched = (last, player) => last !== null && last !== player;
export const syncMerge = (theirs, local, last, player) => mergeResults(theirs, switched(last, player) ? {} : local);
export const syncKeep = (merged, localNow, last, player) => switched(last, player) ? merged : mergeResults(merged, localNow);
export function loadResults() { try { return cleanResults(JSON.parse(localStorage.getItem(RESULTS_KEY) || 'null')); } catch (e) { return {}; } }
export function saveResults(all) { try { localStorage.setItem(RESULTS_KEY, JSON.stringify(all)); } catch (e) { /* storage refused */ } }

// ---- Signing in: send the player to the sign-in site with a random state, and finish on the way back ----
export const newState = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
export const continueUrl = (returnTo, state) => { const u = new URL('/continue', LOGIN_URL); u.searchParams.set('game', GAME_ID); u.searchParams.set('return', returnTo); u.searchParams.set('state', state); return u.href; };
export function readHandback(href, sent) {
  const url = new URL(href), asked = url.searchParams.get('signin'), state = url.searchParams.get('signin_state');
  if (asked === null && state === null) return { provider: null, now: false, clean: null };
  url.searchParams.delete('signin'); url.searchParams.delete('signin_state');
  const provider = PROVIDERS.includes(asked) && sent !== null && state === sent ? asked : null;
  return { provider, now: asked === 'go' && state === null, clean: url.href };
}
const avatarUrl = id => { const safe = /^[a-z]{1,16}:[A-Za-z0-9]{1,24}(:[A-Za-z0-9]{1,24})?$/.test(id) ? id : 'ball:space'; return `${LOGIN_URL}/avatars/${safe.split(':').join('/')}.png`; };

let state = { kind: URL_ && KEY ? 'loading' : 'off' };
let started = false, client = null, syncing = Promise.resolve();
const chips = new Set(), listeners = new Set();
const set = next => { state = next; for (const draw of chips) draw(); };
const getClient = () => client || (client = createClient(URL_, KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } }));
const session = () => { try { return window.sessionStorage; } catch (e) { return null; } };

export async function startAccount() {
  if (started || state.kind === 'off') return;
  started = true;
  try {
    const back = readHandback(window.location.href, session() && session().getItem(STATE_KEY));
    if (back.clean) { history.replaceState(history.state, '', back.clean); session() && session().removeItem(STATE_KEY); }
    const supabase = getClient();
    if (back.provider && back.clean) {
      set({ kind: 'signingIn' });
      const { error } = await supabase.auth.signInWithOAuth({ provider: back.provider, options: { redirectTo: back.clean } });
      if (error) set({ kind: 'signedOut' });
      return;
    }
    const { data } = await supabase.auth.getSession();
    const user = data.session && data.session.user;
    if (!user && back.now) return signIn();
    if (!user) return set({ kind: 'signedOut' });
    const { data: row, error } = await supabase.from('profiles').select('username, avatar').eq('id', user.id).maybeSingle();
    const profile = row && typeof row.username === 'string' && typeof row.avatar === 'string' ? { username: row.username, avatar: row.avatar } : null;
    set({ kind: 'signedIn', userId: user.id, profile, unknown: !!error });
    void syncResults();
  } catch (e) { set({ kind: 'signedOut' }); }
}
function signIn() {
  const sent = newState();
  try { window.sessionStorage.setItem(STATE_KEY, sent); } catch (e) { return; }
  set({ kind: 'signingIn' });
  window.location.assign(continueUrl(window.location.href, sent));
}
async function signOut() {
  if (state.kind !== 'signedIn') return;
  try { await getClient().auth.signOut({ scope: 'local' }); } finally { set({ kind: 'signedOut' }); }
}
export function mountAccountChip(el) {
  const draw = () => {
    el.replaceChildren();
    el.hidden = state.kind === 'off' || state.kind === 'loading';
    if (state.kind === 'signingIn') el.textContent = 'Signing in…';
    else if (state.kind === 'signedOut') {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.signin = '1'; b.textContent = 'Sign in'; b.addEventListener('click', signIn); el.append(b);
    } else if (state.kind === 'signedIn') {
      const a = document.createElement('a'); a.href = LOGIN_URL; a.className = 'chip'; a.title = 'Your account, for every game';
      if (state.profile) { const img = document.createElement('img'); img.src = avatarUrl(state.profile.avatar); img.alt = ''; img.width = 20; img.height = 20; img.style.cssText = 'border-radius:50%;vertical-align:-5px;margin-right:6px'; a.append(img, document.createTextNode(state.profile.username)); }
      else a.textContent = state.unknown ? 'Your account' : 'Choose a name';
      const out = document.createElement('button'); out.type = 'button'; out.className = 'chip k'; out.textContent = 'Sign out'; out.addEventListener('click', () => void signOut());
      el.append(a, out);
    }
  };
  chips.add(draw); draw(); void startAccount();
  return () => void chips.delete(draw);
}
if (typeof window !== 'undefined') window.addEventListener('pageshow', e => { if (e.persisted && state.kind === 'signingIn') set({ kind: 'signedOut' }); });

export function syncResults() { syncing = syncing.then(syncOnce).catch(() => undefined); return syncing; }
async function syncOnce() {
  if (state.kind !== 'signedIn') return;
  const player = state.userId, supabase = getClient();
  const { data, error } = await supabase.from('game_stats').select('stats').eq('player', player).eq('game', GAME_ID).maybeSingle();
  if (error) return;
  const theirs = cleanResults(data && data.stats && data.stats.results);
  let last = null; try { last = localStorage.getItem(SYNCED_KEY); } catch (e) { /* no storage */ }
  const merged = syncMerge(theirs, loadResults(), last, player);
  const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const summary = streakSummary(merged);
  if (!same(merged, theirs) || JSON.stringify(data && data.stats && data.stats.summary) !== JSON.stringify(summary)) {
    const { error: put } = await supabase.rpc('put_game_stats', { for_game: GAME_ID, new_stats: { v: 1, results: merged, summary } });
    if (put) return;
  }
  const keep = syncKeep(merged, loadResults(), last, player), changed = !same(keep, loadResults());
  saveResults(keep);
  try { localStorage.setItem(SYNCED_KEY, player); } catch (e) { /* merges again next time */ }
  if (changed) for (const l of listeners) l();
  void sendTodayResult({ player, today: window.__crossbixToday ? window.__crossbixToday() : '', pendingKey: PENDING_KEY, sentKey: SENT_KEY, storage: localStorage, getToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null });
}

/** Called by the page when today's result is final: keeps it on the device (first result of the day wins), queues the share text for the tracker, then syncs. */
export function finishDay(date, result, shareText) {
  const all = loadResults();
  if (!all[date] && validResult(result)) { all[date] = cleanResult(result); saveResults(all); }
  savePendingResult(localStorage, PENDING_KEY, { date, result: shareText });
  void syncResults();
}
export const onAccountResults = l => { listeners.add(l); return () => void listeners.delete(l); };
if (typeof window !== 'undefined') window.CrossbikAccount = { mountAccountChip, finishDay, syncResults, loadResults, onAccountResults, GAME_ID, state: () => state.kind };
