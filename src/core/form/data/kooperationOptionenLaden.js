// kooperationOptionenLaden.js
// Optionen für das Feld „Kooperation“ im Rechnung-Formular. Jede Option trägt
// neben `label` („Name — Kampagne“, wird zum Rechnungsnamen) ein `detail` mit
// Tags und Preis, damit Mitarbeitende gleich benannte Kooperationen (Sabrina
// 517 / 1017 / 1717) in der Liste unterscheiden, ohne die Rechnung zu öffnen.
// Darstellung: searchableSelectDetailOption.js.

import { KampagneUtils } from '../../../modules/kampagne/KampagneUtils.js';
import { fetchAllRows, fetchAllRowsWave } from '../../fetchAllRows.js';
import { calculateKoopAbrechenbarkeit } from '../../budget/koopFakturierung.js';
import { RECHNUNG_ABRECHEN_SELECT, VIDEO_ABRECHEN_SELECT } from '../../budget/koopAbrechenbarkeitLaden.js';
import { koopsMitUpload, uploadSperrtRechnung, RECHNUNG_ERFORDERT_VIDEO_UPLOAD } from '../../budget/koopVideoUpload.js';
import { formatEuro } from '../../format.js';

// Schreibweisen des Preises, nach denen man suchen kann: 1200 · 1200,00 · 1.200,00
export function preisSuchtext(betrag) {
  const n = Number(betrag);
  if (!(n > 0)) return '';
  const de = (opts) => n.toLocaleString('de-DE', opts);
  return [
    de({ useGrouping: false, maximumFractionDigits: 2 }),
    de({ useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    de({ minimumFractionDigits: 2, maximumFractionDigits: 2 })
  ].join(' ');
}

// Rechte Spalte: Soll (Honorar netto, Video-EK schlägt Kooperations-EK). Bei
// Teilfakturierung steht darunter der noch abrechenbare Rest.
function wertFelder(info, mitRechnung) {
  if (!(info.soll > 0)) {
    return mitRechnung
      ? { wert: null, wertNotiz: 'bereits fakturiert', wertTon: 'warnung' }
      : { wert: null, wertNotiz: 'kein Preis', wertTon: null };
  }
  const wert = formatEuro(info.soll);
  const feldText = `${wert} netto`;
  if (mitRechnung) {
    return { wert, wertNotiz: `${formatEuro(Math.max(info.rest, 0))} offen`, wertTon: 'warnung', feldText };
  }
  return { wert, wertNotiz: 'netto', wertTon: null, feldText };
}

// Tooltip der Zeile: Stand der bisherigen Rechnungen (früher der Untertitel).
function hinweisText(info, mitRechnung) {
  if (!mitRechnung) return '';
  const teile = [];
  if (info?.soll > 0) {
    teile.push(`Bereits fakturiert: ${formatEuro(info.fakturiert)} · Noch abrechenbar: ${formatEuro(Math.max(info.rest, 0))}`);
  } else {
    teile.push('Bereits fakturiert – Soll nicht gepflegt');
  }
  if (info?.fakturiertKsk > 0) {
    teile.push(`KSK (Creator führt selbst ab): ${formatEuro(info.fakturiertKsk)}`);
  }
  return teile.join(' · ');
}

// Ohne `info` (z. B. aktuelle Kooperation im Bearbeiten-Modus) bleibt die
// Preis-Spalte weg.
export function baueKooperationDetail({ titel, zusatz = null, tags = [], info = null, mitRechnung = false }) {
  const hinweis = info ? hinweisText(info, mitRechnung) : '';
  const detail = {
    titel,
    zusatz,
    tags: [...tags],
    ...(info ? wertFelder(info, mitRechnung) : {}),
    suchtext: [...tags, info ? preisSuchtext(info.soll) : '', hinweis].filter(Boolean).join(' ')
  };
  if (hinweis) detail.hinweis = hinweis;
  return detail;
}

export function baueKooperationOption({ koop, kampagneName, nummer, tags = [], info = null, mitRechnung = false }) {
  const suffix = nummer ? ` (${nummer}. Kooperation)` : '';
  const titel = koop.name ? `${koop.name}${suffix}` : (kampagneName || koop.id);
  const zusatz = koop.name && koop.kampagne_id ? (kampagneName || 'Kampagne') : null;
  return {
    value: koop.id,
    label: zusatz ? `${titel} — ${zusatz}` : titel,
    detail: baueKooperationDetail({ titel, zusatz, tags, info, mitRechnung })
  };
}

async function ladeTagMap(koopIds) {
  const tagMap = {};
  if (koopIds.length === 0) return tagMap;
  try {
    const { data: tagRows } = await window.supabase
      .from('kooperation_tags')
      .select('kooperation_id, kooperation_tag_typen(name)')
      .in('kooperation_id', koopIds);
    (tagRows || []).forEach((row) => {
      const name = row.kooperation_tag_typen?.name;
      if (!name) return;
      (tagMap[row.kooperation_id] ||= []).push(name);
    });
  } catch (tagErr) {
    console.warn('⚠️ Tags konnten nicht geladen werden:', tagErr);
  }
  return tagMap;
}

// Gleiche Namen in derselben Kampagne werden nach Anlage fortlaufend nummeriert.
function nummerierung(kooperationen) {
  const anzahl = {};
  kooperationen.forEach((k) => {
    const key = `${k.name || ''}__${k.kampagne_id || ''}`;
    anzahl[key] = (anzahl[key] || 0) + 1;
  });
  const zaehler = {};
  const nummern = {};
  [...kooperationen]
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    .forEach((k) => {
      const key = `${k.name || ''}__${k.kampagne_id || ''}`;
      zaehler[key] = (zaehler[key] || 0) + 1;
      if (anzahl[key] > 1) nummern[k.id] = zaehler[key];
    });
  return nummern;
}

// Kooperationen fuer das Rechnung-Formular laden (mit Mitarbeiter-Filterung).
// Freigabe ueber den Restbetrag (ADR 0004/0015): solange die gestellten
// Rechnungen das Soll nicht erreichen und keine Schlussrechnung existiert,
// bleibt die Kooperation abrechenbar. Ein fehlendes Video sperrt nur, solange
// RECHNUNG_ERFORDERT_VIDEO_UPLOAD an ist. Das Vertrags-Flag
// mehrere_rechnungen_erlaubt hat keine Funktion mehr.
export async function loadKooperationenOhneRechnung() {
  if (!window.supabase) return [];
  try {
    const allowedUnternehmenIds = await window.getAllowedUnternehmenIds?.();
    const isAdmin = allowedUnternehmenIds === null;

    if (!isAdmin && (!allowedUnternehmenIds || allowedUnternehmenIds.length === 0)) {
      return [];
    }

    // Seitenweise laden (fetchAllRows / fetchAllRowsWave), damit das PostgREST-Limit
    // aeltere Zeilen nicht still abschneidet. Die drei Ladungen sind voneinander
    // unabhaengig und laufen parallel statt als Wasserfall. Grosse Tabellen
    // (kooperationen, kooperation_videos) ohne COUNT(*) per Welle.
    const [rechnungenRes, koopsRes, videosRes] = await Promise.allSettled([
      fetchAllRows(window.supabase, 'rechnung', RECHNUNG_ABRECHEN_SELECT),
      fetchAllRowsWave(
        window.supabase,
        'kooperationen',
        'id, name, kampagne_id, creator_id, created_at, einkaufspreis_netto, ksk_selbstzahler, ksk_betrag'
      ),
      fetchAllRowsWave(window.supabase, 'kooperation_videos', VIDEO_ABRECHEN_SELECT)
    ]);

    if (rechnungenRes.status === 'rejected') {
      console.error('❌ Fehler beim Laden vorhandener Rechnungen:', rechnungenRes.reason);
      return [];
    }
    const rechnungen = rechnungenRes.value;
    const mitRechnung = new Set((rechnungen || []).map(r => r.kooperation_id).filter(Boolean));

    if (koopsRes.status === 'rejected') {
      console.error('❌ Fehler beim Laden der Kooperationen:', koopsRes.reason);
      return [];
    }
    const alleKoops = koopsRes.value;
    alleKoops.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // Solange der Upload die Rechnung sperrt, ist ein unbekannter Stand ein
    // leerer Selektor. Sonst bleibt die Liste nutzbar, der Video-EK faellt
    // dann auf den Kooperations-EK zurueck.
    if (videosRes.status === 'rejected' && RECHNUNG_ERFORDERT_VIDEO_UPLOAD) {
      console.error('❌ Fehler beim Laden der Kooperations-Videos:', videosRes.reason);
      return [];
    }
    if (videosRes.status === 'rejected') {
      console.warn('⚠️ Kooperations-Videos konnten nicht geladen werden:', videosRes.reason);
    }
    const videos = videosRes.status === 'fulfilled' ? videosRes.value : [];
    const mitUpload = koopsMitUpload(videos);

    // Video-EK schlaegt den Kooperations-EK (Konvention aus koopFakturierung).
    const abrechenbarkeit = calculateKoopAbrechenbarkeit({
      kooperationen: alleKoops,
      videos,
      rechnungen
    });
    const koops = alleKoops.filter(k =>
      !uploadSperrtRechnung(mitUpload, k.id) && abrechenbarkeit.get(k.id)?.abrechenbar !== false
    );

    let kampagneMap = {};
    let kampagneUnternehmenMap = {};
    try {
      const kampIds = Array.from(new Set((koops || []).map(k => k.kampagne_id).filter(Boolean)));
      if (kampIds.length > 0) {
        const { data: kamp } = await window.supabase
          .from('kampagne')
          .select('id, kampagnenname, eigener_name, unternehmen_id')
          .in('id', kampIds);
        kampagneMap = (kamp || []).reduce((acc, row) => { acc[row.id] = KampagneUtils.getDisplayName(row); return acc; }, {});
        kampagneUnternehmenMap = (kamp || []).reduce((acc, row) => { acc[row.id] = row.unternehmen_id; return acc; }, {});
      }
    } catch (err) {
    }

    let filteredKoops = koops || [];
    if (!isAdmin && allowedUnternehmenIds && allowedUnternehmenIds.length > 0) {
      filteredKoops = filteredKoops.filter(k => {
        const unternehmenId = kampagneUnternehmenMap[k.kampagne_id];
        return unternehmenId && allowedUnternehmenIds.includes(unternehmenId);
      });
    }

    const tagMap = await ladeTagMap(filteredKoops.map(k => k.id));
    const nummern = nummerierung(filteredKoops);

    return filteredKoops.map(k => baueKooperationOption({
      koop: k,
      kampagneName: kampagneMap[k.kampagne_id],
      nummer: nummern[k.id],
      tags: tagMap[k.id] || [],
      info: abrechenbarkeit.get(k.id) || null,
      mitRechnung: mitRechnung.has(k.id)
    }));
  } catch (e) {
    console.error('❌ Unerwarteter Fehler beim Laden der kooperation_id Optionen:', e);
    return [];
  }
}

// Rechnung -> Kooperationen ohne bestehende Rechnung (Create + Edit Mode)
export async function loadKooperationIdOptionsForRechnung(form) {
  const isEditMode = form.dataset.isEditMode === 'true';
  let options = [];

  if (isEditMode && form.dataset.editModeData) {
    const editData = JSON.parse(form.dataset.editModeData);
    const currentKoopId = editData.kooperation_id;

    options = await loadKooperationenOhneRechnung();

    const hasCurrentKoop = options.some(o => o.value === currentKoopId);

    if (!hasCurrentKoop && currentKoopId) {
      const [{ data: currentKoop }, { data: tagRows }] = await Promise.all([
        window.supabase
          .from('kooperationen')
          .select('id, name, kampagne_id, kampagne:kampagne_id(kampagnenname, eigener_name)')
          .eq('id', currentKoopId)
          .single(),
        window.supabase
          .from('kooperation_tags')
          .select('kooperation_tag_typen(name)')
          .eq('kooperation_id', currentKoopId)
      ]);

      if (currentKoop) {
        const kampagneName = KampagneUtils.getDisplayName(currentKoop.kampagne);
        const label = currentKoop.name
          ? `${currentKoop.name} — ${kampagneName}`
          : (kampagneName !== 'Unbenannte Kampagne' ? kampagneName : currentKoop.id);
        const tagNames = (tagRows || []).map(r => r.kooperation_tag_typen?.name).filter(Boolean);

        options.unshift({
          value: currentKoop.id,
          label,
          detail: baueKooperationDetail({
            titel: currentKoop.name || label,
            zusatz: currentKoop.name ? kampagneName : null,
            tags: tagNames
          }),
          selected: true
        });
      }
    } else if (hasCurrentKoop) {
      options.forEach(o => {
        if (o.value === currentKoopId) o.selected = true;
      });
    }
  } else {
    options = await loadKooperationenOhneRechnung();
  }
  return options;
}
