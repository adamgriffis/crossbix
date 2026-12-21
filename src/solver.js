// Crossbik's solver: the fewest moves from a board to the solved grid. The generator proves par with it, and the page uses the same
// code for the "Moves left" counter, so the two can never disagree.
// Goal side: a breadth-first table of every board within G moves of the solution (keyed by a 53-bit Zobrist hash).
// Start side: a depth-first search with a canonical move order. Moves on different lines of one axis commute, so a run of
// same-axis moves goes in increasing line order, and the same line twice in a row is merged (a shorter path exists).
// Step days (unit metric) only use one-square moves, and a line may repeat the same one-square move.
// `lines` (a Set like {'r0','c3'}) restricts the search to some lines. The generator uses it to find a path over the scrambled lines.
(function (root) {
  const E = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./engine.js') : root.CrossbikEngine;
  const { apply } = E;
  function movesList(n, unit, lines) {
    const ms = [];
    for (const axis of ['r', 'c']) for (let line = 0; line < n; line++) {
      if (lines && !lines.has(axis + line)) continue;
      for (let k = 1; k < n; k++) if (!unit || k === 1 || k === n - 1) ms.push({ axis, line, k });
    }
    return ms;
  }
  const canFollow = (prev, m, unit) => !prev || prev.axis !== m.axis || m.line > prev.line || (unit && m.line === prev.line && m.k === prev.k);
  let Z1 = null, Z2 = null;
  function zob(N) {
    if (Z1 && Z1.length >= N * 128) return;
    let s = 987654321;
    const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0); };
    Z1 = new Uint32Array(N * 128); Z2 = new Uint32Array(N * 128);
    for (let i = 0; i < N * 128; i++) { Z1[i] = r(); Z2[i] = r() & 0x1fffff; }
  }
  const key = (h1, h2) => h1 * 2097152 + h2;
  function hashStr(g) { let h1 = 0, h2 = 0; for (let i = 0; i < g.length; i++) { const c = g.charCodeAt(i); h1 ^= Z1[i * 128 + c]; h2 ^= Z2[i * 128 + c]; } return key(h1 >>> 0, h2); }
  function goalTable(sol, n, G, unit = false, lines = null) {
    zob(36);
    const ms = movesList(n, unit, lines), dist = new Map([[hashStr(sol), 0]]);
    let frontier = [sol];
    for (let d = 1; d <= G; d++) {
      const next = [];
      for (const g of frontier) for (const m of ms) { const h = apply(g, n, m), k = hashStr(h); if (!dist.has(k)) { dist.set(k, d); if (d < G) next.push(h); } }
      frontier = next;
    }
    return { dist, G, unit, lines, n, sol };
  }
  const lookup = (T, g) => T.dist.get(hashStr(g));
  function Searcher(start, n) {
    const a = new Uint8Array(n * n); let h1 = 0, h2 = 0;
    for (let i = 0; i < n * n; i++) { a[i] = start.charCodeAt(i); h1 ^= Z1[i * 128 + a[i]]; h2 ^= Z2[i * 128 + a[i]]; }
    const tmp = new Uint8Array(n), idx = new Int32Array(n);
    function rot(axis, line, k) {
      for (let j = 0; j < n; j++) { idx[j] = axis === 'r' ? line * n + j : j * n + line; tmp[j] = a[idx[j]]; }
      for (let j = 0; j < n; j++) { const p = idx[j], o = a[p]; h1 ^= Z1[p * 128 + o]; h2 ^= Z2[p * 128 + o]; }
      for (let j = 0; j < n; j++) { const p = idx[(j + k) % n]; a[p] = tmp[j]; }
      for (let j = 0; j < n; j++) { const p = idx[j], v = a[p]; h1 ^= Z1[p * 128 + v]; h2 ^= Z2[p * 128 + v]; }
    }
    return { rot, key: () => key(h1 >>> 0, h2) };
  }
  // The fewest moves from `start` to the solution, or Infinity if more than maxPar.
  function par(start, n, maxPar, T) {
    const d0 = lookup(T, start); if (d0 !== undefined) return d0;
    const ms = movesList(n, T.unit, T.lines), S = Searcher(start, n), G = T.G;
    for (let L = G + 1; L <= maxPar; L++) {
      const D = L - G; let found = false;
      (function dfs(depth, prev) {
        if (depth === D) { if (T.dist.get(S.key()) === G) found = true; return; }
        for (const m of ms) { if (!canFollow(prev, m, T.unit)) continue; S.rot(m.axis, m.line, m.k); dfs(depth + 1, m); S.rot(m.axis, m.line, n - m.k); if (found) return; }
      })(0, null);
      if (found) return L;
    }
    return Infinity;
  }
  // True when no way from `start` to `sol` takes fewer than `p` moves over every row and column. It builds every board near each end and
  // checks that the two sets never meet. The inverse of a move costs the same, so both tables grow with the same moves. Much quicker
  // than par() on the long step days.
  function noShorter(start, sol, n, p, unit) {
    const a = Math.floor((p - 1) / 2), A = goalTable(start, n, a, unit, null).dist, B = goalTable(sol, n, p - 1 - a, unit, null).dist;
    for (const k of A.keys()) if (B.has(k)) return false;
    return true;
  }
  // One shortest solution, as a list of moves (null if par is not `p`).
  function path(start, sol, n, p, T) {
    const ms = movesList(n, T.unit, T.lines), seq = []; let g = start;
    for (let left = p; left > 0; left--) {
      let stepped = false;
      for (const m of ms) { const h = apply(g, n, m); if (par(h, n, left - 1, T) === left - 1) { seq.push(m); g = h; stepped = true; break; } }
      if (!stepped) return null;
    }
    return g === sol ? seq : null;
  }
  const lineSet = free => new Set([...free.r.map(i => 'r' + i), ...free.c.map(i => 'c' + i)]);
  // "Moves left" for a day: the fewest moves from a board to the solution over every row and column, counted the way the day counts.
  // Built once per day; call left(board, cap) after each move. Past `cap` it answers Infinity (shown as "cap+").
  function movesLeft(day) {
    const n = day.size, unit = day.metric === 'steps';
    const G = unit ? Math.max(3, Math.min(5, Math.floor(day.par / 2))) : 3; // the longer step-day pars need a deeper table
    const T = goalTable(day.solution, n, G, unit, null);
    return (board, cap) => par(board, n, cap, T);
  }
  const api = { movesList, goalTable, lookup, par, noShorter, path, lineSet, movesLeft, canFollow };
  if (typeof module !== 'undefined') module.exports = api; else root.CrossbikSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
