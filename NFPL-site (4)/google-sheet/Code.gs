// NFPL registrations -> Google Sheet + photos in Google Drive.
// Paste this in Extensions > Apps Script of your Google Sheet. Set SECRET below (same value as SHEETS_SECRET in Vercel).
const SECRET = 'CHANGE-ME-to-a-random-text';
const FOLDER = 'NFPL registrations';

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.secret !== SECRET) return out({ ok: false, error: 'auth' });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName('Registrations');
    if (!sh) {
      sh = ss.insertSheet('Registrations');
      sh.appendRow(['Date', 'ID', 'Team', 'Country', 'WhatsApp', 'Group', 'Slot', 'Method', 'Payer / ref', 'Status',
        'P1 name', 'P1 ID', 'P2 name', 'P2 ID', 'P3 name', 'P3 ID', 'P4 name', 'P4 ID', 'P5 name', 'P5 ID', 'P6 name', 'P6 ID',
        'Payment proof', 'Logo', 'Player photos']);
      sh.setFrozenRows(1);
    }
    const it = DriveApp.getFoldersByName(FOLDER);
    const root = it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER);
    const dir = root.createFolder(d.team + ' ' + d.id);
    const save = (data, name) => {
      const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(data || '');
      if (!m) return '';
      const f = dir.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name));
      return f.getUrl();
    };
    const shot = save(d.shot, 'payment-proof.jpg');
    const logo = save(d.logo, 'logo.jpg');
    const ph = [];
    const pl = [];
    for (let i = 0; i < 6; i++) {
      const p = d.players[i];
      pl.push(p ? p.n : '', p ? p.u : '');
      if (p && p.photo) ph.push(save(p.photo, 'player' + (i + 1) + '.jpg'));
    }
    sh.appendRow([new Date(), d.id, d.team, d.country, "'" + d.whatsapp, d.group, d.slot || '', d.method, d.ref, 'Pending']
      .concat(pl, [shot, logo, ph.join('\n')]));
    return out({ ok: true });
  } catch (err) { return out({ ok: false, error: String(err) }); }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
