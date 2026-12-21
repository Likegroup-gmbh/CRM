// _shared/dashboard/rechnungLesen.js
// Rechnung aus dem Creator-Dashboard, Schritt 1 und 2: ablegen (signierte Upload-URL in den privaten
// Bucket "rechnungen") und lesen (Liky liest das PDF). Das Ergebnis liegt als JSON neben dem PDF,
// damit das Einreichen weiss, was Liky gelesen und was der Creator korrigiert hat.

const crypto = require('crypto');
const { AblageFehler } = require('../ablage/http');
const { callClaude, extractJson, MODELS } = require('../anthropic');
const { starteKiRequest } = require('../ki-log');
const {
  EXTRACT_TOOL, DASHBOARD_FELDER, normalizeExtractFields, buildDashboardExtractPrompt,
} = require('../rechnung-extract');
const { MAX_BYTES, pruefePdf, werteAusGelesen, abgleich } = require('./rechnungRegeln');

const BUCKET = 'rechnungen';
const LESEN_PRO_STUNDE = 20;
const ALT_MS = 24 * 60 * 60 * 1000;

const ordnerVon = (k) => `dashboard/${k.zugangId}/${k.kooperationId}`;
const ergebnisPfad = (pfad) => pfad.replace(/\.pdf$/, '.json');

function gesperrt(sperre) {
  const text = sperre === 'anlieferung'
    ? 'Lade zuerst ein Video hoch.'
    : sperre === 'vertrag_pruefung' ? 'Dein Vertrag wird noch geprüft.' : 'Dein Vertrag ist noch nicht unterschrieben.';
  return new AblageFehler(409, text, 'gesperrt');
}

/** Der Pfad muss in diesem Zugang und dieser Kooperation liegen: die Service Role umgeht die Storage-RLS. */
function eigenerPfad(k, pfad) {
  const p = String(pfad || '');
  if (!new RegExp(`^${ordnerVon(k)}/[0-9a-f-]{36}\\.pdf$`).test(p)) throw new AblageFehler(404, 'Datei nicht gefunden');
  return p;
}

async function pdfLaden(supabase, pfad) {
  const { data, error } = await supabase.storage.from(BUCKET).download(pfad);
  if (error || !data) throw new AblageFehler(404, 'Die PDF ist nicht mehr da. Bitte lade sie noch einmal hoch.', 'weg');
  const buffer = Buffer.from(await data.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new AblageFehler(413, 'Die Datei ist zu groß (max. 10 MB).', 'too_large');
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new AblageFehler(400, 'Bitte lade deine Rechnung als PDF hoch.', 'bad_type');
  }
  return buffer;
}

async function ergebnisLaden(supabase, pfad) {
  const { data } = await supabase.storage.from(BUCKET).download(ergebnisPfad(pfad));
  if (!data) return null;
  try {
    return JSON.parse(Buffer.from(await data.arrayBuffer()).toString('utf8'));
  } catch {
    return null;
  }
}

/** Liegengebliebene Dateien dieses Zugangs an dieser Kooperation (abgebrochene Uploads) wegräumen. */
async function altesAufraeumen(supabase, k, jetztMs) {
  const { data } = await supabase.storage.from(BUCKET).list(ordnerVon(k), { limit: 100 });
  const alt = (data || [])
    .filter((f) => f.name && jetztMs - new Date(f.created_at || 0).getTime() > ALT_MS)
    .map((f) => `${ordnerVon(k)}/${f.name}`);
  if (alt.length) await supabase.storage.from(BUCKET).remove(alt);
}

async function tempEntfernen(supabase, pfad) {
  await supabase.storage.from(BUCKET).remove([pfad, ergebnisPfad(pfad)]).catch(() => {});
}

async function leseLimit(supabase, k) {
  const seit = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabase.from('dashboard_verify_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('zugang_id', k.zugangId).eq('aktion', 'rechnung_lesen').gte('attempted_at', seit);
  if ((count || 0) >= LESEN_PRO_STUNDE) {
    throw new AblageFehler(429, 'Du hast gerade viele Rechnungen lesen lassen. Bitte versuch es später noch einmal.', 'rate_limited');
  }
  await supabase.from('dashboard_verify_attempts').insert({ zugang_id: k.zugangId, aktion: 'rechnung_lesen' });
}

function createRechnungLesen({ supabase, jetzt = () => new Date(), claude = callClaude }) {
  /** Token fuer den signierten Upload des PDFs (uploadToSignedUrl). body: { fileName, fileSize } */
  async function ablegen(body, k) {
    if (k.sperre) throw gesperrt(k.sperre);
    pruefePdf(body.fileName, body.fileSize);
    await altesAufraeumen(supabase, k, jetzt().getTime()).catch(() => {});
    const pfad = `${ordnerVon(k)}/${crypto.randomUUID()}.pdf`;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(pfad);
    if (error || !data?.token) throw new AblageFehler(502, 'Der Upload ist gerade nicht möglich. Bitte versuch es gleich noch einmal.');
    return { pfad, token: data.token };
  }

  /**
   * Liky liest das PDF. Antwort: { gelesen, abgleich, erwartet } oder { gelesen: null, fehler } —
   * ein Fehler von Liky blockiert das Einreichen nie, der Creator traegt die Angaben dann selbst ein.
   */
  async function lesen(body, k) {
    if (k.sperre) throw gesperrt(k.sperre);
    const pfad = eigenerPfad(k, body.pfad);
    const pdf = await pdfLaden(supabase, pfad);
    await leseLimit(supabase, k);
    const erwartet = { brand: k.erwartet?.brand || null, po: k.erwartet?.po || null, verguetungNetto: k.erwartet?.verguetungNetto ?? null };

    let ki = null;
    try {
      ki = await starteKiRequest(supabase, { userId: null, feature: 'pdf_rechnung_dashboard', pruefeLimit: false });
      const { stable, task } = buildDashboardExtractPrompt({ marke: erwartet.brand });
      const result = await claude({
        model: MODELS.extract_rechnung,
        systemBlocks: [{ text: stable, cache: true }],
        userPrompt: task,
        maxTokens: 4096,
        tool: EXTRACT_TOOL,
        timeoutMs: 45000,
        document: { base64: pdf.toString('base64'), mediaType: 'application/pdf' },
      });
      await ki.abschliessen(result);
      const json = result.json || extractJson(result.text);
      if (!json) throw new Error('Keine strukturierte Antwort');
      const gelesen = werteAusGelesen(normalizeExtractFields(json.fields, DASHBOARD_FELDER));
      const ergebnis = { gelesen, gelesen_am: jetzt().toISOString() };
      await supabase.storage.from(BUCKET).upload(ergebnisPfad(pfad), Buffer.from(JSON.stringify(ergebnis)), {
        contentType: 'application/json', upsert: true,
      });
      return { gelesen, abgleich: abgleich(gelesen, gelesen, erwartet), erwartet };
    } catch (err) {
      console.error('[dashboard-rechnung] Liky:', err);
      if (ki) await ki.fehlgeschlagen(err);
      return { gelesen: null, fehler: 'liky', erwartet };
    }
  }

  return { ablegen, lesen };
}

module.exports = { createRechnungLesen, eigenerPfad, pdfLaden, ergebnisLaden, tempEntfernen, gesperrt, BUCKET };
