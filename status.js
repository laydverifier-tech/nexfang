const { status, publicStatus } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const st = await status();
    return res.status(200).json({ ok: true, groups: publicStatus(st) });
  } catch (e) {
    return res.status(200).json({ ok: true, groups: null });
  }
};
