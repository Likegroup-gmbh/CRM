// dashboard-rechnung.js
// Creator-Dashboard, Tab Rechnungen (PRD 3.7): PDF ablegen, von Liky lesen lassen, einreichen.
// Sitzung, Kooperation und Sperre prueft die Edge Function (action rechnungKontext).
// Body: { token, sitzung, kooperationId, schritt: 'ablegen'|'lesen'|'einreichen', fileName, fileSize, pfad,
//         werte (einreichen), rechnungId (Neu hochladen nach Zurückweisung) }

const { ablageHandler, AblageFehler } = require('./_shared/ablage/http');
const { dashboardZugriff } = require('./_shared/dashboard/zugriff');
const { createRechnungLesen } = require('./_shared/dashboard/rechnungLesen');
const { createRechnungEinreichen } = require('./_shared/dashboard/rechnungEinreichen');

exports.handler = ablageHandler('dashboard-rechnung', async (ctx) => {
  const k = await dashboardZugriff(ctx.body, { aktion: 'rechnungKontext' });
  const schritt = ctx.body.schritt;
  if (schritt === 'ablegen') return createRechnungLesen(ctx).ablegen(ctx.body, k);
  if (schritt === 'lesen') return createRechnungLesen(ctx).lesen(ctx.body, k);
  if (schritt === 'einreichen') return createRechnungEinreichen(ctx).einreichen(ctx.body, k);
  throw new AblageFehler(400, 'Unbekannter Schritt');
}, { auth: false });
