// sourcingStatusOptions.js
// Die Status-Checkbox-Spalten der Tabelle sind inzwischen zwei Selects:
//   1. Buchungsstatus     - der interne Prozess (Offen -> Angefragt -> ... -> Gebucht)
//   2. Kundenentscheidung - die Bewertung durch den Kunden (Freigegeben / Noch unsicher / Abgelehnt)
// In der DB bleiben es weiterhin einzelne Booleans auf creator_auswahl_items -
// dieses Modul uebersetzt zwischen beiden Welten. Die beiden Selects schreiben
// disjunkt: ein Statuswechsel laesst das Feedback stehen und umgekehrt.
//
// Optionen mit ausgeblendet: true sind Altwerte. Sie werden nicht mehr angeboten,
// bleiben aber lesbar: ein Eintrag mit Altwert zeigt ihn mit altem Label.

export const SOURCING_STATUS_OFFEN = 'offen';

/** Interner Prozessstatus - exklusiv, genau ein Flag pro Item */
export const SOURCING_STATUS_OPTIONS = Object.freeze([
  { value: 'offen', label: 'Offen', color: 'var(--gray-300)' },
  { value: 'angefragt', label: 'Angefragt', color: 'var(--color-info)' },
  { value: 'in_verhandlung', label: 'In Verhandlung', color: 'var(--color-info-dark)' },
  { value: 'preis_zugesagt', label: 'Preis zugesagt', color: 'var(--green-600)', ausgeblendet: true },
  { value: 'on_hold', label: 'On Hold', color: 'var(--warning)', ausgeblendet: true },
  { value: 'zusage', label: 'Zusage', color: 'var(--green-500)' },
  { value: 'gebucht', label: 'Gebucht', color: 'var(--success)' },
  { value: 'absage', label: 'Abgesagt', color: 'var(--danger)', ausgeblendet: true }
]);

/** Kundenentscheidung - eigene Spalte, unabhaengig vom Prozessstatus */
export const KUNDEN_FEEDBACK_OPTIONS = Object.freeze([
  { value: '', label: 'Offen', color: 'var(--gray-300)' },
  { value: 'kunde_freigegeben', label: 'Freigegeben', color: 'var(--success)' },
  { value: 'kunde_unsicher', label: 'Noch unsicher', color: 'var(--warning)' },
  { value: 'abgelehnt', label: 'Abgelehnt', color: 'var(--danger)' },
  { value: 'prio_1', label: 'Prio 1', color: 'var(--color-info-dark)', ausgeblendet: true },
  { value: 'prio_2', label: 'Prio 2', color: 'var(--color-info)', ausgeblendet: true }
]);

export const ALTWERT_HINWEIS = 'Altwert, bitte neu wählen';

/**
 * Optionen fuer einen Select: die sichtbaren, dazu ein aktiver Altwert als
 * gesperrte Option, damit er mit seinem Label angezeigt wird.
 * @returns {{options: Array, hinweis: string}}
 */
export function waehlbareOptionen(options, aktiverWert) {
  const aktiv = options.find(o => String(o.value) === String(aktiverWert ?? ''));
  const sichtbar = options.filter(o => !o.ausgeblendet);
  if (!aktiv?.ausgeblendet) return { options: sichtbar, hinweis: '' };
  return { options: [...sichtbar, { ...aktiv, disabled: true }], hinweis: ALTWERT_HINWEIS };
}

/**
 * Rangfolge fuer Altdaten, in denen mehrere Prozess-Flags gleichzeitig gesetzt
 * sein koennen: der weiter fortgeschrittene Status gewinnt.
 */
const STATUS_PRIORITY = Object.freeze([
  'absage', 'gebucht', 'on_hold', 'zusage', 'preis_zugesagt', 'in_verhandlung', 'angefragt'
]);

export function getSourcingStatus(item) {
  if (!item) return SOURCING_STATUS_OFFEN;
  return STATUS_PRIORITY.find(flag => item[flag]) || SOURCING_STATUS_OFFEN;
}

/** Rangfolge bei Altdaten mit mehreren Feedback-Flags: die haertere Bewertung gewinnt */
const FEEDBACK_PRIORITY = Object.freeze(['abgelehnt', 'kunde_freigegeben', 'kunde_unsicher', 'prio_1', 'prio_2']);

