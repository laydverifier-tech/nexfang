// Vercel serverless function: receives a registration and saves it in a Google Sheet
// (through a Google Apps Script web app, see google-sheet/Code.gs).
// Environment variables (Vercel): SHEETS_WEBHOOK_URL, SHEETS_SECRET
// Optional Telegram alert + group panel: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID

const { status, publicStatus, redis } = require('./_lib');
const TG = 'https://api.telegram.org/bot';
const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const clip = (s, n) => String(s == null ? '' : s).trim().slice(0, n);

function parseImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length < 100 || buf.length > 1500000) return null;
  return { buf, type: 'image/' + m[1], ext: m[1] === 'jpeg' ? 'jpg' : m[1] };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });

  const hook = process.env.SHEETS_WEBHOOK_URL, secret = process.env.SHEETS_SECRET || '';
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!hook) return res.status(500).json({ ok: false, error: 'Server is not configured' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res.status(400).json({ ok: false, error: 'Bad request' });
  if (b.hp) return res.status(200).json({ ok: true, id: 'NFPL-0000', photos: true }); // honeypot

  const team = clip(b.team, 40), country = clip(b.country, 40), wa = clip(b.whatsapp, 30);
  const group = ['A', 'B', 'C'].includes(b.group) ? b.group : '';
  const method = clip(b.method, 20), ref = clip(b.ref, 80);
  const players = Array.isArray(b.players) ? b.players.slice(0, 6) : [];
  if (!team || !country || !wa || !group || !ref || players.length < 4)
    return res.status(400).json({ ok: false, error: 'Missing fields' });

  // capacity check (skipped when no database is configured)
  let st = null, slot = null;
  try { st = await status(); } catch (e) { st = null; }
  if (st && !st[group].open) return res.status(409).json({ ok: false, error: 'full', groups: publicStatus(st) });
  if (st) {
    try {
      slot = await redis('INCR', 'nfpl:count:' + group);
      if (slot > st[group].cap) { await redis('DECR', 'nfpl:count:' + group); return res.status(409).json({ ok: false, error: 'full', groups: publicStatus(await status()) }); }
    } catch (e) { slot = null; }
  }
  const rollback = async () => { if (slot !== null) { try { await redis('DECR', 'nfpl:count:' + group); } catch (e) {} } };

  const id = 'NFPL-' + Math.random().toString(36).slice(2, 6).toUpperCase();

  // save in the Google Sheet (photos go to Google Drive, links go in the row)
  let photos = true;
  try {
    const out = await fetch(hook, {
      method: 'POST', redirect: 'follow',
      headers: { 'content-type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret, id, team, country, whatsapp: wa, group, slot, method, ref,
        players: players.map(p => ({ n: clip(p && p.n, 30), u: clip(p && p.u, 14), photo: parseImage(p && p.photo) ? p.photo : '' })),
        shot: parseImage(b.shot) ? b.shot : '', logo: parseImage(b.logo) ? b.logo : ''
      })
    }).then(r => r.json());
    if (!out || !out.ok) throw new Error('sheet');
  } catch (e) { await rollback(); return res.status(502).json({ ok: false, error: 'Could not save the registration' }); }

  // optional Telegram alert (text only)
  if (token && chat) {
    try {
      await fetch(TG + token + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, parse_mode: 'HTML',
          text: '🏆 <b>' + esc(team) + '</b> · Group ' + group + (slot !== null ? ' (' + slot + '/' + st[group].cap + ')' : '') + '\n🆔 ' + id + ' · ' + esc(method) + ' · ' + esc(ref) }) });
      if (slot !== null && slot === st[group].cap)
        await fetch(TG + token + '/sendMessage', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: chat, text: '🔴 Group ' + group + ' is now FULL (' + slot + '/' + st[group].cap + ').' }) });
    } catch (e) {}
  }
  return res.status(200).json({ ok: true, id, photos, slot });
};
