// dashboard-upload.js
// Creator-Dashboard: Upload in SharePoint ohne Konto. Sitzung prueft die Edge Function (zugriff).
// Body: { token, sitzung, kooperationId, schritt: 'start'|'fertig'|'verwerfen', ziel, fileName, fileSize, uploadId, itemId,
//         videoId (Tab Videos), bezeichnung (Rohmaterial), assetId (ersetzen) }

const { ablageHandler, AblageFehler } = require('./_shared/ablage/http');
const { dashboardZugriff } = require('./_shared/dashboard/zugriff');
const { createDashboardUpload } = require('./_shared/dashboard/upload');

exports.handler = ablageHandler('dashboard-upload', async (ctx) => {
  const z = await dashboardZugriff(ctx.body);
  const upload = createDashboardUpload(ctx);
  const schritt = ctx.body.schritt;
  if (schritt === 'start') return upload.start(ctx.body, z);
  if (schritt === 'fertig') return upload.fertig(ctx.body, z);
  if (schritt === 'verwerfen') return upload.verwerfen(ctx.body, z);
  throw new AblageFehler(400, 'Unbekannter Schritt');
}, { auth: false });