export function getKundenFeedback(item) {
  if (!item) return '';
  return FEEDBACK_PRIORITY.find(flag => item[flag]) || '';
}

export function getSourcingStatusOption(value) {
  return SOURCING_STATUS_OPTIONS.find(o => o.value === value) || null;
}

export function getKundenFeedbackOption(value) {
  return KUNDEN_FEEDBACK_OPTIONS.find(o => o.value === value) || null;
}

export function isSourcingStatus(value) {
  return SOURCING_STATUS_OPTIONS.some(o => o.value === value);
}

export function isKundenFeedback(value) {
  return KUNDEN_FEEDBACK_OPTIONS.some(o => o.value === value);
}

/** Der Kunde hat den Creator gewaehlt: Freigegeben oder einer der Altwerte Prio 1 / Prio 2. */
export function hatKundenPrio(item) {
  return !!(item?.kunde_freigegeben || item?.prio_1 || item?.prio_2);
}

export function hatZusageOderGebucht(item) {
  return !!(item?.zusage || item?.gebucht);
}

/** Videoidee und Creator-Anlage: Kunden-Prio plus Zusage oder Gebucht. */
export function castingUmsetzungGate(item) {
  return hatKundenPrio(item) && hatZusageOderGebucht(item);
}

/**
 * Interner Avatar-Punkt: gruen = Stammdaten da, rot = Gate offen und noch kein Creator.
 * @returns {'green'|'red'|null}
 */
export function castingCreatorBadge(item) {
  if (item?.creator_id) return 'green';
  if (castingUmsetzungGate(item)) return 'red';
  return null;
}

export const CASTING_UMSETZUNG_GATE_ERROR =
  'Nur Einträge mit Kundenentscheidung Freigegeben und Status Zusage oder Gebucht können einer Videoidee zugeordnet werden';

export const CASTING_CREATOR_PFLICHT_ERROR = 'Zuerst den Creator anlegen';

/**
 * Vollstaendiges Update-Objekt fuer einen gewaehlten Prozess-Status: genau ein
 * Prozess-Flag wird gesetzt, alle anderen zurueckgenommen. Die Feedback-Flags
 * prio_1 / prio_2 / abgelehnt bleiben bewusst unberuehrt - sie gehoeren zur
 * anderen Spalte.
 *
 * angefragt_am und in_verhandlung_am bleiben stehen, wenn ein Creator
 * weiterzieht: dass er am 5. August angefragt wurde, bleibt wahr, auch wenn er
 * inzwischen gebucht ist. Nur der Weg zurueck auf "Offen" raeumt sie mit auf.
 */
export function buildSourcingStatusUpdates(value, now = new Date()) {
  const timestamp = now instanceof Date ? now.toISOString() : now;

  const updates = {
    angefragt: false,
    in_verhandlung: false,
    preis_zugesagt: false,
    zusage: false,
    on_hold: false,
    on_hold_am: null,
    gebucht: false,
    absage: false,
    absage_am: null
  };

  switch (value) {
    case 'angefragt':
      updates.angefragt = true;
      updates.angefragt_am = timestamp;
      break;
    case 'in_verhandlung':
      updates.in_verhandlung = true;
      updates.in_verhandlung_am = timestamp;
      break;
    case 'preis_zugesagt':
      updates.preis_zugesagt = true;
      updates.preis_zugesagt_am = timestamp;
      break;
    case 'zusage':
      updates.zusage = true;
      updates.zusage_am = timestamp;
      break;
    case 'on_hold':
      updates.on_hold = true;
      updates.on_hold_am = timestamp;
      break;
    case 'gebucht':
      updates.gebucht = true;
      break;
    case 'absage':
      updates.absage = true;
      updates.absage_am = timestamp;
      break;
    case 'offen':
      updates.angefragt_am = null;
      updates.in_verhandlung_am = null;
      updates.preis_zugesagt_am = null;
      updates.zusage_am = null;
      break;
    default:
      break;
  }

  return updates;
}

/**
 * Update-Objekt fuer das Kundenfeedback: genau ein Feedback-Flag wird gesetzt,
 * die anderen zurueckgenommen. Die Prozess-Flags bleiben unberuehrt.
 * Die leere Option ('') raeumt das Feedback komplett ab.
 */
