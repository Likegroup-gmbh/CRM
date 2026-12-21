// _shared/dashboard/rechnungEinreichen.js
// Rechnung aus dem Creator-Dashboard einreichen (PRD 3.7): eine Zeile in `rechnung` mit Status
// "Zur Prüfung" (Betraege nur in eingereicht_werte, bis das Team bestaetigt), das PDF in den
// Rechnungsordner der Ablage. Neu hochladen nach einer Zurueckweisung schreibt dieselbe Zeile neu,
// die alte PDF geht in den Papierkorb. Schlaegt die Ablage fehl, wird die Zeile zurueckgenommen.

const dokument = require('../ablage/dokument');
const { dateiname } = require('../ablage/pfad');
const { sessionEroeffnen } = require('../ablage/schreiben-session');
const { createSchreiben } = require('../ablage/schreiben');
const { AblageFehler } = require('../ablage/http');
const { CHUNK_BYTES } = require('../ablage/konfig');
const { faelligAm, betraege, pruefeWerte, korrigiert, abgleich } = require('./rechnungRegeln');
const { eigenerPfad, pdfLaden, ergebnisLaden, tempEntfernen, gesperrt } = require('./rechnungLesen');

const ZUR_PRUEFUNG = 'Zur Prüfung';
const ZURUECKGEWIESEN = 'Zurückgewiesen';
const PDF_SPALTEN = 'id, ablage, drive_id, item_id';
const ZEILE_SPALTEN = 'id, rechnung_nr, zahlungsziel, po_nummer, status, eingereicht_am, eingereicht_von, eingereicht_werte, '
  + 'zurueckgewiesen_am, zurueckgewiesen_von, zurueckgewiesen_grund';

function nichtAnlegbar() {
  return new AblageFehler(409, 'Die Rechnung kann gerade nicht angelegt werden. Bitte melde dich beim Team.', 'ohne_auftrag');
}

/** Spalten der Zeile aus den eingereichten Werten. */
function zeilenWerte({ werte, gelesen, k, dateiName, groesse, jetzt }) {
  const faellig = faelligAm(werte.rechnungsdatum, { tage: k.zahlung?.tage, skonto: werte.skonto });
  return {
    rechnung_nr: werte.rechnungsnummer,
    zahlungsziel: faellig,
    po_nummer: werte.po_nummer || k.erwartet?.po || null,
    status: ZUR_PRUEFUNG,
    eingereicht_am: jetzt.toISOString(),
    eingereicht_von: String(k.name || '').slice(0, 80) || null,
    eingereicht_werte: {
      ...werte,
      gelesen: gelesen || null,
      korrigiert: korrigiert(werte, gelesen),
      abgleich: abgleich(werte, gelesen, k.erwartet || {}),
      erwartet: k.erwartet || null,
      betraege: betraege(werte),
      faellig_am: faellig,
      zahlungsziel_tage: k.zahlung?.tage ?? null,
      datei: { name: dateiName, groesse },
    },
    zurueckgewiesen_am: null,
    zurueckgewiesen_von: null,
    zurueckgewiesen_grund: null,
  };
}

