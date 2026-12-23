// finanzbestand.js
// Gemeinsamer Load des Finanzbestands fuer die Admin-Finanzseiten
// (Datenqualitaetsanzeige, Stakeholder-Uebersicht). Beide rechnen gegen
// denselben Bestand — ohne dieses Modul scannt jede Page die Tabellen
// selbst.
//
// Interface ist der Bestand, nicht die Tabellenliste: Pages bekommen ein
// Objekt und mappen es auf ihre Felder. Die Selects und die Pagination
// (fetchAllRows) bleiben implementation des Moduls.
//
// Frische-Vertrag: Zahlen werden NIE gecacht. Mitarbeiter arbeiten live an
// den Daten, Externe schauen aufs Dashboard — jeder Aufruf liefert den
// Stand von jetzt. Zwei Ausnahmen, beide nur um Wartezeit zu ueberlappen:
//   - In-Flight: wer waehrend eines laufenden Loads fragt, teilt ihn sich
//     (kein Doppel-RPC).
//   - Prefetch: der Boot startet den Load, waehrend noch Auth laeuft. Das
//     Ergebnis wird von genau einem Load uebernommen, hoechstens
//     PREFETCH_MAX_ALTER_MS nach dem Start, danach ist es verbraucht.
// Jeder Bestand traegt `geladenAm` (ms), damit die Anzeige den Stand nennt.
//
// Der Load geht ueber stakeholder_finanzbestand(): ein Call, Rolle einmal
// geprueft, ohne die pro-Zeile-RLS der Einzel-Selects. Fehlt die Funktion
// (lokale DB ohne Migration), bleibt der Tabellen-Scan als Fallback.

import { fetchAllRows, fetchAllRowsWave } from '../fetchAllRows.js';
import { fetchBerichtsstaende } from './berichtsstandStore.js';
import { navMark } from '../dev/navTrace.js';
import { dropTestunternehmenBestand } from './testunternehmen.js';
import { createVorlauf } from './vorlauf.js';

// So lange darf ein Prefetch zwischen Start und Uebernahme liegen.
export const PREFETCH_MAX_ALTER_MS = 15000;

// Superset der bisherigen loadData-Selects der beiden Pages. Unterschiede
// sind bewusst: DQ braucht creator und video-Labels (titel, video_name),
// Stakeholder braucht auftrag breit inkl. marke-Join, details, unternehmen,
// teilrechnungen und den Zahlungsstand an rechnung.
const FINANZBESTAND_SELECTS = [
  ['auftrag',
    'id, titel, auftragsname, nettobetrag, ust_betrag, bruttobetrag, creator_budget, auftragtype, start, ende, created_at, is_draft, unternehmen_id, marke_id, agency_services_enabled, percentage_fee_enabled, percentage_fee_value, ksk_enabled, ksk_value, rechnung_gestellt_am, ueberwiesen, ueberwiesen_am, re_faelligkeit, marke:marke_id(id, markenname)'],
  ['auftrag_kampagnenart_blocks',
    'id, auftrag_id, campaign_type, campaign_type_label, umsatz_netto, sort_order'],
  ['kampagne',
    'id, kampagnenname, auftrag_id, videoanzahl, creatoranzahl, volumen'],
  ['kooperationen',
    'id, kampagne_id, creator_id, videoanzahl, einkaufspreis_netto, einkaufspreis_zusatzkosten, verkaufspreis_netto, verkaufspreis_zusatzkosten, ksk_selbstzahler, ksk_betrag'],
  ['kooperation_videos',
    'id, kooperation_id, einkaufspreis_netto, verkaufspreis_netto, kampagnenart, titel, video_name'],
  ['rechnung',
    'id, kooperation_id, auftrag_id, kampagne_id, status, nettobetrag, netto_gesamt, ust_betrag, bruttobetrag, nettobetrag_steuerfrei, ksk_betrag, zusatzkosten, zusatzkosten_brutto, gestellt_am, bezahlt_am, zahlungsziel, rechnungstyp, rechnung_nr'],
  ['creator',
    'id, vorname, nachname'],
  ['auftrag_details',
    'auftrag_id, campaign_type, agency_services_enabled, percentage_fee_enabled, percentage_fee_value, ksk_enabled, ksk_value, extra_services'],
  ['unternehmen',
    'id, firmenname, ist_test'],
  ['auftrag_teilrechnung',
    'id, auftrag_id, position, nettobetrag, ust_betrag, bruttobetrag, rechnung_gestellt, rechnung_gestellt_am, ueberwiesen, ueberwiesen_am, re_faelligkeit'],
];

