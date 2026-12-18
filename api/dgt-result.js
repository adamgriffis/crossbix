// POST /api/dgt-result: sends the signed-in player's finished day to Daily Games Tracker, if they have switched the sync on at
// login.adamgriffis.me. The handler is the shared one (src/dgt-server.js); this file says which game it is.
const { createResultsHandler } = require('../src/dgt-server.js');
module.exports = createResultsHandler({ gameUrl: 'https://crossbiks.adamgriffis.me/', gameName: 'Crossbik’s' });
