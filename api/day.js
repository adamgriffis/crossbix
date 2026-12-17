// GET /api/day?tz=<IANA zone>: today's puzzle by the server's clock, in the player's time zone. No date can be asked for.
const { today } = require('../src/days.js');
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const tz = typeof req.query?.tz === 'string' ? req.query.tz.slice(0, 64) : 'UTC';
  res.status(200).json(today(tz));
};