// Nur die Tabellen, die im Load paginieren. Eine Welle auf allen zehn
// würde die Verbindung mit Leer-Requests zuschütten.
const WAVE_TABLES = new Set(['kooperationen', 'kooperation_videos']);

function isMissingFinanzbestandRpc(error) {
  const code = error?.code;
  if (code === 'PGRST202' || code === '42883') return true;
  const message = String(error?.message || '');
  return /could not find the function/i.test(message)
    || /function .* does not exist/i.test(message);
}

function bestandFromBundle(bundle) {
  return {
    auftraege: bundle.auftraege || [],
    blocks: bundle.blocks || [],
    kampagnen: bundle.kampagnen || [],
    kooperationen: bundle.kooperationen || [],
    videos: bundle.videos || [],
    rechnungen: bundle.rechnungen || [],
    creators: bundle.creators || [],
    details: bundle.details || [],
    unternehmen: bundle.unternehmen || [],
    teilrechnungen: bundle.teilrechnungen || [],
    berichtsstaende: bundle.berichtsstaende || [],
  };
}

// null = Funktion fehlt, Caller faellt auf den Tabellen-Scan zurueck.
// Jeder andere Fehler (forbidden, Netz) wirft — kein stiller Zweit-Scan.
async function loadViaRpc(supabase) {
  if (typeof supabase.rpc !== 'function') return null;
  const { data, error } = await supabase.rpc('stakeholder_finanzbestand');
  if (error) {
    if (isMissingFinanzbestandRpc(error)) return null;
    throw error;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Finanzbestand-RPC lieferte kein Objekt');
  }
  return dropTestunternehmenBestand(bestandFromBundle(data));
}

async function loadViaTables(supabase) {
  // Berichtsstaende im selben Durchgang statt als Wasserfall danach.
  // Add-on-Charakter bleibt: scheitert die Liste, faellt sie auf [].
  const berichtsstaendePromise = fetchBerichtsstaende(supabase).catch((e) => {
    console.error('❌ Finanzbestand: Berichtsstände konnten nicht geladen werden', e);
    return [];
  });

  const entries = await Promise.all(
    FINANZBESTAND_SELECTS.map(([table, select]) => (
      WAVE_TABLES.has(table)
        ? fetchAllRowsWave(supabase, table, select)
        : fetchAllRows(supabase, table, select)
    )),
  );
  const [auftraege, blocks, kampagnen, kooperationen, videos, rechnungen,
    creators, details, unternehmen, teilrechnungen] = entries;
  const berichtsstaende = await berichtsstaendePromise;

  return dropTestunternehmenBestand({
    // Entwuerfe und Testunternehmen werden im Helper gefiltert; die
    // Rechenkerne (Datenqualitaet, Monatsauswertung) erwarten das schon.
    auftraege: auftraege || [],
    blocks: blocks || [],
    kampagnen: kampagnen || [],
    kooperationen: kooperationen || [],
    videos: videos || [],
    rechnungen: rechnungen || [],
    creators: creators || [],
    details: details || [],
    unternehmen: unternehmen || [],
    teilrechnungen: teilrechnungen || [],
    berichtsstaende: berichtsstaende || [],
  });
}

async function load(supabase) {
  navMark('finanzbestand:start');
  const viaRpc = await loadViaRpc(supabase);
  const bestand = viaRpc || await loadViaTables(supabase);
  navMark('finanzbestand:ende');
  return { ...bestand, geladenAm: Date.now() };
}

const vorlauf = createVorlauf(load, { maxAlterMs: PREFETCH_MAX_ALTER_MS });

// Boot-Prefetch: laeuft parallel zur Auth-Kette. Fehler (z. B. forbidden bei
// falscher Rollen-Vermutung) werden verschluckt; der spaetere Load laedt dann
// selbst. Ein zweiter Prefetch waehrend eines frischen ersten ist ein No-op.
export function prefetchFinanzbestand(supabase) {
  if (!supabase) return;
  if (vorlauf.prefetch(supabase)) navMark('prefetch:start');
}

export async function loadFinanzbestand(supabase) {
  if (!supabase) throw new Error('Supabase nicht verfügbar');
  return vorlauf.load(supabase);
}

export function invalidateFinanzbestand() {
  vorlauf.invalidate();
}
