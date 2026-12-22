// Shared helpers: group counters (Upstash Redis REST) and Telegram calls.
// Files starting with "_" are not exposed as endpoints by Vercel.

const GROUPS = ['A', 'B', 'C'];
const CAP = () => Math.max(1, parseInt(process.env.GROUP_CAPACITY || '15', 10) || 15);

function creds() {
  return {
    url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
    tok: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
  };
}
// Local dev (no Vercel) may use memory. On Vercel, a database is required.
const enabled = () => { const c = creds(); return !!(c.url && c.tok) || !process.env.VERCEL; };

const mem = new Map();
async function redis(...a) {
  const c = creds();
  if (c.url && c.tok) {
    const r = await fetch(c.url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + c.tok, 'content-type': 'application/json' },
      body: JSON.stringify(a)
    });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    return j.result;
  }
  const [op, k, v] = a;
  if (op === 'GET') return mem.has(k) ? String(mem.get(k)) : null;
  if (op === 'SET') { mem.set(k, String(v)); return 'OK'; }
  if (op === 'INCR') { const n = (+mem.get(k) || 0) + 1; mem.set(k, String(n)); return n; }
  if (op === 'DECR') { const n = (+mem.get(k) || 0) - 1; mem.set(k, String(n)); return n; }
  throw new Error('unsupported');
}

// { A: {count, cap, closed, open, left}, B: {...} } or null when no database
async function status() {
  if (!enabled()) return null;
  const out = {};
  for (const g of GROUPS) {
    const [c, x, cap] = await Promise.all([
      redis('GET', 'nfpl:count:' + g), redis('GET', 'nfpl:closed:' + g), redis('GET', 'nfpl:cap:' + g)
    ]);
    const count = Math.max(0, +c || 0), capN = +cap || CAP(), closed = x === '1';
    out[g] = { count, cap: capN, closed, open: !closed && count < capN, left: Math.max(0, capN - count) };
  }
  return out;
}
const publicStatus = st => st && Object.fromEntries(GROUPS.map(g => [g, { open: st[g].open, left: st[g].left }]));

async function tg(token, method, body) {
  const r = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  return r.json();
}

module.exports = { GROUPS, CAP, enabled, redis, status, publicStatus, tg };
