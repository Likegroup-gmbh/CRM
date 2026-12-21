// ablage-fremdlink.js
// Von Hand hinterlegter SharePoint-Link je Kooperationsvideo.
// Body: { aktion: 'hinterlegen', video_id, url } | { aktion: 'entfernen', video_id } | { aktion: 'dateien', video_id }

const { ablageHandler, AblageFehler } = require('./_shared/ablage/http');
const { createFremdlink } = require('./_shared/ablage/fremdlink');

const AKTIONEN = new Set(['hinterlegen', 'entfernen', 'dateien']);

exports.handler = ablageHandler('ablage-fremdlink', (ctx) => {
  const aktion = ctx.body.aktion;
  if (!AKTIONEN.has(aktion)) throw new AblageFehler(400, 'Unbekannte Aktion');
  return createFremdlink(ctx)[aktion](ctx);
});
