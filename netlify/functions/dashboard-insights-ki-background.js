// Netlify Background Function: dashboard-insights-ki-background
// Insights-Screenshots aus dem Creator-Dashboard lesen lassen, derselbe Lauf wie im CRM
// (post-screenshot-background). Angestoßen von dashboard-insights; die Sitzung prüft die Edge Function.
// Body: { token, sitzung, kooperationId, postId } -> 202. Ergebnis und Fehler stehen am Post.
// Gelesen wird nur ein Post dieser Kooperation, der aus dem Dashboard kommt und auf seinen Lauf wartet.

const { parseBody } = require('./_shared/ablage/konfig');
const { dashboardZugriff } = require('./_shared/dashboard/zugriff');
const { POST_SPALTEN, TABELLE, json, serviceClient } = require('./_shared/post-zugriff');
const { kiLaufAusfuehren } = require('./post-screenshot-background');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createHandler(deps = {}) {
  const d = { zugriff: dashboardZugriff, serviceClient, kiLauf: kiLaufAusfuehren, ...deps };
  return async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const body = parseBody(event) || {};
    if (!UUID.test(String(body.postId || ''))) return json(400, { error: 'postId fehlt' });
    const log = (text) => console.log(`[${body.postId}] dashboard-insights-ki-background: ${text}`);

    let k;
    try {
      k = await d.zugriff(body);
    } catch (err) {
      log(`kein Zugriff (${err.status || '?'})`);
      return json(err.status || 403, { error: 'Kein Zugriff' });
    }
    const service = d.serviceClient();
    if (!service) return json(500, { error: 'Serverkonfiguration unvollständig' });
    const { data: post } = await service.from(TABELLE).select(`${POST_SPALTEN}, api_raw`)
      .eq('id', body.postId).eq('kooperation_id', k.kooperationId).not('dashboard_eingereicht_at', 'is', null).maybeSingle();
    if (!post) return json(404, { error: 'Post nicht gefunden' });
    return d.kiLauf({}, { post, userId: null, service, log, pruefeLimit: false });
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
