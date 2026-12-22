// Telegram webhook: lets the organizer open/close groups from the bot.
// Only the chat in TELEGRAM_CHAT_ID can use it, and Telegram must send TELEGRAM_WEBHOOK_SECRET.
const { GROUPS, redis, status, tg, enabled } = require('./_lib');

function panel(st) {
  if (!st) return { text: '⚠️ Database not configured (Upstash Redis).', kb: [] };
  const lines = ['🎛 <b>NFPL registration</b>', ''];
  const kb = [];
  for (const g of GROUPS) {
    const s = st[g];
    const tag = s.closed ? '🔒 CLOSED' : (s.count >= s.cap ? '🔴 FULL' : '🟢 OPEN');
    lines.push('Group ' + g + ': <b>' + s.count + '/' + s.cap + '</b> · ' + tag);
    kb.push([
      { text: '🔒 Close ' + g, callback_data: 'c:' + g },
      { text: '🔓 Open ' + g, callback_data: 'o:' + g },
      { text: '➕ Slot ' + g, callback_data: 'p:' + g }
    ]);
  }
  kb.push([{ text: '🔄 Refresh', callback_data: 'r:0' }]);
  return { text: lines.join('\n'), kb };
}

async function apply(op, g, arg) {
  if (!GROUPS.includes(g)) return 'Unknown group';
  const st = await status();
  if (op === 'c') { await redis('SET', 'nfpl:closed:' + g, '1'); return 'Group ' + g + ' closed'; }
  if (op === 'o') {
    await redis('SET', 'nfpl:closed:' + g, '0');
    return st[g].count >= st[g].cap ? 'Group ' + g + ' is unlocked but still full (use ➕ Slot)' : 'Group ' + g + ' opened';
  }
  if (op === 'p') { await redis('SET', 'nfpl:cap:' + g, String(st[g].cap + 1)); await redis('SET', 'nfpl:closed:' + g, '0'); return 'Group ' + g + ': +1 slot'; }
  if (op === 's') { const n = parseInt(arg, 10); if (!(n >= 0 && n <= 200)) return 'Usage: /slots A 17'; await redis('SET', 'nfpl:cap:' + g, String(n)); return 'Group ' + g + ' capacity = ' + n; }
  if (op === 'n') { const n = parseInt(arg, 10); if (!(n >= 0 && n <= 200)) return 'Usage: /count A 3'; await redis('SET', 'nfpl:count:' + g, String(n)); return 'Group ' + g + ' count = ' + n; }
  return '';
}

module.exports = async (req, res) => {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = String(process.env.TELEGRAM_CHAT_ID || ''), secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (req.method !== 'POST' || !token || !chat || !secret) return res.status(200).json({ ok: false });
  if (req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(200).json({ ok: false });
  let u = req.body; if (typeof u === 'string') { try { u = JSON.parse(u); } catch (e) { u = null; } }
  if (!u) return res.status(200).json({ ok: true });

  try {
    if (u.callback_query) {
      const q = u.callback_query, m = q.message;
      if (!m || String(m.chat.id) !== chat) return res.status(200).json({ ok: true });
      const [op, g] = String(q.data || '').split(':');
      const note = enabled() && op !== 'r' ? await apply(op, g) : '';
      await tg(token, 'answerCallbackQuery', { callback_query_id: q.id, text: note || 'Updated' });
      const p = panel(await status());
      await tg(token, 'editMessageText', { chat_id: chat, message_id: m.message_id, text: p.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: p.kb } });
    } else if (u.message && String(u.message.chat.id) === chat && u.message.text) {
      const [cmdRaw, a1, a2] = u.message.text.trim().split(/\s+/);
      const cmd = cmdRaw.toLowerCase().replace(/@.*$/, '');
      let note = '';
      const G = String(a1 || '').toUpperCase();
      if (cmd === '/full' || cmd === '/close') note = await apply('c', G);
      else if (cmd === '/open') note = await apply('o', G);
      else if (cmd === '/slots') note = await apply('s', G, a2);
      else if (cmd === '/count') note = await apply('n', G, a2);
      if (note) await tg(token, 'sendMessage', { chat_id: chat, text: note });
      const p = panel(await status());
      await tg(token, 'sendMessage', { chat_id: chat, text: p.text, parse_mode: 'HTML', reply_markup: { inline_keyboard: p.kb } });
    }
  } catch (e) { /* always answer 200 so Telegram does not retry forever */ }
  return res.status(200).json({ ok: true });
};