function createRechnungEinreichen({ supabase, ablage, jetzt = () => new Date() }) {
  const sp = ablage?.sp;
  const schreiben = createSchreiben({ supabase, ablage, jetzt });

  async function pdfAblegen(rechnungId, k, buffer, name) {
    const bezug = await dokument.ladeBezug(supabase, 'rechnung', rechnungId);
    if (!bezug?.unternehmen) throw nichtAnlegbar();
    const ordner = await ablage.ordner.dokumentKette(bezug.unternehmen, 'rechnungen', dokument.dokumentEbenen('rechnung', bezug));
    const session = await sessionEroeffnen({ supabase, sp, driveId: sp.driveId }, {
      benutzer: { id: null },
      typ: 'rechnung',
      ordner,
      name: dateiname(name, 100) || 'Rechnung.pdf',
      groesse: buffer.length,
      kontext: {
        typ: 'rechnung',
        bezug_id: rechnungId,
        ordner_pfad: ordner.pfad,
        link_item_id: ordner.item_id,
        dashboard: { ziel: 'rechnung', zugang_id: k.zugangId, kooperation_id: k.kooperationId },
      },
    });
    try {
      let item = null;
      for (let start = 0; start < buffer.length; start += CHUNK_BYTES) {
        const stueck = buffer.subarray(start, Math.min(start + CHUNK_BYTES, buffer.length));
        const r = await sp.chunkHochladen(session.upload_url, stueck, start, buffer.length);
        if (r.status >= 400) throw new Error(`Upload ${r.status}`);
        if (r.fertig) item = r.body;
      }
      if (!item?.id) throw new Error('Upload ohne Datei');
      const commit = await schreiben.uploadCommit({ benutzer: null, body: { upload_id: session.upload_id, item_id: item.id } });
      const { error } = await supabase.from('rechnung_pdfs').insert({
        rechnung_id: rechnungId,
        file_name: commit.file_name,
        file_path: commit.file_path,
        file_url: commit.file_url,
        content_type: 'application/pdf',
        size: commit.file_size,
        uploaded_at: jetzt().toISOString(),
        ablage: 'sharepoint',
        drive_id: commit.drive_id,
        item_id: commit.item_id,
        etag: commit.etag,
        ctag: commit.ctag,
      });
      // 23505: der Abgleich hat die Datei schon eingetragen
      if (error && error.code !== '23505') throw error;
      return commit.item_id;
    } catch (err) {
      await schreiben.uploadVerwerfen({ benutzer: null, body: { upload_id: session.upload_id } }).catch(() => {});
      throw err;
    }
  }

  /** Alte PDFs einer neu hochgeladenen Rechnung: SharePoint-Datei in den Papierkorb, Zeile weg. */
  async function altePdfsEntfernen(alte, neuesItem) {
    for (const p of alte) {
      if (p.ablage === 'sharepoint' && p.item_id && p.item_id !== neuesItem && p.drive_id === sp.driveId) {
        await sp.loeschen(p.item_id).catch((err) => console.warn('[dashboard-rechnung] Papierkorb:', err.message));
      }
      if (p.item_id !== neuesItem) await supabase.from('rechnung_pdfs').delete().eq('id', p.id);
    }
  }

  /** body: { pfad, werte, rechnungId? } — rechnungId nur zum Neu-Hochladen einer zurückgewiesenen Rechnung. */
  async function einreichen(body, k) {
    if (!sp) throw new AblageFehler(503, 'Der Upload ist gerade nicht verfügbar. Bitte versuche es später erneut.', 'nicht_konfiguriert');
    if (k.sperre) throw gesperrt(k.sperre);
    if (!k.unternehmenId || !k.auftragId) throw nichtAnlegbar();
    const pfad = eigenerPfad(k, body.pfad);
    const werte = pruefeWerte(body.werte);
    const ersetzen = body.rechnungId ? String(body.rechnungId) : null;
    if (ersetzen && !(k.rechnungen || []).some((r) => r.id === ersetzen && r.zustand === 'zurueckgewiesen')) {
      throw new AblageFehler(409, 'Diese Rechnung kann gerade nicht neu hochgeladen werden.', 'nicht_offen');
    }

    const buffer = await pdfLaden(supabase, pfad);
    const ergebnis = await ergebnisLaden(supabase, pfad);
    const dateiName = String(body.fileName || 'Rechnung.pdf').slice(0, 200);
    const neu = zeilenWerte({ werte, gelesen: ergebnis?.gelesen, k, dateiName, groesse: buffer.length, jetzt: jetzt() });

    let rechnungId = ersetzen;
    let vorher = null;
    let altePdfs = [];
    if (ersetzen) {
      const [{ data: alt }, { data: pdfs }] = await Promise.all([
        supabase.from('rechnung').select(ZEILE_SPALTEN).eq('id', ersetzen).eq('kooperation_id', k.kooperationId).maybeSingle(),
        supabase.from('rechnung_pdfs').select(PDF_SPALTEN).eq('rechnung_id', ersetzen),
      ]);
      if (!alt || alt.status !== ZURUECKGEWIESEN) throw new AblageFehler(409, 'Diese Rechnung kann gerade nicht neu hochgeladen werden.', 'nicht_offen');
      vorher = alt;
      altePdfs = pdfs || [];
      const { error } = await supabase.from('rechnung').update(neu).eq('id', ersetzen).eq('status', ZURUECKGEWIESEN);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from('rechnung').insert({
        ...neu,
        creator_id: k.creatorId,
        unternehmen_id: k.unternehmenId,
        auftrag_id: k.auftragId,
        kampagne_id: k.kampagneId,
        kooperation_id: k.kooperationId,
        vertrag_id: k.vertragId || null,
        rechnungstyp: 'kampagne',
      }).select('id').single();
      if (error) {
        if (/RECHNUNG_(VERTRAG|ANLIEFERUNG)_REQUIRED/.test(error.message || '')) throw gesperrt(/ANLIEFERUNG/.test(error.message) ? 'anlieferung' : 'vertrag');
        throw error;
      }
      rechnungId = data.id;
    }

    try {
      const item = await pdfAblegen(rechnungId, k, buffer, dateiName);
      await altePdfsEntfernen(altePdfs, item);
    } catch (err) {
      console.error('[dashboard-rechnung] Ablage:', err);
      if (vorher) {
        const { id, ...spalten } = vorher;
        await supabase.from('rechnung').update(spalten).eq('id', id);
      } else {
        await supabase.from('rechnung').delete().eq('id', rechnungId);
      }
      throw new AblageFehler(502, 'Die Rechnung konnte gerade nicht abgelegt werden. Bitte versuch es gleich noch einmal.', 'ablage');
    }

    await tempEntfernen(supabase, pfad);
    return { rechnungId, nummer: werte.rechnungsnummer, faelligAm: neu.zahlungsziel };
  }

  return { einreichen };
}

module.exports = { createRechnungEinreichen, zeilenWerte };
