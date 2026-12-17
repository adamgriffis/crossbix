// The server side of Daily Games Tracker sync, as a CommonJS port of the shared handler in vendor/daily-games-sync/server.js
// (the same checks and the same calls; the shared file is an ES module and this game's functions are CommonJS).
// It takes a list of finished days and a signed-in player's token, reads the player's sync switch (`dgt_sync`) with their own
// token, and if it is on posts each day to the tracker with DGT_KEY, stopping at the first refusal.
const TRACKER_RESULTS = 'https://daily-game-tracker-rb.web.app/api/results';
const RESULT_MAX = 2000, DAYS_MAX = 100;

function readDay(value) {
  if (typeof value !== 'object' || value === null) return null;
  const { date, result } = value;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return null;
  if (typeof result !== 'string' || result.trim() === '' || result.length > RESULT_MAX) return null;
  return { date, result };
}
function readDays(value) {
  const days = typeof value === 'object' && value !== null ? value.days : undefined;
  if (!Array.isArray(days) || days.length === 0 || days.length > DAYS_MAX) return null;
  const read = days.map(readDay);
  return read.every(d => d !== null) ? read : null;
}
const trackerBody = (email, gameUrl, gameName, day) => ({ email, gameUrl, gameName, date: day.date, result: day.result });

function createResultsHandler({ gameUrl, gameName, fetchImpl = fetch, env = process.env }) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return void res.status(405).json({ error: 'Use POST.' });
    const auth = req.headers.authorization;
    const token = typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const days = readDays(req.body);
    if (!token || !days) return void res.status(400).json({ error: 'Send a sign-in token and the days to send.' });
    const supabaseUrl = env.VITE_ACCOUNT_SUPABASE_URL, supabaseKey = env.VITE_ACCOUNT_SUPABASE_KEY, trackerKey = env.DGT_KEY;
    if (!supabaseUrl || !supabaseKey || !trackerKey) return void res.status(500).json({ error: 'Not set up on this copy of the site.' });
    try {
      const signedIn = await fetchImpl(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, authorization: `Bearer ${token}` } });
      if (!signedIn.ok) return void res.status(401).json({ error: 'Sign in again.' });
      const { id, email } = await signedIn.json();
      if (!id || !email) return void res.status(200).json({ dates: [], reason: 'no-email' });
      const switchRes = await fetchImpl(`${supabaseUrl}/rest/v1/dgt_sync?player=eq.${encodeURIComponent(id)}&select=enabled`, { headers: { apikey: supabaseKey, authorization: `Bearer ${token}`, accept: 'application/json' } });
      if (!switchRes.ok) return void res.status(502).json({ dates: [], reason: 'account' });
      const rows = await switchRes.json();
      if (!rows[0] || rows[0].enabled !== true) return void res.status(200).json({ dates: [], reason: 'off' });
      const dates = [];
      for (const day of days) {
        const tracker = await fetchImpl(TRACKER_RESULTS, { method: 'POST', headers: { authorization: `Bearer ${trackerKey}`, 'content-type': 'application/json' }, body: JSON.stringify(trackerBody(email, gameUrl, gameName, day)) });
        if (!tracker.ok) { console.error('Daily Games Tracker refused a result', tracker.status); return void res.status(502).json({ dates, reason: 'tracker', status: tracker.status }); }
        dates.push(day.date);
      }
      return void res.status(200).json({ dates });
    } catch (error) {
      console.error('Sending to Daily Games Tracker failed', error);
      return void res.status(502).json({ dates: [], reason: 'network' });
    }
  };
}
module.exports = { TRACKER_RESULTS, readDays, readDay, trackerBody, createResultsHandler };
