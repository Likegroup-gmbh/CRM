// Netlify Background Function: Rechnungs-PDF-Extract (Liky, ADR 0016)
// Liest eine Creator-Rechnung (PDF) und fuellt damit das Anlege-Formular vor.
// Assistenz, kein Gate: was nicht belastbar gelesen wird, bleibt leer, und
// ein Misserfolg blockiert das manuelle Anlegen nie. Die Kooperation wird
// nicht gesetzt — die Function liefert nur Creator-Treffer, der Client macht
// daraus einen Vorschlag mit Begruendung.
// Feature-Key: pdf_rechnung (ki_requests.feature ist frei waehlbar).

const { callClaude, extractJson, MODELS } = require('./_shared/anthropic');
const { withSkriptHandler } = require('./_shared/skript-handler');
const { createJobUpdater } = require('./_shared/job-updater');
const { starteKiRequest } = require('./_shared/ki-log');
const {
  EXTRACT_TOOL, buildExtractPrompt, normalizeExtractFields, parseDeutscheZahl, parseDatum
} = require('./_shared/rechnung-extract');

// Reine Scoring-Funktion: bewertet Kandidaten gegen den Hint. Email-Treffer
// schlaegt alles, danach voller Name, dann Namensteile, dann Handle.
function scoreCreatorKandidaten(hint, kandidaten) {
  const name = (hint?.name || '').trim().toLowerCase();
  const email = (hint?.email || '').trim().toLowerCase();
  const instagram = (hint?.instagram || '').trim().toLowerCase().replace(/^@/, '');
  const parts = name.split(/[\s,]+/).filter((p) => p.length >= 3);

  return (kandidaten || [])
    .map((c) => {
      let score = 0;
      const vor = (c.vorname || '').toLowerCase();
      const nach = (c.nachname || '').toLowerCase();
      const voll = `${vor} ${nach}`.trim();
      if (email && (c.mail || '').toLowerCase() === email) score += 10;
      if (name && voll === name) score += 5;
      for (const p of parts) {
        if (vor.includes(p) || nach.includes(p)) score += 1;
      }
      if (instagram && (c.instagram || '').toLowerCase().replace(/^@/, '') === instagram) score += 4;
      return { id: c.id, vorname: c.vorname, nachname: c.nachname, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);
}

async function findeCreatorKandidaten(supabase, hint) {
  const kandidaten = new Map();
  const sammeln = (rows) => {
    for (const c of rows || []) if (c?.id) kandidaten.set(c.id, c);
  };

  const email = (hint?.email || '').trim();
  if (email.includes('@')) {
    const { data } = await supabase
      .from('creator')
      .select('id, vorname, nachname, mail, instagram')
      .ilike('mail', email)
      .limit(5);
    sammeln(data);
  }

  const instagram = (hint?.instagram || '').trim().replace(/^@/, '');
  if (instagram.length >= 3) {
    const { data } = await supabase
      .from('creator')
      .select('id, vorname, nachname, mail, instagram')
      .ilike('instagram', instagram)
      .limit(5);
    sammeln(data);
  }

  const name = (hint?.name || '').trim();
  const parts = name.split(/[\s,]+/).filter((p) => p.length >= 3);
  for (const part of parts.slice(0, 3)) {
    // ILIKE-Sonderzeichen raus, sonst wird das Pattern ungueltig
    const esc = part.replace(/[%_\\]/g, '');
    if (esc.length < 3) continue;
    const { data } = await supabase
      .from('creator')
      .select('id, vorname, nachname, mail, instagram')
      .or(`vorname.ilike.%${esc}%,nachname.ilike.%${esc}%`)
      .limit(10);
    sammeln(data);
  }

  return scoreCreatorKandidaten(hint, [...kandidaten.values()]).slice(0, 3);
}

exports.handler = withSkriptHandler(async ({ supabase, user, payload }) => {
  const { jobId, pdfPath } = payload || {};
  if (!jobId) return { statusCode: 400, body: 'jobId fehlt' };
  if (!pdfPath) return { statusCode: 400, body: 'pdfPath fehlt' };

  // Job atomar claimen (pending -> running)
  const { data: claimed, error: claimError } = await supabase
    .from('rechnung_pdf_jobs')
    .update({ status: 'running' })
    .eq('id', jobId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();
  if (claimError) throw new Error(`Job-Claim fehlgeschlagen: ${claimError.message}`);
  if (!claimed) return { statusCode: 409, body: 'Job laeuft bereits oder ist abgeschlossen' };

  const job = createJobUpdater(supabase, jobId, { table: 'rechnung_pdf_jobs', withLogs: false });
  const startTime = Date.now();
  let ki = null;

  try {
    ki = await starteKiRequest(supabase, { userId: user.id, feature: 'pdf_rechnung' });

    job.step('lesen', 'Ich lese die Rechnung…');

    // PDF serverseitig aus dem Storage laden — der Client schickt nur den
    // Pfad, sonst kollidiert das Base64 mit dem Netlify-Body-Limit. Der Pfad
    // muss im Upload-Ordner des Users liegen: die Service-Role umgeht die
    // Storage-RLS, ohne Abgleich waere jeder erratene Pfad lesbar.
    const erlaubterPrefix = `rechnung-extracts/${user.id}/`;
    if (!pdfPath.startsWith(erlaubterPrefix)) {
      throw new Error('pdfPath gehoert nicht zu diesem Upload');
    }

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('documents')
      .download(pdfPath);
    if (downloadError || !fileData) {
      throw new Error(`PDF nicht lesbar: ${downloadError?.message || 'leer'}`);
    }
    const pdfBase64 = Buffer.from(await fileData.arrayBuffer()).toString('base64');

    // Temp-Datei gleich wieder rauswerfen — der dauerhafte Beleg entsteht
    // erst beim Speichern der Rechnung ueber den normalen pdf_file-Upload.
    await supabase.storage.from('documents').remove([pdfPath]);

    const { stable, task } = buildExtractPrompt();

    job.step('auswerten', 'Ich werte die Rechnung aus…');
    const result = await callClaude({
      model: MODELS.extract_rechnung,
      systemBlocks: [{ text: stable, cache: true }],
      userPrompt: task,
      maxTokens: 4096,
      tool: EXTRACT_TOOL,
      timeoutMs: 240000,
      document: { base64: pdfBase64, mediaType: 'application/pdf' }
    });

    await ki.abschliessen(result);

    const json = result.json || extractJson(result.text);
    if (!json) throw new Error('Keine strukturierte Antwort von Claude');

    const fields = normalizeExtractFields(json.fields);
    const creatorTreffer = await findeCreatorKandidaten(supabase, json.creator_hint);
    const warnungen = Array.isArray(json.warnungen)
      ? json.warnungen.filter((w) => typeof w === 'string').slice(0, 5)
      : [];

    await job.flushAndUpdate({
      status: 'done',
      result: {
        success: true,
        fields,
        creator_hint: json.creator_hint || null,
        creator_treffer: creatorTreffer,
        warnungen,
        cost: result.usage,
        dauer_ms: Date.now() - startTime
      }
    });

    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  } catch (error) {
    console.error(`[${jobId}] rechnung-pdf-background:`, error);
    if (ki) await ki.fehlgeschlagen(error);
    await job.flushAndUpdate({
      status: 'error',
      error_message: error.message,
      result: { success: false, error: error.message }
    });
    return { statusCode: 500, body: error.message };
  }
});

// Reine Helfer fuer Tests (Prompt, Normalisierung, Scoring)
module.exports.buildExtractPrompt = buildExtractPrompt;
module.exports.normalizeExtractFields = normalizeExtractFields;
module.exports.scoreCreatorKandidaten = scoreCreatorKandidaten;
module.exports.parseDeutscheZahl = parseDeutscheZahl;
module.exports.parseDatum = parseDatum;
