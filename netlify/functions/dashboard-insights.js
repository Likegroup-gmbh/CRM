// dashboard-insights.js
// Creator-Dashboard, Tab Insights (PRD 3.6): Screenshots ablegen, Link und Screenshots speichern,
// Zahlen zum Link abrufen. Sitzung und Kooperation prüft die Edge Function (action zugriff).
// Body: { token, sitzung, kooperationId, schritt: 'ablegen'|'speichern'|'abrufen', videoId, postId,
//         fileName, fileSize, contentType (ablegen), link, pfade (speichern), runId (abrufen) }

const { ablageHandler, AblageFehler } = require('./_shared/ablage/http');
const { dashboardZugriff } = require('./_shared/dashboard/zugriff');
const { createInsights } = require('./_shared/dashboard/insights');

/** Background-Function auf derselben Deploy-Adresse anstoßen; sie prüft die Sitzung selbst. */
function kiStarterFuer(event, body, fetchImpl = (...a) => fetch(...a)) {
  const host = event?.headers?.host || event?.headers?.Host;
  return async (postId) => {
    if (!host) throw new AblageFehler(500, 'Serverkonfiguration unvollständig');
    const resp = await fetchImpl(`https://${host}/.netlify/functions/dashboard-insights-ki-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: body.token, sitzung: body.sitzung, kooperationId: body.kooperationId, postId }),
    });
    if (!resp.ok) console.error(`[dashboard-insights] KI-Lauf nicht gestartet (HTTP ${resp.status})`);
  };
}

exports.handler = ablageHandler('dashboard-insights', async (ctx) => {
  const k = await dashboardZugriff(ctx.body);
  const insights = createInsights({ supabase: ctx.supabase, kiStarten: kiStarterFuer(ctx.event, ctx.body) });
  const schritt = ctx.body.schritt;
  if (schritt === 'ablegen') return insights.ablegen(ctx.body, k);
  if (schritt === 'speichern') return insights.speichern(ctx.body, k);
  if (schritt === 'abrufen') return insights.abrufen(ctx.body, k);
  throw new AblageFehler(400, 'Unbekannter Schritt');
}, { auth: false });

exports.kiStarterFuer = kiStarterFuer;