export function buildKundenFeedbackUpdates(value, now = new Date()) {
  const timestamp = now instanceof Date ? now.toISOString() : now;

  const updates = {
    kunde_freigegeben: false,
    kunde_freigegeben_am: null,
    kunde_unsicher: false,
    prio_1: false,
    prio_2: false,
    abgelehnt: false,
    abgelehnt_am: null
  };

  switch (value) {
    case 'kunde_freigegeben':
      updates.kunde_freigegeben = true;
      updates.kunde_freigegeben_am = timestamp;
      break;
    case 'kunde_unsicher':
      updates.kunde_unsicher = true;
      break;
    case 'prio_1':
      updates.prio_1 = true;
      break;
    case 'prio_2':
      updates.prio_2 = true;
      break;
    case 'abgelehnt':
      updates.abgelehnt = true;
      updates.abgelehnt_am = timestamp;
      break;
    default:
      break;
  }

  return updates;
}

/**
 * Statusfilter der Tabellen-Toolbar. Er liest die Booleans direkt statt ueber
 * getSourcingStatus zu gehen: ein gebuchter Creator behaelt sein prio_1 und
 * bleibt so ueber den Filter auffindbar.
 *
 * Die Tags sind die Beschriftungen beider Selects - erst die Prozess-Stufen,
 * dann das Kundenfeedback, die Altwerte jeweils am Ende.
 */
const STATUS_FILTER_FELDER = Object.freeze([
  'angefragt', 'in_verhandlung', 'zusage', 'gebucht', 'preis_zugesagt', 'on_hold', 'absage'
]);

const FEEDBACK_FILTER_FELDER = Object.freeze([
  'kunde_freigegeben', 'kunde_unsicher', 'abgelehnt', 'prio_1', 'prio_2'
]);

export const SOURCING_PROZESS_FILTER_TAGS = Object.freeze(
  STATUS_FILTER_FELDER.map(feld => getSourcingStatusOption(feld).label)
);

export const SOURCING_FEEDBACK_FILTER_TAGS = Object.freeze(
  FEEDBACK_FILTER_FELDER.map(feld => getKundenFeedbackOption(feld).label)
);

export const SOURCING_STATUS_FILTER_TAGS = Object.freeze([
  ...SOURCING_PROZESS_FILTER_TAGS,
  ...SOURCING_FEEDBACK_FILTER_TAGS
]);

const STATUS_TAG_ZU_FELD = Object.freeze(
  Object.fromEntries([
    ...STATUS_FILTER_FELDER.map(feld => [getSourcingStatusOption(feld).label, feld]),
    ...FEEDBACK_FILTER_FELDER.map(feld => [getKundenFeedbackOption(feld).label, feld])
  ])
);

/** Leere Auswahl heisst kein Filter. Mehrere Tags werden oder-verknuepft. */
export function matchesStatusFilter(item, selectedTags) {
  if (!selectedTags?.length) return true;
  return selectedTags.some(tag => item?.[STATUS_TAG_ZU_FELD[tag]]);
}

/** Zeitstempel-Feld je Status. Gebucht hat keinen. */
const STATUS_DATUM_FELD = Object.freeze({
  angefragt: 'angefragt_am',
  in_verhandlung: 'in_verhandlung_am',
  preis_zugesagt: 'preis_zugesagt_am',
  zusage: 'zusage_am',
  on_hold: 'on_hold_am',
  absage: 'absage_am'
});

/** Datum, das unter dem Status-Select angezeigt wird. */
export function getSourcingStatusMeta(item, status = getSourcingStatus(item)) {
  const feld = STATUS_DATUM_FELD[status];
  const raw = feld ? item?.[feld] : null;
  if (!raw) return '';

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('de-DE');
}

const FEEDBACK_DATUM_FELD = Object.freeze({
  abgelehnt: 'abgelehnt_am',
  kunde_freigegeben: 'kunde_freigegeben_am'
});

/** Datum unter dem Feedback-Select - nur Abgelehnt und Freigegeben fuehren einen Zeitstempel. */
export function getKundenFeedbackMeta(item, feedback = getKundenFeedback(item)) {
  const feld = FEEDBACK_DATUM_FELD[feedback];
  const raw = feld ? item?.[feld] : null;
  if (!raw) return '';

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('de-DE');
}
