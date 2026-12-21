// dashboard-datei.js
// Creator-Dashboard: Download-Link (kurzlebig) fuer eine erlaubte Datei der Kooperation.
// Body: { token, sitzung, kooperationId, datei: 'vertrag'|'vertrag_eingereicht'|'vertrag_unterschrieben' }

const { ablageHandler } = require('./_shared/ablage/http');
const { dashboardZugriff } = require('./_shared/dashboard/zugriff');
const { dateiLink } = require('./_shared/dashboard/datei');

exports.handler = ablageHandler('dashboard-datei', async (ctx) => {
  const z = await dashboardZugriff(ctx.body);
  return dateiLink(ctx, z, ctx.body);
}, { auth: false });
