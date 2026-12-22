# NFPL registration site (Vercel + Telegram bot)

Files: index.html (the page), api/register.js (server function), package.json, images.

## Deploy
1. Put this folder in a GitHub repo, then Vercel > Add New > Project > import it. Framework: Other. No build command.
2. Vercel > Settings > Environment Variables, add (for Production):
   - TELEGRAM_BOT_TOKEN = the token from BotFather
   - TELEGRAM_CHAT_ID  = your chat id (numbers)
3. Redeploy (Deployments > Redeploy) so the variables apply.
4. Vercel > Settings > Domains: add your domain.

## Get your chat id
Open your bot in Telegram and press Start, then send it any message.
Open https://api.telegram.org/bot<TOKEN>/getUpdates in your browser and read "chat":{"id": ...}.
(Replace <TOKEN> with your token. Never share the token or put it in index.html.)

## Settings in index.html (CONFIG)
organizer numbers, payment details, group links (groups), times.

## Test on your PC first (Node 20+)
1. Copy .env.example to .env, fill TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
2. Run: node --env-file=.env dev.js
3. Open http://localhost:3000 and do a test registration. It should arrive in Telegram.

## Group capacity + Telegram control panel (15 squads per group)
The page hides a group when it is full, and you open/close groups from the bot with buttons.

1. Vercel project > Storage (or Marketplace) > add **Upstash Redis** (free plan) and connect it to this project.
   Vercel adds KV_REST_API_URL and KV_REST_API_TOKEN by itself.
2. Add one more Environment Variable: TELEGRAM_WEBHOOK_SECRET = any random text (letters and digits only, e.g. nfpl8f3k29xq).
   Optional: GROUP_CAPACITY = 15 (this is the default).
3. Redeploy.
4. Connect the bot to your site. Open this once in your browser (replace the 3 parts):
   https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<YOUR-DOMAIN>/api/telegram&secret_token=<SECRET>
   You must see {"ok":true,...}.
5. In Telegram, send /panel to the bot. You get buttons per group:
   Close, Open, +1 slot. The counters update by themselves with every registration.
   Typed commands also work: /close A, /open A, /slots A 17, /count A 3, /panel

Notes:
- When a group reaches 15, the bot warns you and the page shows it as FULL.
- When both groups are full, the page shows "REGISTRATION IS FULL".
- Group links and times are in index.html (CONFIG).
- Without the database, registration still works, but there is no counting and no panel.

## Google Sheet (registrations go here instead of Telegram)
1. Create a Google Sheet. Extensions > Apps Script. Paste google-sheet/Code.gs, change SECRET to a random text, Save.
2. Deploy > New deployment > type Web app. Execute as: Me. Who has access: Anyone. Deploy, allow access, copy the Web app URL.
3. Vercel > Environment Variables: SHEETS_WEBHOOK_URL = that URL, SHEETS_SECRET = the same SECRET. Redeploy.
4. Every registration adds a row (sheet "Registrations", status Pending). Photos are saved in Google Drive (folder "NFPL registrations") and linked in the row.
Telegram is now optional (text alert + /panel). Group C is added: put its WhatsApp invite link in index.html (CONFIG.groups.C).
